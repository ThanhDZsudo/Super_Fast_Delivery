package com.superfast.delivery.service;

import com.superfast.delivery.dto.B2b2cDtos;
import com.superfast.delivery.entity.AuditLogEntity;
import com.superfast.delivery.entity.DriverProfileEntity;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.OrderStatusHistoryEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.ShipmentLegEntity;
import com.superfast.delivery.entity.UserEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.AuditLogRepository;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Nghiệp vụ vận tải B2B2C khép kín:
 * Shop -> Kho gốc duyệt -> Tài xế 1 lấy hàng -> Kho gốc kiểm tra & dán tem (+1 kho)
 * -> Gợi ý & chọn Kho đích gần Khách, kiểm tra & trừ kho (-1) -> Tài xế 2 trung chuyển
 * -> Kho đích kiểm tra tem (+1 kho) -> Tài xế 3 nhận & trừ kho (-1) giao Khách.
 */
@Service
public class B2b2cRelayService {

    private final OrderRepository orderRepository;
    private final HubRepository hubRepository;
    private final ShipmentLegRepository legRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final UserRepository userRepository;
    private final AuditLogRepository auditLogRepository;
    private final ReferenceCatalogService referenceCatalogService;
    private final DynamicRedisCacheService dynamicRedisCacheService;

    public B2b2cRelayService(
            OrderRepository orderRepository,
            HubRepository hubRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository,
            DriverProfileRepository driverProfileRepository,
            UserRepository userRepository,
            AuditLogRepository auditLogRepository,
            ReferenceCatalogService referenceCatalogService,
            DynamicRedisCacheService dynamicRedisCacheService) {
        this.orderRepository = orderRepository;
        this.hubRepository = hubRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.userRepository = userRepository;
        this.auditLogRepository = auditLogRepository;
        this.referenceCatalogService = referenceCatalogService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
    }

    public Map<String, Object> recommendHubs(
            String originProvinceId,
            String destProvinceId,
            Double senderLat,
            Double senderLng,
            Double receiverLat,
            Double receiverLng) {
        ProvinceEntity origProv = referenceCatalogService.findProvinceInRam(originProvinceId).orElse(null);
        ProvinceEntity destProv = referenceCatalogService.findProvinceInRam(destProvinceId).orElse(null);

        double sLat = senderLat != null ? senderLat : (origProv != null ? origProv.getCenterLat() : 21.0285);
        double sLng = senderLng != null ? senderLng : (origProv != null ? origProv.getCenterLng() : 105.8542);
        double rLat = receiverLat != null ? receiverLat : (destProv != null ? destProv.getCenterLat() : 10.7769);
        double rLng = receiverLng != null ? receiverLng : (destProv != null ? destProv.getCenterLng() : 106.7009);

        List<HubEntity> originCandidates = sortHubsByDistance(originProvinceId, sLat, sLng);
        List<HubEntity> destCandidates = sortHubsByDistance(destProvinceId, rLat, rLng);

        HubEntity originBest = originCandidates.isEmpty() ? null : originCandidates.get(0);
        List<Map<String, Object>> destTop = new ArrayList<>();
        for (int i = 0; i < Math.min(3, destCandidates.size()); i++) {
            HubEntity h = destCandidates.get(i);
            destTop.add(Map.of(
                    "hub", h,
                    "distanceKm", round1(haversineKm(rLat, rLng, h.getLat(), h.getLng()))
            ));
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("originHub", originBest);
        out.put("originDistanceKm", originBest != null
                ? round1(haversineKm(sLat, sLng, originBest.getLat(), originBest.getLng()))
                : 0.0);
        out.put("destHubs", destTop);
        return out;
    }

    @Transactional
    public Map<String, Object> originApprove(UserPrincipal actor, String orderId, String driver1Id) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (ord.getB2b2cStage() != null && !"SUBMITTED_TO_ORIGIN_HUB".equals(ord.getB2b2cStage())) {
            throw new ApiExceptions.BadRequestException("Đơn hàng không ở trạng thái chờ Kho gốc duyệt.");
        }
        String now = nowIso();
        HubEntity originHub = resolveOrAssignOriginHub(ord);

        ord.setStatus("PICKUP_REQUESTED");
        ord.setB2b2cStage("ORIGIN_HUB_APPROVED");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        List<ShipmentLegEntity> legs = legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId());
        ShipmentLegEntity leg1 = legs.stream()
                .filter(l -> "FIRST_MILE".equals(l.getLegType()) || l.getLegSequence() == 1)
                .findFirst()
                .orElseGet(() -> {
                    ShipmentLegEntity l = new ShipmentLegEntity();
                    l.setId("leg-" + UUID.randomUUID().toString().substring(0, 8));
                    l.setOrderId(ord.getId());
                    l.setWaybillCode(ord.getWaybillCode());
                    l.setLegSequence(1);
                    return l;
                });

        leg1.setLegType("FIRST_MILE");
        leg1.setFromProvinceId(ord.getOriginProvinceId());
        leg1.setToProvinceId(ord.getOriginProvinceId());
        leg1.setFromLabel(ord.getSenderAddress());
        leg1.setToLabel(originHub.getName());
        leg1.setHubId(originHub.getId());
        String resolvedD1 = driver1Id != null && !driver1Id.isBlank() ? resolveAssignedDriverId(driver1Id) : null;
        if (resolvedD1 != null) {
            leg1.setDriverId(resolvedD1);
            leg1.setStatus("ASSIGNED");
        } else {
            leg1.setStatus("PENDING");
        }
        legRepository.saveAndFlush(leg1);

        appendHistory(ord.getId(), "PICKUP_REQUESTED",
                "Kho gốc đã duyệt đơn & đẩy Chặng 1 cho Tài xế",
                "Kho " + originHub.getName() + " đã duyệt vận đơn và phát yêu cầu lấy hàng tại Shop.",
                actor.getFullName(), originHub.getName(), now);
        appendAudit(actor, "B2B2C_ORIGIN_APPROVE", "orders#" + ord.getWaybillCode(),
                "Duyệt đơn tại Kho gốc " + originHub.getHubCode() + " & mở Chặng 1", "OPERATIONS");
        evictOrderCaches(ord);

        return Map.of("order", ord, "activeLeg", leg1);
    }

    @Transactional
    public Map<String, Object> acceptLeg(UserPrincipal driver, String legId) {
        String orderId = legRepository.findOrderIdById(legId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy chặng vận chuyển: " + legId));
        // Lock strictly in canonical order Order -> ShipmentLeg to prevent AB-BA deadlocks
        OrderEntity ord = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy vận đơn: " + orderId));
        ShipmentLegEntity leg = legRepository.findByIdForUpdate(legId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy chặng vận chuyển: " + legId));

        if ((leg.getAcceptedAt() != null && !leg.getAcceptedAt().isBlank())
                || "IN_PROGRESS".equals(leg.getStatus())
                || "COMPLETED".equals(leg.getStatus())) {
            throw new ApiExceptions.ConflictException(
                    "Chặng vận chuyển này đã có tài xế khác nhận hoặc đang thực hiện.");
        }

        String driverProfileId = driverProfileRepository.findByUserId(driver.getId())
                .map(DriverProfileEntity::getId)
                .orElse(driver.getId());
        String syntheticProfileId = "drv-" + driver.getId();
        if (leg.getDriverId() != null && !leg.getDriverId().isBlank()
                && !"ADMIN".equals(driver.getRole())
                && !leg.getDriverId().equals(driverProfileId)
                && !leg.getDriverId().equals(driver.getId())
                && !leg.getDriverId().equals(syntheticProfileId)) {
            throw new ApiExceptions.ForbiddenException("Chặng này đã được phân công cho Tài xế khác.");
        }

        String now = nowIso();
        leg.setDriverId(driverProfileId);
        leg.setAcceptedAt(now);
        leg.setStatus("IN_PROGRESS");
        legRepository.saveAndFlush(leg);

        if ("FIRST_MILE".equals(leg.getLegType())) {
            ord.setB2b2cStage("LEG1_DRIVER_ACCEPTED");
            ord.setUpdatedAt(now);
            orderRepository.saveAndFlush(ord);
        }

        appendHistory(ord.getId(), ord.getStatus(),
                "Tài xế xác nhận nhận chặng " + leg.getLegType(),
                "Tài xế " + driver.getFullName() + " đã nhận đơn chặng " + leg.getLegSequence() + ".",
                driver.getFullName(), leg.getFromLabel(), now);
        evictOrderCaches(ord);
        return Map.of("order", ord, "leg", leg);
    }

    @Transactional
    public Map<String, Object> pickupFromShop(UserPrincipal driver, String orderId) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        ShipmentLegEntity leg1 = legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId()).stream()
                .filter(l -> "FIRST_MILE".equals(l.getLegType()) || l.getLegSequence() == 1)
                .findFirst()
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Chưa có Chặng 1 (FIRST_MILE) để lấy hàng."));
        leg1 = legRepository.findByIdForUpdate(leg1.getId()).orElse(leg1);

        if (leg1.getAcceptedAt() == null || leg1.getAcceptedAt().isBlank()) {
            throw new ApiExceptions.BadRequestException("Tài xế Chặng 1 phải xác nhận nhận đơn trước khi lấy hàng từ Shop.");
        }

        String now = nowIso();
        ord.setStatus("PICKED_UP");
        ord.setB2b2cStage("LEG1_PICKED_UP_FROM_SHOP");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        appendHistory(ord.getId(), "PICKED_UP",
                "Tài xế đã nhận hàng tại Shop (PICKED_UP)",
                "Tài xế " + driver.getFullName() + " đã nhận hàng từ Shop và đang vận chuyển về Kho gốc.",
                driver.getFullName(), ord.getSenderAddress(), now);
        evictOrderCaches(ord);
        return Map.of("order", ord, "activeLeg", leg1);
    }

    @Transactional
    public Map<String, Object> originInspectAndStock(
            UserPrincipal staff,
            String orderId,
            B2b2cDtos.OriginInspectRequest req) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (!"LEG1_PICKED_UP_FROM_SHOP".equals(ord.getB2b2cStage()) && !"PICKED_UP".equals(ord.getStatus())) {
            throw new ApiExceptions.BadRequestException("Đơn hàng chưa được Tài xế lấy từ Shop về Kho gốc.");
        }
        if (ord.isOriginStocked()) {
            throw new ApiExceptions.ConflictException("Đơn hàng đã được nhập kho gốc trước đó.");
        }
        if (!req.passed()) {
            throw new ApiExceptions.BadRequestException(
                    "Kiểm định kiện hàng tại Kho gốc không đạt: "
                            + (req.note() != null && !req.note().isBlank() ? req.note().trim() : "Cần đóng gói lại/hoàn Shop")
            );
        }

        // Lock strictly in canonical order Order -> ShipmentLeg -> Hub
        for (ShipmentLegEntity l : legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId())) {
            if ("FIRST_MILE".equals(l.getLegType()) || l.getLegSequence() == 1) {
                ShipmentLegEntity lockedLeg = legRepository.findByIdForUpdate(l.getId()).orElse(l);
                lockedLeg.setStatus("COMPLETED");
                legRepository.saveAndFlush(lockedLeg);
            }
        }

        HubEntity originHub = resolveOrAssignOriginHubForUpdate(ord);
        String now = nowIso();
        String finalStamp = (req.stampCode() != null && !req.stampCode().isBlank())
                ? req.stampCode().trim().toUpperCase()
                : "TEM-" + originHub.getHubCode() + "-" + ord.getWaybillCode().replace("SFD-", "");

        originHub.setStockCount(originHub.getStockCount() + 1);
        hubRepository.saveAndFlush(originHub);

        ord.setStampCode(finalStamp);
        ord.setOriginInspectedAt(now);
        ord.setOriginStocked(true);
        ord.setStatus("IN_ORIGIN_HUB");
        ord.setB2b2cStage("ORIGIN_HUB_INSPECTED_STAMPED");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        appendHistory(ord.getId(), "IN_ORIGIN_HUB",
                "Kho gốc đã kiểm tra, dán tem & nhập kho (+1)",
                "Kho " + originHub.getName() + " đã kiểm tra đạt, dán tem " + finalStamp
                        + " và nhập tồn kho (" + originHub.getStockCount() + " kiện).",
                staff.getFullName(), originHub.getName(), now);
        appendAudit(staff, "B2B2C_ORIGIN_STOCK_IN", "orders#" + ord.getWaybillCode(),
                "Nhập kho " + originHub.getHubCode() + " (+1), dán tem " + finalStamp, "INVENTORY");
        evictOrderCaches(ord);

        return Map.of(
                "order", ord,
                "originHubStockCount", originHub.getStockCount(),
                "stampCode", finalStamp
        );
    }

    @Transactional
    public Map<String, Object> originDispatchToDestHub(
            UserPrincipal staff,
            String orderId,
            B2b2cDtos.OriginDispatchDestRequest req) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (!ord.isOriginStocked()
                || ord.getStampCode() == null
                || ord.getStampCode().isBlank()
                || !"ORIGIN_HUB_INSPECTED_STAMPED".equals(ord.getB2b2cStage())
                || (ord.getOriginDeductedAt() != null && !ord.getOriginDeductedAt().isBlank())) {
            throw new ApiExceptions.BadRequestException(
                    "Không thể trừ kho xuất chuyến: đơn chưa được kiểm tra/dán tem hoặc đã trừ kho gốc trước đó.");
        }

        HubEntity originHub = resolveOrAssignOriginHubForUpdate(ord);
        if (originHub.getStockCount() < 1) {
            throw new ApiExceptions.BadRequestException("Tồn kho tại Kho gốc không đủ để xuất trừ kho.");
        }
        HubEntity destHub = hubRepository.findById(req.destHubId().trim())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Kho đích được chọn không tồn tại."));

        String now = nowIso();
        originHub.setStockCount(originHub.getStockCount() - 1);
        hubRepository.saveAndFlush(originHub);

        ord.setDestHubId(destHub.getId());
        ord.setOriginStocked(false);
        ord.setOriginDeductedAt(now);
        ord.setB2b2cStage("ORIGIN_DISPATCHED_DEDUCTED");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        ShipmentLegEntity leg2 = new ShipmentLegEntity();
        leg2.setId("leg-" + UUID.randomUUID().toString().substring(0, 8));
        leg2.setOrderId(ord.getId());
        leg2.setWaybillCode(ord.getWaybillCode());
        leg2.setLegSequence(2);
        leg2.setLegType("INTER_PROVINCE");
        leg2.setFromProvinceId(originHub.getProvinceId());
        leg2.setToProvinceId(destHub.getProvinceId());
        leg2.setFromLabel(originHub.getName());
        leg2.setToLabel(destHub.getName());
        leg2.setHubId(destHub.getId());
        String resolvedD2 = req.driver2Id() != null && !req.driver2Id().isBlank() ? resolveAssignedDriverId(req.driver2Id()) : null;
        if (resolvedD2 != null) {
            leg2.setDriverId(resolvedD2);
            leg2.setStatus("ASSIGNED");
        } else {
            leg2.setStatus("PENDING");
        }
        legRepository.saveAndFlush(leg2);

        appendHistory(ord.getId(), "IN_ORIGIN_HUB",
                "Đã kiểm tra hệ thống, trừ kho gốc (-1) & chuyển đơn Chặng 2",
                "Xuất kho " + originHub.getName() + " (-1 tồn kho) giao về " + destHub.getName()
                        + " (gần Khách hàng) và đẩy Chặng 2 lên hệ thống cho Tài xế nhận.",
                staff.getFullName(), originHub.getName(), now);
        appendAudit(staff, "B2B2C_ORIGIN_STOCK_OUT", "orders#" + ord.getWaybillCode(),
                "Trừ kho gốc " + originHub.getHubCode() + " (-1), chỉ định đích " + destHub.getHubCode(), "INVENTORY");
        evictOrderCaches(ord);

        return Map.of(
                "order", ord,
                "originHubStockCount", originHub.getStockCount(),
                "activeLeg", leg2
        );
    }

    @Transactional
    public Map<String, Object> pickupAtOriginHub(UserPrincipal driver, String orderId) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (!"ORIGIN_DISPATCHED_DEDUCTED".equals(ord.getB2b2cStage())) {
            throw new ApiExceptions.BadRequestException("Đơn chưa được Kho gốc kiểm tra xuất kho đẩy Chặng 2.");
        }
        ShipmentLegEntity leg2 = findLegByTypeForUpdate(ord.getId(), "INTER_PROVINCE", 2);
        if (leg2.getAcceptedAt() == null || leg2.getAcceptedAt().isBlank()) {
            throw new ApiExceptions.BadRequestException("Tài xế Chặng 2 cần xác nhận nhận đơn trước khi lấy hàng tại Kho gốc.");
        }

        String now = nowIso();
        leg2.setStatus("IN_PROGRESS");
        legRepository.saveAndFlush(leg2);

        ord.setStatus("LINEHAUL_IN_TRANSIT");
        ord.setB2b2cStage("LEG2_DRIVER_ACCEPTED");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        appendHistory(ord.getId(), "LINEHAUL_IN_TRANSIT",
                "Tài xế Chặng 2 đã lấy hàng tại Kho gốc đang giao tới Kho đích",
                "Tài xế " + driver.getFullName() + " đã nhận kiện từ " + leg2.getFromLabel() + " tới " + leg2.getToLabel() + ".",
                driver.getFullName(), leg2.getFromLabel(), now);
        evictOrderCaches(ord);
        return Map.of("order", ord, "activeLeg", leg2);
    }

    @Transactional
    public Map<String, Object> dropoffAtDestHub(UserPrincipal driver, String orderId) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (!"LEG2_DRIVER_ACCEPTED".equals(ord.getB2b2cStage()) && !"LINEHAUL_IN_TRANSIT".equals(ord.getStatus())) {
            throw new ApiExceptions.BadRequestException("Đơn chưa trong trạng thái Tài xế Chặng 2 đang trung chuyển tới Kho đích.");
        }
        ShipmentLegEntity leg2 = findLegByTypeForUpdate(ord.getId(), "INTER_PROVINCE", 2);
        String now = nowIso();
        leg2.setStatus("COMPLETED");
        legRepository.saveAndFlush(leg2);

        ord.setB2b2cStage("LEG2_DELIVERED_TO_DEST_HUB");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        appendHistory(ord.getId(), ord.getStatus(),
                "Tài xế Chặng 2 đã giao hàng tới Bưu cục/Kho đích chỉ định",
                "Tài xế " + driver.getFullName() + " đã bàn giao kiện hàng tại " + leg2.getToLabel() + ".",
                driver.getFullName(), leg2.getToLabel(), now);
        evictOrderCaches(ord);
        return Map.of("order", ord, "activeLeg", leg2);
    }

    @Transactional
    public Map<String, Object> destInspectAndStock(
            UserPrincipal staff,
            String orderId,
            B2b2cDtos.DestInspectRequest req) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (!"LEG2_DELIVERED_TO_DEST_HUB".equals(ord.getB2b2cStage())) {
            throw new ApiExceptions.BadRequestException("Kiện hàng chưa được Tài xế Chặng 2 bàn giao tới Kho đích.");
        }
        if (ord.isDestStocked()) {
            throw new ApiExceptions.ConflictException("Đơn hàng đã được nhập kho đích trước đó.");
        }
        if (!req.conditionOk()) {
            throw new ApiExceptions.BadRequestException("Kiểm tra ngoại quan tại Kho đích không đạt.");
        }
        if (ord.getStampCode() == null || !ord.getStampCode().equalsIgnoreCase(req.scannedStampCode().trim())) {
            throw new ApiExceptions.BadRequestException(
                    "Mã tem kiểm tra tại Kho đích (" + req.scannedStampCode() + ") không khớp tem Kho gốc đã dán ("
                            + (ord.getStampCode() != null ? ord.getStampCode() : "chưa có") + ").");
        }

        HubEntity destHub = resolveDestHubForUpdate(ord);
        String now = nowIso();
        destHub.setStockCount(destHub.getStockCount() + 1);
        hubRepository.saveAndFlush(destHub);

        ord.setDestInspectedAt(now);
        ord.setDestStocked(true);
        ord.setStatus("IN_DEST_HUB");
        ord.setB2b2cStage("DEST_HUB_INSPECTED_STOCKED");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        appendHistory(ord.getId(), "IN_DEST_HUB",
                "Kho đích đã kiểm tra đúng tem " + ord.getStampCode() + " & nhập kho (+1)",
                "Kho " + destHub.getName() + " xác nhận đúng tem " + ord.getStampCode()
                        + ", nhập tồn kho đích (" + destHub.getStockCount() + " kiện).",
                staff.getFullName(), destHub.getName(), now);
        appendAudit(staff, "B2B2C_DEST_STOCK_IN", "orders#" + ord.getWaybillCode(),
                "Đối chiếu đúng tem " + ord.getStampCode() + " & nhập kho đích " + destHub.getHubCode() + " (+1)", "INVENTORY");
        evictOrderCaches(ord);

        return Map.of(
                "order", ord,
                "destHubStockCount", destHub.getStockCount()
        );
    }

    @Transactional
    public Map<String, Object> destPublishLastMile(UserPrincipal staff, String orderId, String driver3Id) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (!"DEST_HUB_INSPECTED_STOCKED".equals(ord.getB2b2cStage()) || !ord.isDestStocked()) {
            throw new ApiExceptions.BadRequestException("Kho đích chưa hoàn tất kiểm tra tem & nhập kho đích.");
        }
        HubEntity destHub = resolveDestHub(ord);
        String now = nowIso();

        ShipmentLegEntity leg3 = new ShipmentLegEntity();
        leg3.setId("leg-" + UUID.randomUUID().toString().substring(0, 8));
        leg3.setOrderId(ord.getId());
        leg3.setWaybillCode(ord.getWaybillCode());
        leg3.setLegSequence(3);
        leg3.setLegType("LAST_MILE");
        leg3.setFromProvinceId(destHub.getProvinceId());
        leg3.setToProvinceId(ord.getDestProvinceId());
        leg3.setFromLabel(destHub.getName());
        leg3.setToLabel(ord.getReceiverAddress());
        leg3.setHubId(destHub.getId());
        String resolvedD3 = driver3Id != null && !driver3Id.isBlank() ? resolveAssignedDriverId(driver3Id) : null;
        if (resolvedD3 != null) {
            leg3.setDriverId(resolvedD3);
            leg3.setStatus("ASSIGNED");
        } else {
            leg3.setStatus("PENDING");
        }
        legRepository.saveAndFlush(leg3);

        ord.setB2b2cStage("DEST_DISPATCHED_TO_LAST_MILE");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        appendHistory(ord.getId(), "IN_DEST_HUB",
                "Kho đích đã đẩy đơn Chặng cuối lên hệ thống cho Tài xế",
                "Kho " + destHub.getName() + " mở Chặng 3 giao tới " + ord.getReceiverAddress() + ".",
                staff.getFullName(), destHub.getName(), now);
        evictOrderCaches(ord);
        return Map.of("order", ord, "activeLeg", leg3);
    }

    @Transactional
    public Map<String, Object> lastMilePickupFromDestHub(UserPrincipal driver, String orderId) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (!"DEST_DISPATCHED_TO_LAST_MILE".equals(ord.getB2b2cStage())
                || !ord.isDestStocked()
                || (ord.getDestDeductedAt() != null && !ord.getDestDeductedAt().isBlank())) {
            throw new ApiExceptions.BadRequestException("Đơn chưa mở Chặng 3 hoặc chưa có trong tồn kho Kho đích.");
        }
        ShipmentLegEntity leg3 = findLegByTypeForUpdate(ord.getId(), "LAST_MILE", 3);
        if (leg3.getAcceptedAt() == null || leg3.getAcceptedAt().isBlank()) {
            throw new ApiExceptions.BadRequestException("Tài xế Chặng 3 cần xác nhận nhận đơn trước khi lấy hàng khỏi Kho đích.");
        }
        HubEntity destHub = resolveDestHubForUpdate(ord);
        if (destHub.getStockCount() < 1) {
            throw new ApiExceptions.BadRequestException("Tồn kho tại Kho đích không đủ để xuất đi giao.");
        }

        String now = nowIso();
        destHub.setStockCount(destHub.getStockCount() - 1);
        hubRepository.saveAndFlush(destHub);

        leg3.setStatus("IN_PROGRESS");
        legRepository.saveAndFlush(leg3);

        ord.setDestStocked(false);
        ord.setDestDeductedAt(now);
        ord.setStatus("OUT_FOR_DELIVERY");
        ord.setB2b2cStage("LEG3_DRIVER_ACCEPTED_DELIVERING");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        appendHistory(ord.getId(), "OUT_FOR_DELIVERY",
                "Tài xế Chặng cuối đã lấy hàng & trừ Kho đích (-1) đi giao Khách",
                "Tài xế " + driver.getFullName() + " đang giao chặng cuối từ " + destHub.getName() + ".",
                driver.getFullName(), destHub.getName(), now);
        appendAudit(driver, "B2B2C_DEST_STOCK_OUT", "orders#" + ord.getWaybillCode(),
                "Trừ kho đích " + destHub.getHubCode() + " (-1) để giao Khách", "INVENTORY");
        evictOrderCaches(ord);

        return Map.of(
                "order", ord,
                "destHubStockCount", destHub.getStockCount(),
                "activeLeg", leg3
        );
    }

    @Transactional
    public Map<String, Object> deliverToCustomer(
            UserPrincipal driver,
            String orderId,
            B2b2cDtos.DeliverRequest req) {
        OrderEntity ord = loadOrderForUpdate(orderId);
        if (!"LEG3_DRIVER_ACCEPTED_DELIVERING".equals(ord.getB2b2cStage()) && !"OUT_FOR_DELIVERY".equals(ord.getStatus())) {
            throw new ApiExceptions.BadRequestException("Đơn chưa trong trạng thái Tài xế đang giao cho Khách.");
        }
        ShipmentLegEntity leg3 = findLegByTypeForUpdate(ord.getId(), "LAST_MILE", 3);
        String now = nowIso();
        leg3.setStatus("COMPLETED");
        legRepository.saveAndFlush(leg3);

        ord.setStatus("DELIVERED");
        ord.setB2b2cStage("DELIVERED_TO_CUSTOMER");
        ord.setUpdatedAt(now);
        orderRepository.saveAndFlush(ord);

        String coords = (req.lat() != null && req.lng() != null)
                ? String.format(" (GPS: %.4f, %.4f)", req.lat(), req.lng())
                : "";
        appendHistory(ord.getId(), "DELIVERED",
                "Giao hàng thành công tới Khách hàng (DELIVERED • B2B2C)",
                (req.podNote() != null && !req.podNote().isBlank() ? req.podNote().trim() : "Đã bàn giao thành công") + coords,
                driver.getFullName(), ord.getReceiverAddress(), now);
        evictOrderCaches(ord);
        return Map.of("order", ord, "activeLeg", leg3);
    }

    public Map<String, Object> syncSnapshot(UserPrincipal principal) {
        String role = principal.getRole();
        List<ShipmentLegEntity> legs;
        if ("DRIVER".equals(role)) {
            String profileId = driverProfileRepository.findByUserId(principal.getId())
                    .map(DriverProfileEntity::getId)
                    .orElse(principal.getId());
            String synthId = "drv-" + principal.getId();
            legs = legRepository.findAll().stream()
                    .filter(l -> profileId.equals(l.getDriverId())
                            || principal.getId().equals(l.getDriverId())
                            || synthId.equals(l.getDriverId())
                            || l.getDriverId() == null
                            || l.getDriverId().isBlank())
                    .toList();
        } else if ("CUSTOMER".equals(role)) {
            List<String> custOrderIds = orderRepository.findAllByCustomerIdOrderByCreatedAtDesc(principal.getId())
                    .stream().map(OrderEntity::getId).toList();
            legs = custOrderIds.isEmpty()
                    ? List.of()
                    : legRepository.findAll().stream()
                            .filter(l -> custOrderIds.contains(l.getOrderId()))
                            .toList();
        } else {
            legs = legRepository.findAll();
        }

        Map<String, Integer> hubStocks = new LinkedHashMap<>();
        for (HubEntity h : hubRepository.findAll()) {
            if (h.getStockCount() != 0) {
                hubStocks.put(h.getId(), h.getStockCount());
            }
        }

        List<DriverProfileEntity> driverProfiles = "CUSTOMER".equals(role)
                ? List.of()
                : driverProfileRepository.findAll();
        List<Map<String, Object>> driverUsers = new ArrayList<>();
        if (!driverProfiles.isEmpty()) {
            List<UserEntity> users = userRepository.findAllByRole("DRIVER");
            for (UserEntity u : users) {
                Map<String, Object> uMap = new LinkedHashMap<>();
                uMap.put("id", u.getId());
                uMap.put("email", u.getEmail());
                uMap.put("phone", u.getPhone());
                uMap.put("fullName", u.getFullName());
                uMap.put("role", u.getRole());
                uMap.put("accountStatus", u.getAccountStatus());
                driverUsers.add(uMap);
            }
        }

        Map<String, Map<String, Object>> orderSummaries = new LinkedHashMap<>();
        if (!legs.isEmpty()) {
            List<String> orderIds = legs.stream().map(ShipmentLegEntity::getOrderId).distinct().toList();
            for (OrderEntity ord : orderRepository.findAllById(orderIds)) {
                Map<String, Object> summary = new LinkedHashMap<>();
                summary.put("id", ord.getId());
                summary.put("waybillCode", ord.getWaybillCode());
                summary.put("originProvinceId", ord.getOriginProvinceId());
                summary.put("destProvinceId", ord.getDestProvinceId());
                summary.put("senderName", ord.getSenderName());
                summary.put("senderAddress", ord.getSenderAddress());
                summary.put("receiverName", ord.getReceiverName());
                summary.put("receiverAddress", ord.getReceiverAddress());
                summary.put("chargeableWeightKg", ord.getChargeableWeightKg());
                summary.put("codAmount", ord.getCodAmount());
                summary.put("cargoType", ord.getCargoType());
                summary.put("serviceSpeed", ord.getServiceSpeed());
                summary.put("status", ord.getStatus());
                summary.put("b2b2cStage", ord.getB2b2cStage());
                summary.put("stampCode", ord.getStampCode());
                summary.put("originHubId", ord.getOriginHubId());
                summary.put("destHubId", ord.getDestHubId());
                summary.put("failedAttempts", ord.getFailedAttempts());
                orderSummaries.put(ord.getId(), summary);
            }
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("legs", legs);
        out.put("orderSummaries", orderSummaries);
        out.put("hubStocks", hubStocks);
        out.put("driverProfiles", driverProfiles);
        out.put("driverUsers", driverUsers);
        return out;
    }

    private String resolveAssignedDriverId(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String candidate = raw.trim();
        if (driverProfileRepository.existsById(candidate)) {
            return candidate;
        }
        if (candidate.matches("^drv-\\d$")) {
            String padded = "drv-0" + candidate.substring(4);
            if (driverProfileRepository.existsById(padded)) {
                return padded;
            }
        }
        String withoutPrefix = candidate.startsWith("drv-") ? candidate.substring(4) : candidate;
        return driverProfileRepository.findByUserId(candidate)
                .or(() -> driverProfileRepository.findByUserId(withoutPrefix))
                .map(DriverProfileEntity::getId)
                .orElse(null);
    }

    private OrderEntity loadOrderForUpdate(String orderIdOrCode) {
        Optional<OrderEntity> locked = orderRepository.findByIdForUpdate(orderIdOrCode);
        if (locked.isPresent()) {
            return locked.get();
        }
        String resolvedId = orderRepository.findIdByWaybillCodeIgnoreCase(orderIdOrCode)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy vận đơn: " + orderIdOrCode));
        return orderRepository.findByIdForUpdate(resolvedId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy vận đơn: " + orderIdOrCode));
    }

    private ShipmentLegEntity findLegByTypeForUpdate(String orderId, String legType, int seq) {
        String legId = legRepository.findAllByOrderIdOrderByLegSequenceAsc(orderId).stream()
                .filter(l -> legType.equals(l.getLegType()) || l.getLegSequence() == seq)
                .map(ShipmentLegEntity::getId)
                .findFirst()
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy chặng " + legType + " của vận đơn."));
        return legRepository.findByIdForUpdate(legId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy chặng " + legType + " của vận đơn."));
    }

    private HubEntity resolveOrAssignOriginHubForUpdate(OrderEntity ord) {
        String hubId = ord.getOriginHubId();
        if (hubId == null || hubId.isBlank()) {
            ProvinceEntity p = referenceCatalogService.findProvinceInRam(ord.getOriginProvinceId()).orElse(null);
            HubEntity best = findBestActiveHub(
                    ord.getOriginProvinceId(),
                    p != null ? p.getCenterLat() : 21.0285,
                    p != null ? p.getCenterLng() : 105.8542
            );
            hubId = best.getId();
            ord.setOriginHubId(hubId);
        }
        final String targetHubId = hubId;
        return hubRepository.findByIdForUpdate(targetHubId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy Kho gốc: " + targetHubId));
    }

    private HubEntity resolveDestHubForUpdate(OrderEntity ord) {
        String hubId = ord.getDestHubId();
        if (hubId == null || hubId.isBlank()) {
            HubEntity best = findBestActiveHub(ord.getDestProvinceId(), ord.getReceiverLat(), ord.getReceiverLng());
            hubId = best.getId();
            ord.setDestHubId(hubId);
        }
        final String targetHubId = hubId;
        return hubRepository.findByIdForUpdate(targetHubId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy Kho đích: " + targetHubId));
    }

    private HubEntity resolveOrAssignOriginHub(OrderEntity ord) {
        if (ord.getOriginHubId() != null && !ord.getOriginHubId().isBlank()) {
            return hubRepository.findById(ord.getOriginHubId())
                    .orElseGet(() -> findBestActiveHub(ord.getOriginProvinceId(), 21.0285, 105.8542));
        }
        ProvinceEntity p = referenceCatalogService.findProvinceInRam(ord.getOriginProvinceId()).orElse(null);
        HubEntity best = findBestActiveHub(
                ord.getOriginProvinceId(),
                p != null ? p.getCenterLat() : 21.0285,
                p != null ? p.getCenterLng() : 105.8542
        );
        ord.setOriginHubId(best.getId());
        return best;
    }

    private HubEntity resolveDestHub(OrderEntity ord) {
        if (ord.getDestHubId() != null && !ord.getDestHubId().isBlank()) {
            return hubRepository.findById(ord.getDestHubId())
                    .orElseGet(() -> findBestActiveHub(ord.getDestProvinceId(), ord.getReceiverLat(), ord.getReceiverLng()));
        }
        HubEntity best = findBestActiveHub(ord.getDestProvinceId(), ord.getReceiverLat(), ord.getReceiverLng());
        ord.setDestHubId(best.getId());
        return best;
    }

    private HubEntity findBestActiveHub(String provinceId, double lat, double lng) {
        List<HubEntity> list = sortHubsByDistance(provinceId, lat, lng);
        if (list.isEmpty()) {
            throw new ApiExceptions.BadRequestException("Không tìm thấy bưu cục hoạt động cho khu vực này.");
        }
        return list.get(0);
    }

    private List<HubEntity> sortHubsByDistance(String provinceId, double lat, double lng) {
        List<HubEntity> candidates = hubRepository.findAllByProvinceIdAndActiveTrue(provinceId);
        if (candidates.isEmpty()) {
            candidates = hubRepository.findAllByActiveTrue();
        }
        return candidates.stream()
                .sorted(Comparator.comparingDouble(h -> haversineKm(lat, lng, h.getLat(), h.getLng())))
                .toList();
    }

    private void appendHistory(
            String orderId,
            String status,
            String title,
            String description,
            String actorName,
            String location,
            String now) {
        OrderStatusHistoryEntity hist = new OrderStatusHistoryEntity();
        hist.setId("hist-b2b2c-" + UUID.randomUUID().toString().substring(0, 8));
        hist.setOrderId(orderId);
        hist.setStatus(status);
        hist.setTitle(title);
        hist.setDescription(description);
        hist.setActorName(actorName);
        hist.setLocation(location);
        hist.setCreatedAt(now);
        historyRepository.save(hist);
    }

    private void appendAudit(UserPrincipal actor, String action, String entity, String detail, String category) {
        AuditLogEntity log = new AuditLogEntity();
        log.setId("aud-b2b2c-" + UUID.randomUUID().toString().substring(0, 8));
        log.setActorName(actor.getFullName());
        log.setActorRole(actor.getRole());
        log.setAction(action);
        log.setEntity(entity);
        log.setDetail(detail);
        log.setCategory(category);
        log.setCreatedAt(nowIso());
        auditLogRepository.save(log);
    }

    private void evictOrderCaches(OrderEntity ord) {
        dynamicRedisCacheService.evictCustomerOrders(ord.getCustomerId());
        dynamicRedisCacheService.evictTracking(ord.getWaybillCode());
        dynamicRedisCacheService.evictAdminCustomers();
        dynamicRedisCacheService.evictOpsSummary();
    }

    private static String nowIso() {
        return ZonedDateTime.now(OrderLifecycleService.VN_ZONE).format(OrderLifecycleService.ISO_FMT);
    }

    private static double haversineKm(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 6371.0 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
