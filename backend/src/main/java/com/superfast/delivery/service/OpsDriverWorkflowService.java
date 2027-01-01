package com.superfast.delivery.service;

import com.superfast.delivery.dto.OpsDriverDtos;
import com.superfast.delivery.entity.DriverProfileEntity;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.ManifestEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.OrderStatusHistoryEntity;
import com.superfast.delivery.entity.ShipmentLegEntity;
import com.superfast.delivery.entity.UserEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.ManifestRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZonedDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class OpsDriverWorkflowService {

    private static final Set<String> TERMINAL_ORDER_STATUSES = Set.of("DELIVERED", "RETURNED", "CANCELLED");
    private static final Set<String> DELIVERY_FAIL_ELIGIBLE_STATUSES = Set.of("OUT_FOR_DELIVERY", "IN_DEST_HUB", "DELIVERY_FAILED");

    private final DriverProfileRepository driverProfileRepository;
    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final ShipmentLegRepository legRepository;
    private final HubRepository hubRepository;
    private final ManifestRepository manifestRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final AuditService auditService;
    private final DynamicRedisCacheService dynamicRedisCacheService;

    public OpsDriverWorkflowService(
            DriverProfileRepository driverProfileRepository,
            UserRepository userRepository,
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            HubRepository hubRepository,
            ManifestRepository manifestRepository,
            OrderStatusHistoryRepository historyRepository,
            AuditService auditService,
            DynamicRedisCacheService dynamicRedisCacheService) {
        this.driverProfileRepository = driverProfileRepository;
        this.userRepository = userRepository;
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.hubRepository = hubRepository;
        this.manifestRepository = manifestRepository;
        this.historyRepository = historyRepository;
        this.auditService = auditService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
    }

    @Transactional
    public DriverProfileEntity setAvailability(UserPrincipal driver, boolean available) {
        DriverProfileEntity dp = driverProfileRepository.findByUserId(driver.getId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy hồ sơ tài xế."));
        dp.setAvailable(available);
        return driverProfileRepository.save(dp);
    }

    @Transactional
    public ShipmentLegEntity selectLegRoute(
            UserPrincipal actor,
            String legId,
            OpsDriverDtos.SelectRouteRequest req) {
        ShipmentLegEntity leg = legRepository.findByIdForUpdate(legId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy chặng vận chuyển."));
        if (!"ADMIN".equals(actor.getRole())) {
            String profileId = driverProfileRepository.findByUserId(actor.getId())
                    .map(DriverProfileEntity::getId)
                    .orElse(actor.getId());
            String assigned = leg.getDriverId();
            if (assigned == null || assigned.isBlank()
                    || (!profileId.equals(assigned)
                    && !actor.getId().equals(assigned)
                    && !("drv-" + actor.getId()).equals(assigned))) {
                throw new ApiExceptions.ForbiddenException("Bạn không phụ trách chặng vận chuyển này.");
            }
        }
        leg.setSelectedRouteName(req.selectedRouteName().trim());
        leg.setSelectedDistanceKm(req.selectedDistanceKm());
        leg.setSelectedEtaMinutes(req.selectedEtaMinutes());
        ShipmentLegEntity saved = legRepository.save(leg);

        orderRepository.findById(leg.getOrderId()).ifPresent(ord -> {
            String now = nowIso();
            appendHistory(
                    ord.getId(),
                    ord.getStatus(),
                    "Tài xế chọn tuyến đường thực tế",
                    "Tài xế " + actor.getFullName() + " chọn tuyến " + saved.getSelectedRouteName()
                            + " (" + saved.getSelectedDistanceKm() + " km).",
                    actor.getFullName(),
                    saved.getFromLabel(),
                    now
            );
            evictOrderCaches(ord);
        });
        return saved;
    }

    @Transactional
    public OrderEntity markDeliveryFailed(
            UserPrincipal driver,
            String orderIdOrCode,
            OpsDriverDtos.DriverFailRequest req) {
        OrderEntity ord = loadOrderForUpdate(orderIdOrCode);
        if (TERMINAL_ORDER_STATUSES.contains(ord.getStatus())) {
            throw new ApiExceptions.BadRequestException("Không thể báo giao thất bại cho đơn đã kết thúc (" + ord.getStatus() + ").");
        }
        if (!DELIVERY_FAIL_ELIGIBLE_STATUSES.contains(ord.getStatus())) {
            throw new ApiExceptions.BadRequestException("Chỉ báo giao thất bại cho đơn đang giao hoặc tại kho đích (" + ord.getStatus() + ").");
        }
        if (!"ADMIN".equals(driver.getRole())) {
            String profileId = driverProfileRepository.findByUserId(driver.getId())
                    .map(DriverProfileEntity::getId)
                    .orElse(driver.getId());
            List<ShipmentLegEntity> orderLegs = legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId());
            boolean ownsAnyLeg = orderLegs.stream().anyMatch(l -> {
                String assigned = l.getDriverId();
                return assigned != null && !assigned.isBlank()
                        && (profileId.equals(assigned) || driver.getId().equals(assigned) || ("drv-" + driver.getId()).equals(assigned));
            });
            if (!ownsAnyLeg) {
                throw new ApiExceptions.ForbiddenException("Bạn không phụ trách giao vận đơn này.");
            }
        }
        if (ord.getFailedAttempts() >= 3) {
            throw new ApiExceptions.BadRequestException("Đơn đã chạm giới hạn 3/3 lần giao thất bại, không thể ghi nhận thêm.");
        }
        String now = nowIso();
        int nextAttempts = ord.getFailedAttempts() + 1;
        ord.setFailedAttempts(nextAttempts);
        ord.setStatus("DELIVERY_FAILED");
        ord.setUpdatedAt(now);
        orderRepository.save(ord);

        appendHistory(
                ord.getId(),
                "DELIVERY_FAILED",
                "Giao hàng thất bại lần " + nextAttempts + "/3",
                "Lý do: " + req.reason().trim(),
                driver.getFullName(),
                ord.getReceiverAddress(),
                now
        );
        evictOrderCaches(ord);
        return ord;
    }

    @Transactional
    public Map<String, Object> scanOrderInOut(UserPrincipal staff, OpsDriverDtos.OpsScanRequest req) {
        String code = req.waybillCode().trim().toUpperCase();
        String mode = req.mode().trim().toUpperCase();
        String orderId = orderRepository.findIdByWaybillCodeIgnoreCase(code)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy vận đơn: " + code));
        OrderEntity ord = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy vận đơn: " + code));
        if (TERMINAL_ORDER_STATUSES.contains(ord.getStatus())) {
            throw new ApiExceptions.BadRequestException("Không thể quét đơn ở trạng thái " + ord.getStatus() + ".");
        }

        String now = nowIso();
        String nextStatus;
        if ("INBOUND".equals(mode)) {
            nextStatus = ("LINEHAUL_IN_TRANSIT".equals(ord.getStatus()) || "IN_TRANSIT_HUB".equals(ord.getStatus()))
                    ? "IN_DEST_HUB"
                    : "IN_ORIGIN_HUB";
        } else {
            nextStatus = "IN_DEST_HUB".equals(ord.getStatus())
                    ? "OUT_FOR_DELIVERY"
                    : "LINEHAUL_IN_TRANSIT";
        }

        boolean statusChanged = !nextStatus.equals(ord.getStatus());
        HubEntity affectedHub = adjustStaffHubStock(staff, statusChanged ? ("INBOUND".equals(mode) ? 1 : -1) : 0);

        if (statusChanged) {
            ord.setStatus(nextStatus);
            ord.setUpdatedAt(now);
            orderRepository.save(ord);
            appendHistory(
                    ord.getId(),
                    nextStatus,
                    "INBOUND".equals(mode) ? "Quét Nhập kho (" + nextStatus + ")" : "Quét Xuất kho (" + nextStatus + ")",
                    "Nhân viên " + staff.getFullName() + " thực hiện quét " + mode + " mã " + ord.getWaybillCode() + ".",
                    staff.getFullName(),
                    affectedHub != null ? affectedHub.getName() : "Bưu cục",
                    now
            );
            evictOrderCaches(ord);
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("order", ord);
        out.put("mode", mode);
        if (affectedHub != null) {
            out.put("hubId", affectedHub.getId());
            out.put("hubStockCount", affectedHub.getStockCount());
        }
        return out;
    }

    public List<ManifestEntity> listManifests() {
        return manifestRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional
    public Map<String, Object> createManifest(UserPrincipal staff, OpsDriverDtos.CreateManifestRequest req) {
        if (req.originHubId().equals(req.destHubId())) {
            throw new ApiExceptions.BadRequestException("Kho xuất phát và Kho đích của Bảng kê không được trùng nhau.");
        }
        if (new java.util.HashSet<>(req.orderIds()).size() != req.orderIds().size()) {
            throw new ApiExceptions.BadRequestException("Danh sách vận đơn trong Bảng kê có mã bị trùng.");
        }
        HubEntity originHub = hubRepository.findById(req.originHubId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy Kho xuất phát."));
        HubEntity destHub = hubRepository.findById(req.destHubId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy Kho đích."));
        DriverProfileEntity driverProfile = driverProfileRepository.findById(req.driverId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy Tài xế phụ trách."));
        if ("MOTORBIKE".equals(driverProfile.getVehicleType())) {
            throw new ApiExceptions.BadRequestException("Bảng kê xe tải liên tỉnh không dùng xe máy.");
        }
        UserEntity driverUser = userRepository.findById(driverProfile.getUserId()).orElse(null);

        double totalWeightKg = 0.0;
        double totalVolumeCbm = 0.0;
        List<OrderEntity> orders = new java.util.ArrayList<>();
        for (String oid : req.orderIds()) {
            OrderEntity ord = orderRepository.findByIdForUpdate(oid)
                    .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy đơn hàng: " + oid));
            if (TERMINAL_ORDER_STATUSES.contains(ord.getStatus())) {
                throw new ApiExceptions.BadRequestException("Không thể đóng bảng kê cho đơn " + ord.getWaybillCode() + " (" + ord.getStatus() + ").");
            }
            totalWeightKg += ord.getChargeableWeightKg();
            totalVolumeCbm += (ord.getLengthCm() * ord.getWidthCm() * ord.getHeightCm()) / 1_000_000.0;
            orders.add(ord);
        }
        if (totalWeightKg > driverProfile.getMaxWeightKg() || totalVolumeCbm > driverProfile.getMaxVolumeCbm()) {
            throw new ApiExceptions.BadRequestException("Tổng trọng lượng hoặc thể tích vượt quá tải trọng xe đã chọn.");
        }

        String now = nowIso();
        ManifestEntity m = new ManifestEntity();
        m.setId("man-" + UUID.randomUUID().toString().substring(0, 8));
        m.setManifestCode("MAN-" + ZonedDateTime.now(OrderLifecycleService.VN_ZONE).format(java.time.format.DateTimeFormatter.ofPattern("yyMM"))
                + "-" + UUID.randomUUID().toString().substring(0, 5).toUpperCase());
        m.setOriginHubId(originHub.getId());
        m.setDestHubId(destHub.getId());
        m.setOriginProvinceId(originHub.getProvinceId());
        m.setDestProvinceId(destHub.getProvinceId());
        m.setDriverId(driverProfile.getId());
        m.setDriverName(driverUser != null ? driverUser.getFullName() : "Tài xế xe tải");
        m.setVehiclePlate(driverProfile.getPlateNumber());
        m.setVehicleType(driverProfile.getVehicleType());
        m.setMaxWeightKg(driverProfile.getMaxWeightKg());
        m.setMaxVolumeCbm(driverProfile.getMaxVolumeCbm());
        m.setStatus("PACKING");
        m.setCreatedAt(now);
        manifestRepository.save(m);

        for (OrderEntity ord : orders) {
            List<ShipmentLegEntity> legs = legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId());
            ShipmentLegEntity target = legs.stream()
                    .filter(l -> "INTER_PROVINCE".equals(l.getLegType()))
                    .findFirst()
                    .orElse(legs.isEmpty() ? null : legs.get(legs.size() - 1));
            if (target == null) {
                target = new ShipmentLegEntity();
                target.setId("leg-man-" + UUID.randomUUID().toString().substring(0, 8));
                target.setOrderId(ord.getId());
                target.setWaybillCode(ord.getWaybillCode());
                target.setLegSequence(1);
                target.setLegType("INTER_PROVINCE");
                target.setFromProvinceId(originHub.getProvinceId());
                target.setToProvinceId(destHub.getProvinceId());
                target.setFromLabel(originHub.getName());
                target.setToLabel(destHub.getName());
                target.setHubId(originHub.getId());
                target.setStatus("ASSIGNED");
            }
            target.setManifestId(m.getId());
            if (target.getDriverId() == null || target.getDriverId().isBlank()) {
                target.setDriverId(driverProfile.getId());
            }
            legRepository.save(target);
        }

        auditService.record(
                staff.getFullName(),
                staff.getRole(),
                "CREATE_MANIFEST",
                "manifest #" + m.getManifestCode(),
                "Tạo bảng kê gồm " + orders.size() + " kiện (" + originHub.getHubCode() + " → " + destHub.getHubCode() + ")",
                "STAFF"
        );

        return Map.of(
                "manifest", m,
                "orderCount", orders.size(),
                "totalWeightKg", totalWeightKg
        );
    }

    @Transactional
    public Map<String, Object> sealManifest(UserPrincipal staff, String manifestId) {
        ManifestEntity m = manifestRepository.findByIdForUpdate(manifestId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy Bảng kê."));
        if (!"PACKING".equals(m.getStatus())) {
            throw new ApiExceptions.BadRequestException("Bảng kê không ở trạng thái đang đóng gói (PACKING).");
        }
        String now = nowIso();
        m.setStatus("IN_TRANSIT");
        m.setSealedAt(now);
        manifestRepository.save(m);

        for (ShipmentLegEntity leg : legRepository.findAllByManifestId(m.getId())) {
            leg.setStatus("IN_PROGRESS");
            legRepository.save(leg);
            orderRepository.findByIdForUpdate(leg.getOrderId()).ifPresent(ord -> {
                if (!TERMINAL_ORDER_STATUSES.contains(ord.getStatus())) {
                    ord.setStatus("LINEHAUL_IN_TRANSIT");
                    ord.setUpdatedAt(now);
                    orderRepository.save(ord);
                    appendHistory(ord.getId(), "LINEHAUL_IN_TRANSIT",
                            "Xuất bến theo Bảng kê " + m.getManifestCode(),
                            "Xe " + m.getVehiclePlate() + " đã niêm phong và khởi hành.",
                            staff.getFullName(), "Kho xuất phát", now);
                    evictOrderCaches(ord);
                }
            });
        }
        return Map.of("manifest", m);
    }

    @Transactional
    public Map<String, Object> arriveManifest(UserPrincipal staff, String manifestId) {
        ManifestEntity m = manifestRepository.findByIdForUpdate(manifestId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy Bảng kê."));
        if (!"IN_TRANSIT".equals(m.getStatus())) {
            throw new ApiExceptions.BadRequestException("Chỉ bảng kê đang vận chuyển (IN_TRANSIT) mới được xác nhận cập bến.");
        }
        String now = nowIso();
        m.setStatus("ARRIVED");
        m.setArrivedAt(now);
        manifestRepository.save(m);

        for (ShipmentLegEntity leg : legRepository.findAllByManifestId(m.getId())) {
            leg.setStatus("COMPLETED");
            legRepository.save(leg);
            orderRepository.findByIdForUpdate(leg.getOrderId()).ifPresent(ord -> {
                if (!TERMINAL_ORDER_STATUSES.contains(ord.getStatus())) {
                    ord.setStatus("IN_DEST_HUB");
                    ord.setUpdatedAt(now);
                    orderRepository.save(ord);
                    appendHistory(ord.getId(), "IN_DEST_HUB",
                            "Cập bến Kho đích theo " + m.getManifestCode(),
                            "Kiện hàng đã tới Kho đích sẵn sàng phát giao.",
                            staff.getFullName(), "Kho đích", now);
                    evictOrderCaches(ord);
                }
            });
        }
        return Map.of("manifest", m);
    }

    @Transactional
    public OrderEntity rescheduleFailedOrder(UserPrincipal staff, String orderIdOrCode) {
        OrderEntity ord = loadOrderForUpdate(orderIdOrCode);
        if (!"DELIVERY_FAILED".equals(ord.getStatus())) {
            throw new ApiExceptions.BadRequestException("Chỉ hẹn giao lại cho đơn đang ở trạng thái DELIVERY_FAILED.");
        }
        if (ord.getFailedAttempts() >= 3) {
            throw new ApiExceptions.BadRequestException("Đơn đã thất bại đủ 3/3 lần — bắt buộc chuyển hoàn hàng (RETURNING).");
        }
        String now = nowIso();
        ord.setStatus("OUT_FOR_DELIVERY");
        ord.setUpdatedAt(now);
        orderRepository.save(ord);

        appendHistory(
                ord.getId(),
                "OUT_FOR_DELIVERY",
                "Kho hẹn giao lại lần " + (ord.getFailedAttempts() + 1) + "/3",
                "Điều phối Kho " + staff.getFullName() + " xuất lại chặng giao.",
                staff.getFullName(),
                ord.getReceiverAddress(),
                now
        );
        evictOrderCaches(ord);
        return ord;
    }

    @Transactional
    public OrderEntity triggerReturnOrder(UserPrincipal staff, String orderIdOrCode) {
        OrderEntity ord = loadOrderForUpdate(orderIdOrCode);
        if ("DELIVERED".equals(ord.getStatus()) || "CANCELLED".equals(ord.getStatus()) || "RETURNED".equals(ord.getStatus())) {
            throw new ApiExceptions.BadRequestException("Đơn ở trạng thái kết thúc (" + ord.getStatus() + "), không thể hoàn.");
        }
        String now = nowIso();
        ord.setStatus("RETURNING");
        ord.setUpdatedAt(now);
        orderRepository.save(ord);

        appendHistory(
                ord.getId(),
                "RETURNING",
                "Kích hoạt hoàn hàng về Người gửi (RETURNING)",
                "Kho xử lý chuyển hoàn do giao thất bại / yêu cầu hoàn trả.",
                staff.getFullName(),
                ord.getSenderAddress(),
                now
        );
        evictOrderCaches(ord);
        return ord;
    }

    private HubEntity adjustStaffHubStock(UserPrincipal staff, int delta) {
        if (staff.getAssignedHubId() == null || staff.getAssignedHubId().isBlank()) {
            return null;
        }
        return hubRepository.findByIdForUpdate(staff.getAssignedHubId()).map(hub -> {
            hub.setStockCount(Math.max(0, hub.getStockCount() + delta));
            return hubRepository.save(hub);
        }).orElse(null);
    }

    private OrderEntity loadOrderForUpdate(String orderIdOrCode) {
        return orderRepository.findByIdForUpdate(orderIdOrCode)
                .or(() -> orderRepository.findIdByWaybillCodeIgnoreCase(orderIdOrCode)
                        .flatMap(orderRepository::findByIdForUpdate))
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy vận đơn: " + orderIdOrCode));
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
        hist.setId("hist-mob-" + UUID.randomUUID().toString().substring(0, 8));
        hist.setOrderId(orderId);
        hist.setStatus(status);
        hist.setTitle(title);
        hist.setDescription(description);
        hist.setActorName(actorName);
        hist.setLocation(location);
        hist.setCreatedAt(now);
        historyRepository.save(hist);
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
}
