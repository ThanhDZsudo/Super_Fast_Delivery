package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.dto.OrderDtos;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.OrderStatusHistoryEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.ShipmentLegEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final ShipmentLegRepository legRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final HubRepository hubRepository;
    private final ReferenceCatalogService referenceCatalogService;
    private final DynamicRedisCacheService dynamicRedisCacheService;
    private final RateLimitService rateLimitService;
    private final OrderLifecycleService orderLifecycleService;

    public OrderService(
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository,
            DriverProfileRepository driverProfileRepository,
            HubRepository hubRepository,
            ReferenceCatalogService referenceCatalogService,
            DynamicRedisCacheService dynamicRedisCacheService,
            RateLimitService rateLimitService,
            OrderLifecycleService orderLifecycleService) {
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.hubRepository = hubRepository;
        this.referenceCatalogService = referenceCatalogService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
        this.rateLimitService = rateLimitService;
        this.orderLifecycleService = orderLifecycleService;
    }

    @Transactional
    public OrderEntity createSingleOrder(UserPrincipal customer, OrderDtos.CreateOrderRequest req) {
        rateLimitService.checkSingleOrderLimit(customer.getId());
        OrderEntity saved = persistOrder(customer, req);
        dynamicRedisCacheService.evictCustomerOrders(customer.getId());
        dynamicRedisCacheService.evictTracking(saved.getWaybillCode());
        dynamicRedisCacheService.evictAdminCustomers();
        dynamicRedisCacheService.evictOpsSummary();
        return saved;
    }

    @Transactional
    public List<OrderEntity> importOrders(UserPrincipal customer, OrderDtos.BulkImportOrdersRequest req) {
        rateLimitService.checkBulkImportLimit(customer.getId());
        List<OrderEntity> created = new ArrayList<>();
        for (OrderDtos.CreateOrderRequest item : req.orders()) {
            OrderEntity saved = persistOrder(customer, item);
            created.add(saved);
            dynamicRedisCacheService.evictTracking(saved.getWaybillCode());
        }
        dynamicRedisCacheService.evictCustomerOrders(customer.getId());
        dynamicRedisCacheService.evictAdminCustomers();
        dynamicRedisCacheService.evictOpsSummary();
        return created;
    }

    public List<OrderEntity> listOrdersForUser(UserPrincipal principal) {
        if ("CUSTOMER".equals(principal.getRole())) {
            orderLifecycleService.reconcileForCustomer(principal.getId());
            return dynamicRedisCacheService.getOrLoad(
                    "orders:cust:" + principal.getId(),
                    Duration.ofSeconds(90),
                    new TypeReference<>() {},
                    () -> orderRepository.findAllByCustomerIdOrderByCreatedAtDesc(principal.getId())
            );
        }
        if ("DRIVER".equals(principal.getRole())) {
            orderLifecycleService.reconcileAllActiveOrders();
            Set<String> assignedOrderIds = new LinkedHashSet<>();
            for (ShipmentLegEntity leg : legRepository.findAllByDriverId(principal.getId())) {
                assignedOrderIds.add(leg.getOrderId());
            }
            driverProfileRepository.findByUserId(principal.getId()).ifPresent(drv -> {
                for (ShipmentLegEntity leg : legRepository.findAllByDriverId(drv.getId())) {
                    assignedOrderIds.add(leg.getOrderId());
                }
            });
            if (assignedOrderIds.isEmpty()) {
                return List.of();
            }
            return orderRepository.findAllById(assignedOrderIds).stream()
                    .sorted((a, b) -> String.valueOf(b.getCreatedAt()).compareTo(String.valueOf(a.getCreatedAt())))
                    .toList();
        }
        orderLifecycleService.reconcileAllActiveOrders();
        return orderRepository.findAll();
    }

    @Transactional
    public OrderEntity updateOrderReceiver(
            UserPrincipal customer,
            String orderId,
            OrderDtos.UpdateReceiverRequest req) {
        OrderEntity order = orderRepository.findById(orderId)
                .or(() -> orderRepository.findByWaybillCodeIgnoreCase(orderId))
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy vận đơn."));
        if (!customer.getId().equals(order.getCustomerId())) {
            throw new ApiExceptions.ForbiddenException("Bạn không có quyền chỉnh sửa vận đơn của khách hàng khác.");
        }
        if (!"CREATED".equals(order.getStatus()) && !"PICKUP_REQUESTED".equals(order.getStatus())) {
            throw new ApiExceptions.BadRequestException("Không thể sửa địa chỉ khi đơn đã lấy hàng hoặc đã nhập kho (FR-09).");
        }
        order.setReceiverName(req.receiverName().trim());
        order.setReceiverPhone(req.receiverPhone().trim());
        order.setReceiverAddress(req.receiverAddress().trim());
        order.setUpdatedAt(ZonedDateTime.now(OrderLifecycleService.VN_ZONE).format(OrderLifecycleService.ISO_FMT));
        orderRepository.save(order);
        dynamicRedisCacheService.evictCustomerOrders(customer.getId());
        dynamicRedisCacheService.evictTracking(order.getWaybillCode());
        return order;
    }

    @Transactional
    public OrderEntity cancelOrder(UserPrincipal customer, String orderId) {
        OrderEntity order = orderRepository.findById(orderId)
                .or(() -> orderRepository.findByWaybillCodeIgnoreCase(orderId))
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy vận đơn."));
        if (!customer.getId().equals(order.getCustomerId())) {
            throw new ApiExceptions.ForbiddenException("Bạn không có quyền hủy vận đơn của khách hàng khác.");
        }
        if (!"CREATED".equals(order.getStatus()) && !"PICKUP_REQUESTED".equals(order.getStatus())) {
            throw new ApiExceptions.BadRequestException("Chỉ được hủy đơn ở trạng thái CREATED hoặc PICKUP_REQUESTED (FR-09).");
        }
        String now = ZonedDateTime.now(OrderLifecycleService.VN_ZONE).format(OrderLifecycleService.ISO_FMT);
        order.setStatus("CANCELLED");
        order.setEtaLabel("Đã hủy");
        order.setUpdatedAt(now);
        orderRepository.save(order);

        OrderStatusHistoryEntity hist = new OrderStatusHistoryEntity();
        hist.setId("hist-cancel-" + UUID.randomUUID().toString().substring(0, 8));
        hist.setOrderId(order.getId());
        hist.setStatus("CANCELLED");
        hist.setTitle("Khách hàng đã hủy vận đơn (CANCELLED)");
        hist.setDescription("Hủy đơn trực tiếp trên cổng khách hàng (FR-09).");
        hist.setActorName(customer.getFullName());
        hist.setLocation(order.getSenderAddress());
        hist.setCreatedAt(now);
        historyRepository.save(hist);

        dynamicRedisCacheService.evictCustomerOrders(customer.getId());
        dynamicRedisCacheService.evictTracking(order.getWaybillCode());
        dynamicRedisCacheService.evictAdminCustomers();
        dynamicRedisCacheService.evictOpsSummary();
        return order;
    }

    private OrderEntity persistOrder(UserPrincipal customer, OrderDtos.CreateOrderRequest req) {
        ProvinceEntity origin = referenceCatalogService.findProvinceInRam(req.originProvinceId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException(
                        "Tỉnh gửi không tồn tại",
                        Map.of("originProvinceId", "Mã Tỉnh gửi không hợp lệ")
                ));
        ProvinceEntity dest = referenceCatalogService.findProvinceInRam(req.destProvinceId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException(
                        "Tỉnh nhận không tồn tại",
                        Map.of("destProvinceId", "Mã Tỉnh nhận không hợp lệ")
                ));

        if ("MOTORBIKE".equalsIgnoreCase(req.vehicleType())
                && ("BULKY".equalsIgnoreCase(req.cargoType()) || req.actualWeightKg() > 50 || req.lengthCm() > 80)) {
            throw new ApiExceptions.BadRequestException(
                    "Xe máy bị khóa đối với hàng cồng kềnh hoặc vượt 50kg / 80cm.",
                    Map.of("vehicleType", "Không thể chọn Xe máy cho kiện hàng này")
            );
        }

        double volumetricKg = (req.lengthCm() * req.widthCm() * req.heightCm()) / 4000.0;
        double chargeableKg = Math.round(Math.max(req.actualWeightKg(), volumetricKg) * 100.0) / 100.0;
        String zoneType = origin.isRemote() || dest.isRemote()
                ? "REMOTE"
                : origin.getId().equals(dest.getId())
                    ? "INTRA_PROVINCE"
                    : origin.getRegion().equals(dest.getRegion()) ? "INTRA_REGION" : "INTER_REGION";

        double distKm = estimateDistanceKm(origin, dest);
        long baseFee = switch (zoneType) {
            case "INTRA_PROVINCE" -> 22000L;
            case "INTRA_REGION" -> 42000L;
            default -> 65000L;
        };
        long fee = Math.round(baseFee + Math.max(0, chargeableKg - 2.0) * 8500.0);

        String now = ZonedDateTime.now(OrderLifecycleService.VN_ZONE).format(OrderLifecycleService.ISO_FMT);
        String requestedCode = req.waybillCode() != null ? req.waybillCode().trim().toUpperCase() : "";
        String code = (!requestedCode.isBlank() && !orderRepository.existsByWaybillCodeIgnoreCase(requestedCode))
                ? requestedCode
                : "SFD-2612-" + ThreadLocalRandom.current().nextInt(10000, 99999);

        String normalizedSpeed = req.serviceSpeed().trim().toUpperCase();
        OrderLifecycleService.SlaSpec sla = orderLifecycleService.computeSlaSpec(
                zoneType,
                normalizedSpeed,
                distKm,
                now
        );

        OrderEntity order = new OrderEntity();
        order.setId("ord-" + UUID.randomUUID().toString().substring(0, 8));
        order.setWaybillCode(code);
        order.setCustomerId(customer.getId());
        order.setOriginProvinceId(origin.getId());
        order.setDestProvinceId(dest.getId());
        order.setSenderName(req.senderName().trim());
        order.setSenderPhone(req.senderPhone().trim());
        order.setSenderAddress(req.senderAddress().trim());
        order.setReceiverName(req.receiverName().trim());
        order.setReceiverPhone(req.receiverPhone().trim());
        order.setReceiverAddress(req.receiverAddress().trim());
        order.setReceiverLat(dest.getCenterLat());
        order.setReceiverLng(dest.getCenterLng());
        order.setLengthCm(req.lengthCm());
        order.setWidthCm(req.widthCm());
        order.setHeightCm(req.heightCm());
        order.setActualWeightKg(req.actualWeightKg());
        order.setChargeableWeightKg(chargeableKg);
        order.setCargoType(req.cargoType().trim().toUpperCase());
        order.setServiceSpeed(normalizedSpeed);
        order.setDeliveryModel(req.deliveryModel().trim().toUpperCase());
        order.setFeePayer(req.feePayer().trim().toUpperCase());
        order.setVehicleType(req.vehicleType().trim().toUpperCase());
        order.setPricingModel(req.pricingModel().trim().toUpperCase());
        order.setZoneType(zoneType);
        order.setStandardDistanceKm(distKm);
        order.setDeclaredValue(req.declaredValue() != null ? req.declaredValue() : BigDecimal.ZERO);
        HubEntity nearestOriginHub = resolveNearestActiveHub(origin.getId(), origin.getCenterLat(), origin.getCenterLng());
        HubEntity suggestedDestHub = resolveNearestActiveHub(dest.getId(), order.getReceiverLat(), order.getReceiverLng());

        order.setCodAmount(req.codAmount() != null ? req.codAmount() : BigDecimal.ZERO);
        order.setTotalShippingFee(BigDecimal.valueOf(fee));
        order.setStatus("CREATED");
        order.setFailedAttempts(0);
        order.setOriginHubId(nearestOriginHub != null ? nearestOriginHub.getId() : null);
        order.setDestHubId(suggestedDestHub != null ? suggestedDestHub.getId() : null);
        order.setB2b2cStage("SUBMITTED_TO_ORIGIN_HUB");
        order.setEtaLabel(sla.etaDisplayLabel());
        order.setEstimatedDeliveryAt(sla.estimatedDeliveryAt().format(OrderLifecycleService.ISO_FMT));
        order.setCreatedAt(now);
        order.setUpdatedAt(now);
        orderRepository.save(order);

        ShipmentLegEntity leg = new ShipmentLegEntity();
        leg.setId("leg-" + UUID.randomUUID().toString().substring(0, 8));
        leg.setOrderId(order.getId());
        leg.setWaybillCode(code);
        leg.setLegSequence(1);
        leg.setLegType(origin.getId().equals(dest.getId()) ? "LAST_MILE" : "FIRST_MILE");
        leg.setFromProvinceId(origin.getId());
        leg.setToProvinceId(dest.getId());
        leg.setFromLabel(order.getSenderAddress());
        leg.setToLabel(nearestOriginHub != null ? nearestOriginHub.getName() : order.getReceiverAddress());
        leg.setHubId(nearestOriginHub != null ? nearestOriginHub.getId() : null);
        leg.setStatus("PENDING");
        legRepository.save(leg);

        OrderStatusHistoryEntity hist = new OrderStatusHistoryEntity();
        hist.setId("hist-" + UUID.randomUUID().toString().substring(0, 8));
        hist.setOrderId(order.getId());
        hist.setStatus("CREATED");
        hist.setTitle("Đơn hàng được khởi tạo (CREATED)");
        hist.setDescription("Tạo vận đơn đường bộ Super Fast Delivery trực tuyến.");
        hist.setActorName(customer.getFullName());
        hist.setLocation(origin.getName());
        hist.setCreatedAt(now);
        historyRepository.save(hist);

        return order;
    }

    private static double estimateDistanceKm(ProvinceEntity o, ProvinceEntity d) {
        if (o.getId().equals(d.getId())) return 18.0;
        double dLat = Math.toRadians(d.getCenterLat() - o.getCenterLat());
        double dLng = Math.toRadians(d.getCenterLng() - o.getCenterLng());
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(o.getCenterLat())) * Math.cos(Math.toRadians(d.getCenterLat()))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return Math.round(6371.0 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 1.25);
    }

    private HubEntity resolveNearestActiveHub(String provinceId, double targetLat, double targetLng) {
        List<HubEntity> candidates = hubRepository.findAllByProvinceIdAndActiveTrue(provinceId);
        if (candidates.isEmpty()) {
            candidates = hubRepository.findAllByActiveTrue();
        }
        return candidates.stream()
                .min(Comparator.comparingDouble(h -> rawDistanceKm(targetLat, targetLng, h.getLat(), h.getLng())))
                .orElse(null);
    }

    private static double rawDistanceKm(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 6371.0 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
