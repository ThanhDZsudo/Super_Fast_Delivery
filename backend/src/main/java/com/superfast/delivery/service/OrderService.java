package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.dto.OrderDtos;
import com.superfast.delivery.entity.CustomerProfileEntity;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.OrderStatusHistoryEntity;
import com.superfast.delivery.entity.PricingRuleEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.ShipmentLegEntity;
import com.superfast.delivery.entity.SurchargeConfigEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.CustomerProfileRepository;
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
import java.util.HashMap;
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
    private final CustomerProfileRepository customerProfileRepository;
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
            CustomerProfileRepository customerProfileRepository,
            HubRepository hubRepository,
            ReferenceCatalogService referenceCatalogService,
            DynamicRedisCacheService dynamicRedisCacheService,
            RateLimitService rateLimitService,
            OrderLifecycleService orderLifecycleService) {
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.customerProfileRepository = customerProfileRepository;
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

        String normalizedVehicle = req.vehicleType().trim().toUpperCase();
        String normalizedCargo = req.cargoType().trim().toUpperCase();
        String normalizedSpeed = req.serviceSpeed().trim().toUpperCase();
        String normalizedPricingModel = req.pricingModel().trim().toUpperCase();

        double safeL = Math.max(1.0, req.lengthCm());
        double safeW = Math.max(1.0, req.widthCm());
        double safeH = Math.max(1.0, req.heightCm());
        double safeActual = Math.max(0.1, req.actualWeightKg());

        String zoneType = origin.getId().equals(dest.getId())
                ? "INTRA_PROVINCE"
                : (origin.isRemote() || dest.isRemote())
                    ? "REMOTE"
                    : origin.getRegion().equals(dest.getRegion()) ? "INTRA_REGION" : "INTER_REGION";

        double distKm = ("INTRA_PROVINCE".equals(zoneType)
                && req.deliveryDistanceKm() != null
                && req.deliveryDistanceKm() > 0)
                ? Math.round(req.deliveryDistanceKm() * 10.0) / 10.0
                : estimateDistanceKm(origin, dest);

        List<PricingRuleEntity> allRules = referenceCatalogService.getAllPricingRules();
        PricingRuleEntity prelimRule = findMatchingPricingRule(
                allRules,
                normalizedPricingModel,
                zoneType,
                normalizedVehicle
        );

        int divisor = (prelimRule != null && prelimRule.getVolumetricDivisor() > 0)
                ? prelimRule.getVolumetricDivisor()
                : ("ZONE_WEIGHT".equals(normalizedPricingModel) ? 5000 : 4000);
        double volumetricKg = Math.round(((safeL * safeW * safeH) / divisor) * 100.0) / 100.0;
        double chargeableKg = Math.round(Math.max(safeActual, volumetricKg) * 100.0) / 100.0;

        validateMotorbikeEligibility(
                normalizedPricingModel,
                normalizedVehicle,
                normalizedCargo,
                normalizedSpeed,
                origin.getId(),
                dest.getId(),
                distKm,
                safeActual,
                safeL,
                safeW,
                safeH,
                divisor
        );

        PricingRuleEntity matchingRule = findMatchingPricingRule(
                allRules,
                normalizedPricingModel,
                zoneType,
                normalizedVehicle,
                chargeableKg
        );

        String customerTier = customerProfileRepository.findByUserId(customer.getId())
                .map(CustomerProfileEntity::getTier)
                .filter(t -> t != null && !t.isBlank())
                .map(t -> t.trim().toUpperCase())
                .orElse("INDIVIDUAL");

        long fee = computeTotalShippingFee(
                origin,
                dest,
                matchingRule,
                referenceCatalogService.getAllSurcharges(),
                normalizedPricingModel,
                zoneType,
                distKm,
                chargeableKg,
                normalizedSpeed,
                normalizedCargo,
                customerTier,
                req.declaredValue(),
                req.codAmount()
        );

        String now = ZonedDateTime.now(OrderLifecycleService.VN_ZONE).format(OrderLifecycleService.ISO_FMT);
        String requestedCode = req.waybillCode() != null ? req.waybillCode().trim().toUpperCase() : "";
        String code = (!requestedCode.isBlank() && !orderRepository.existsByWaybillCodeIgnoreCase(requestedCode))
                ? requestedCode
                : generateUniqueWaybillCode();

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
        order.setCargoType(normalizedCargo);
        order.setServiceSpeed(normalizedSpeed);
        order.setDeliveryModel(req.deliveryModel().trim().toUpperCase());
        order.setFeePayer(req.feePayer().trim().toUpperCase());
        order.setVehicleType(normalizedVehicle);
        order.setPricingModel(normalizedPricingModel);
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

    private static void validateMotorbikeEligibility(
            String pricingModel,
            String vehicleType,
            String cargoType,
            String serviceSpeed,
            String originProvinceId,
            String destProvinceId,
            double effectiveDistanceKm,
            double actualWeightKg,
            double lengthCm,
            double widthCm,
            double heightCm,
            int volumetricDivisor) {
        if (!"MOTORBIKE".equals(vehicleType)) {
            return;
        }
        if ("TRUCK_CHARTER".equals(pricingModel)) {
            throw new ApiExceptions.BadRequestException(
                    "Xe máy không hỗ trợ gói thuê xe tải nguyên chuyến cố định (TRUCK_CHARTER).",
                    Map.of("vehicleType", "Xe máy không hỗ trợ thuê xe tải nguyên chuyến (TRUCK_CHARTER)")
            );
        }
        if ("BULKY".equals(cargoType)) {
            throw new ApiExceptions.BadRequestException(
                    "Chặn xe máy với hàng cồng kềnh (BULKY).",
                    Map.of("vehicleType", "Chặn xe máy với hàng cồng kềnh")
            );
        }
        if ("COLD_CHAIN".equals(cargoType)) {
            throw new ApiExceptions.BadRequestException(
                    "Chuỗi lạnh (COLD_CHAIN) yêu cầu xe van/tải lạnh, không hỗ trợ Xe máy.",
                    Map.of("vehicleType", "Chuỗi lạnh yêu cầu xe van/tải lạnh")
            );
        }
        double maxDim = Math.max(lengthCm, Math.max(widthCm, heightCm));
        double safeDivisor = volumetricDivisor > 0 ? volumetricDivisor : 5000.0;
        double volumetricKg = (lengthCm * widthCm * heightCm) / safeDivisor;
        if (actualWeightKg > 50.0 || volumetricKg > 50.0 || maxDim > 80.0) {
            throw new ApiExceptions.BadRequestException(
                    "Xe máy bị khóa đối với kiện hàng vượt 50kg (thực/quy đổi) hoặc kích thước vượt 80cm.",
                    Map.of("vehicleType", "Vượt tải/kích thước xe máy (>50kg hoặc >80cm)")
            );
        }
        if (!originProvinceId.equals(destProvinceId) || effectiveDistanceKm > 20.0) {
            throw new ApiExceptions.BadRequestException(
                    "Xe máy chỉ áp dụng nội tỉnh trong bán kính ≤ 20 km từ điểm lấy đến điểm giao/bưu cục.",
                    Map.of("vehicleType", "Xe máy chỉ áp dụng nội tỉnh trong bán kính ≤ 20 km")
            );
        }
        if ("ECONOMY".equals(serviceSpeed)) {
            throw new ApiExceptions.BadRequestException(
                    "Xe máy chỉ áp dụng 3 gói tốc độ: Chuẩn (STANDARD), Nhanh (FAST) và Hỏa tốc (EXPRESS).",
                    Map.of("serviceSpeed", "Xe máy chỉ hỗ trợ gói Chuẩn, Nhanh và Hỏa tốc (không hỗ trợ Tiết kiệm)")
            );
        }
    }

    private String generateUniqueWaybillCode() {
        for (int attempt = 0; attempt < 20; attempt++) {
            String candidate = "SFD-2612-" + ThreadLocalRandom.current().nextInt(10000, 99999);
            if (!orderRepository.existsByWaybillCodeIgnoreCase(candidate)) {
                return candidate;
            }
        }
        return "SFD-2612-" + ThreadLocalRandom.current().nextInt(100000, 999999);
    }

    public static PricingRuleEntity findMatchingPricingRule(
            List<PricingRuleEntity> rules,
            String pricingModel,
            String zoneType,
            String vehicleType) {
        return findMatchingPricingRule(rules, pricingModel, zoneType, vehicleType, null);
    }

    public static PricingRuleEntity findMatchingPricingRule(
            List<PricingRuleEntity> rules,
            String pricingModel,
            String zoneType,
            String vehicleType,
            Double chargeableWeightKg) {
        List<PricingRuleEntity> active = rules.stream().filter(PricingRuleEntity::isActive).toList();
        java.util.function.Function<List<PricingRuleEntity>, PricingRuleEntity> pickByWeight = (candidates) -> {
            if (candidates.isEmpty()) return null;
            if (chargeableWeightKg == null || !"ZONE_WEIGHT".equals(pricingModel)) {
                return candidates.get(0);
            }
            for (PricingRuleEntity r : candidates) {
                if (chargeableWeightKg >= r.getMinUnit() && chargeableWeightKg < r.getMaxUnit()) {
                    return r;
                }
            }
            List<PricingRuleEntity> descMax = candidates.stream()
                    .sorted(Comparator.comparingDouble(PricingRuleEntity::getMaxUnit).reversed())
                    .toList();
            if (chargeableWeightKg >= descMax.get(0).getMaxUnit()) {
                return descMax.get(0);
            }
            return candidates.stream()
                    .min(Comparator.comparingDouble(PricingRuleEntity::getMinUnit))
                    .orElse(candidates.get(0));
        };

        List<PricingRuleEntity> exactList = active.stream()
                .filter(r -> pricingModel.equals(r.getPricingModel())
                        && zoneType.equals(r.getZoneType())
                        && vehicleType.equals(r.getVehicleType()))
                .toList();
        PricingRuleEntity exact = pickByWeight.apply(exactList);
        if (exact != null) {
            return exact;
        }
        if ("TRUCK_CHARTER".equals(pricingModel) || "DISTANCE_TIER".equals(pricingModel)) {
            PricingRuleEntity picked = pickByWeight.apply(active.stream()
                    .filter(r -> pricingModel.equals(r.getPricingModel())
                            && "INTER_REGION".equals(r.getZoneType())
                            && vehicleType.equals(r.getVehicleType()))
                    .toList());
            if (picked != null) return picked;
            picked = pickByWeight.apply(active.stream()
                    .filter(r -> pricingModel.equals(r.getPricingModel()) && vehicleType.equals(r.getVehicleType()))
                    .toList());
            if (picked != null) return picked;
            picked = pickByWeight.apply(active.stream()
                    .filter(r -> pricingModel.equals(r.getPricingModel()) && zoneType.equals(r.getZoneType()))
                    .toList());
            if (picked != null) return picked;
            picked = pickByWeight.apply(active.stream()
                    .filter(r -> pricingModel.equals(r.getPricingModel()))
                    .toList());
            return picked != null ? picked : (rules.isEmpty() ? null : rules.get(0));
        }
        PricingRuleEntity picked = pickByWeight.apply(active.stream()
                .filter(r -> pricingModel.equals(r.getPricingModel()) && zoneType.equals(r.getZoneType()))
                .toList());
        if (picked != null) return picked;
        picked = pickByWeight.apply(active.stream()
                .filter(r -> pricingModel.equals(r.getPricingModel()) && vehicleType.equals(r.getVehicleType()))
                .toList());
        if (picked != null) return picked;
        picked = pickByWeight.apply(active.stream()
                .filter(r -> pricingModel.equals(r.getPricingModel()))
                .toList());
        return picked != null ? picked : (rules.isEmpty() ? null : rules.get(0));
    }

    private static long computeTruckCharterBaseFreight(
            ProvinceEntity origin,
            ProvinceEntity dest,
            String zoneType,
            PricingRuleEntity matchingRule) {
        double basePrice = matchingRule != null ? matchingRule.getBasePrice().doubleValue() : 14_000_000.0;
        double reverseDelta = matchingRule != null ? matchingRule.getStepPrice().doubleValue() : 0.0;

        String origRegion = origin.getRegion();
        String destRegion = dest.getRegion();
        boolean isNorthbound =
                ("SOUTH".equals(origRegion) && ("NORTH".equals(destRegion) || "CENTRAL".equals(destRegion)))
                || ("CENTRAL".equals(origRegion) && "NORTH".equals(destRegion));
        double fullCorridorRate = isNorthbound ? (basePrice + reverseDelta) : basePrice;

        if ("INTRA_PROVINCE".equals(zoneType)) {
            return Math.round(basePrice * 0.25);
        }
        if ("INTRA_REGION".equals(zoneType)) {
            return (matchingRule != null && "INTRA_REGION".equals(matchingRule.getZoneType()))
                    ? Math.round(basePrice)
                    : Math.round(basePrice * 0.35);
        }
        boolean isFullNorthSouth =
                ("NORTH".equals(origRegion) && "SOUTH".equals(destRegion))
                || ("SOUTH".equals(origRegion) && "NORTH".equals(destRegion));
        double corridorRatio = isFullNorthSouth ? 1.0 : 0.6;
        double remoteFactor = "REMOTE".equals(zoneType) ? 1.1 : 1.0;
        return Math.round(fullCorridorRate * corridorRatio * remoteFactor);
    }

    public static long computeTotalShippingFee(
            ProvinceEntity origin,
            ProvinceEntity dest,
            PricingRuleEntity matchingRule,
            List<SurchargeConfigEntity> surchargeList,
            String pricingModel,
            String zoneType,
            double standardDistanceKm,
            double chargeableWeightKg,
            String serviceSpeed,
            String cargoType,
            String customerTier,
            BigDecimal declaredValue,
            BigDecimal codAmount) {
        Map<String, SurchargeConfigEntity> surcharges = new HashMap<>();
        for (SurchargeConfigEntity sc : surchargeList) {
            surcharges.put(sc.getConfigKey(), sc);
        }

        long baseFreightFee;
        if ("ZONE_WEIGHT".equals(pricingModel)) {
            double includedWeight = (matchingRule != null && matchingRule.getMinUnit() > 0)
                    ? matchingRule.getMinUnit()
                    : (matchingRule != null ? matchingRule.getMaxUnit() : 20.0);
            double stepUnit = Math.max(0.1, matchingRule != null ? matchingRule.getStepUnit() : 1.0);
            double stepPrice = matchingRule != null ? matchingRule.getStepPrice().doubleValue() : 3500.0;
            double basePrice = matchingRule != null ? matchingRule.getBasePrice().doubleValue() : 15500.0;
            long extraUnits = (long) Math.ceil(Math.max(0.0, chargeableWeightKg - includedWeight) / stepUnit);
            baseFreightFee = Math.round(basePrice + extraUnits * stepPrice);
        } else if ("DISTANCE_TIER".equals(pricingModel)) {
            double openFee = matchingRule != null ? matchingRule.getBasePrice().doubleValue() : 250_000.0;
            double perKm = matchingRule != null ? matchingRule.getStepPrice().doubleValue() : 8_000.0;
            double tollFee = "INTRA_PROVINCE".equals(zoneType) ? 0.0 : resolveRuleTollFee(matchingRule);
            baseFreightFee = Math.round(openFee + standardDistanceKm * perKm + tollFee);
        } else {
            baseFreightFee = computeTruckCharterBaseFreight(origin, dest, zoneType, matchingRule);
        }

        double speedFallback = switch (serviceSpeed) {
            case "EXPRESS" -> 1.8;
            case "FAST" -> 1.3;
            case "ECONOMY" -> 0.8;
            default -> 1.0;
        };
        double speedMultiplier = surchargeValue(surcharges, "SPEED_" + serviceSpeed, speedFallback);
        long speedAdjusted = Math.round(baseFreightFee * speedMultiplier);

        double cargoFallback = switch (cargoType) {
            case "FRAGILE" -> 20000.0;
            case "HIGH_VALUE" -> 35000.0;
            case "COLD_CHAIN" -> 65000.0;
            case "BULKY" -> 80000.0;
            case "SPECIAL" -> 50000.0;
            default -> 0.0;
        };
        long cargoSurcharge = Math.round(surchargeValue(surcharges, "CARGO_" + cargoType, cargoFallback));

        double fuelPct = surchargeValue(surcharges, "FUEL_PCT", 5.0);
        long fuelSurcharge = Math.round((baseFreightFee * fuelPct) / 100.0);

        double tierFallback = switch (customerTier) {
            case "SHOP" -> 8.0;
            case "ENTERPRISE" -> 15.0;
            default -> 0.0;
        };
        double discountRate = surchargeValue(surcharges, "DISCOUNT_" + customerTier, tierFallback);

        long subtotalBeforeDiscount = speedAdjusted + cargoSurcharge + fuelSurcharge;
        long discountAmount = Math.round((subtotalBeforeDiscount * discountRate) / 100.0);

        double declared = declaredValue != null ? Math.max(0.0, declaredValue.doubleValue()) : 0.0;
        SurchargeConfigEntity insCfg = surcharges.get("INSURANCE_PCT");
        double insPct = insCfg != null ? insCfg.getConfigValue() : 0.5;
        long insMin = (insCfg != null && insCfg.getMinFee() != null) ? insCfg.getMinFee().longValue() : 15000L;
        long insuranceFee = (declared > 1_000_000.0 || "HIGH_VALUE".equals(cargoType))
                ? Math.max(insMin, Math.round((declared * insPct) / 100.0))
                : 0L;

        double cod = codAmount != null ? Math.max(0.0, codAmount.doubleValue()) : 0.0;
        SurchargeConfigEntity codCfg = surcharges.get("COD_PCT");
        double codPct = codCfg != null ? codCfg.getConfigValue() : 1.0;
        long codMin = (codCfg != null && codCfg.getMinFee() != null) ? codCfg.getMinFee().longValue() : 10000L;
        long codFee = cod > 0.0
                ? Math.max(codMin, Math.round((cod * codPct) / 100.0))
                : 0L;

        return Math.max(12000L, subtotalBeforeDiscount - discountAmount + insuranceFee + codFee);
    }

    private static double surchargeValue(Map<String, SurchargeConfigEntity> map, String key, double fallback) {
        SurchargeConfigEntity cfg = map.get(key);
        return cfg != null ? cfg.getConfigValue() : fallback;
    }

    private static double resolveRuleTollFee(PricingRuleEntity rule) {
        if (rule == null) return 120000.0;
        if ("INTRA_PROVINCE".equals(rule.getZoneType())) return 0.0;
        if ("INTRA_REGION".equals(rule.getZoneType()) && "VAN".equals(rule.getVehicleType())) return 80000.0;
        if ("INTER_REGION".equals(rule.getZoneType()) && "TRUCK_2T".equals(rule.getVehicleType())) return 250000.0;
        if ("INTER_REGION".equals(rule.getZoneType()) && "TRUCK_5T".equals(rule.getVehicleType())) return 350000.0;
        if ("INTER_REGION".equals(rule.getZoneType()) && "TRUCK_CONTAINER".equals(rule.getVehicleType())) return 550000.0;
        return 120000.0;
    }

    public static double estimateDistanceKm(ProvinceEntity o, ProvinceEntity d) {
        if (o.getId().equals(d.getId())) return 18.0;
        double straight = rawDistanceKm(o.getCenterLat(), o.getCenterLng(), d.getCenterLat(), d.getCenterLng());
        return Math.max(25.0, Math.round(straight * 1.28));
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
