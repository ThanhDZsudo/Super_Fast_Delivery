package com.superfast.delivery.service;

import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.OrderStatusHistoryEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.ShipmentLegEntity;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Computes concrete SLA schedules (Short vs Long routes) and reconciles
 * active orders automatically against real elapsed time so shipments advance
 * smoothly through hubs and transition to DELIVERED once ETA arrives.
 */
@Service
public class OrderLifecycleService {

    public static final ZoneId VN_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    public static final DateTimeFormatter ISO_FMT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;
    public static final DateTimeFormatter CLOCK_DAY_FMT = DateTimeFormatter.ofPattern("HH:mm • dd/MM/yyyy");

    private static final Set<String> TERMINAL_OR_EXCEPTION = Set.of(
            "DELIVERED", "DELIVERY_FAILED", "RETURNING", "RETURNED", "CANCELLED"
    );

    private static final Map<String, Integer> STATUS_RANK = Map.ofEntries(
            Map.entry("CREATED", 0),
            Map.entry("PICKUP_REQUESTED", 1),
            Map.entry("PICKED_UP", 2),
            Map.entry("IN_ORIGIN_HUB", 3),
            Map.entry("LINEHAUL_IN_TRANSIT", 4),
            Map.entry("IN_TRANSIT_HUB", 5),
            Map.entry("IN_DEST_HUB", 6),
            Map.entry("OUT_FOR_DELIVERY", 7),
            Map.entry("DELIVERED", 8)
    );

    public record SlaSpec(
            String routeTier,
            String routeTierLabel,
            int totalSlaHours,
            ZonedDateTime createdAt,
            ZonedDateTime estimatedDeliveryAt,
            String etaDisplayLabel
    ) {}

    private record MilestoneSpec(
            double fraction,
            String status,
            String title,
            String description,
            String actorName,
            String locationKind
    ) {}

    private final OrderRepository orderRepository;
    private final ShipmentLegRepository legRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final ReferenceCatalogService referenceCatalogService;
    private final DynamicRedisCacheService dynamicRedisCacheService;

    public OrderLifecycleService(
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository,
            ReferenceCatalogService referenceCatalogService,
            DynamicRedisCacheService dynamicRedisCacheService) {
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
        this.referenceCatalogService = referenceCatalogService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
    }

    public SlaSpec computeSlaSpec(String zoneType, String serviceSpeed, double distanceKm, String createdAtIso) {
        ZonedDateTime created = parseVnTime(createdAtIso, ZonedDateTime.now(VN_ZONE));
        String zone = zoneType != null ? zoneType.trim().toUpperCase() : "INTER_REGION";
        String speed = serviceSpeed != null ? serviceSpeed.trim().toUpperCase() : "STANDARD";
        double safeDist = Math.max(10.0, distanceKm);

        boolean isShort = "INTRA_PROVINCE".equals(zone)
                || ("INTRA_REGION".equals(zone) && safeDist < 250.0);
        String routeTier = isShort ? "SHORT" : "LONG";
        String routeTierLabel = isShort ? "Đơn ngắn" : "Đơn dài";

        int hours;
        if ("INTRA_PROVINCE".equals(zone)) {
            hours = switch (speed) {
                case "EXPRESS" -> 3;
                case "FAST" -> 6;
                case "STANDARD" -> 16;
                default -> 28;
            };
        } else if (isShort) {
            hours = switch (speed) {
                case "EXPRESS" -> 10;
                case "FAST" -> 18;
                case "STANDARD" -> 32;
                default -> 48;
            };
        } else {
            hours = switch (speed) {
                case "EXPRESS" -> Math.max(18, (int) Math.round(10.0 + safeDist / 75.0));
                case "FAST" -> Math.max(24, (int) Math.round(14.0 + safeDist / 50.0));
                case "STANDARD" -> Math.max(40, (int) Math.round(20.0 + safeDist / 30.0));
                default -> Math.max(60, (int) Math.round(28.0 + safeDist / 22.0));
            };
            if ("REMOTE".equals(zone)) {
                hours = Math.min(144, (int) Math.round(hours * 1.35));
            }
        }

        ZonedDateTime estimatedDelivery = created.plusHours(hours);
        String etaDisplayLabel = "Dự kiến: " + estimatedDelivery.format(CLOCK_DAY_FMT);
        return new SlaSpec(routeTier, routeTierLabel, hours, created, estimatedDelivery, etaDisplayLabel);
    }

    public SlaSpec computeSlaSpecForOrder(OrderEntity order) {
        return computeSlaSpec(
                order.getZoneType(),
                order.getServiceSpeed(),
                order.getStandardDistanceKm(),
                order.getCreatedAt()
        );
    }

    public int computeSlaProgressPct(OrderEntity order, SlaSpec spec, ZonedDateTime nowVn) {
        if ("DELIVERED".equals(order.getStatus())) return 100;
        if (TERMINAL_OR_EXCEPTION.contains(order.getStatus())) {
            return switch (order.getStatus()) {
                case "DELIVERY_FAILED", "RETURNING" -> 82;
                case "RETURNED" -> 100;
                default -> 0;
            };
        }
        long totalMs = Math.max(60_000L, spec.totalSlaHours() * 3_600_000L);
        long elapsedMs = Math.max(0L, Duration.between(spec.createdAt(), nowVn).toMillis());
        int timePct = (int) Math.round((elapsedMs * 100.0) / totalMs);
        int floorPct = switch (order.getStatus()) {
            case "PICKED_UP" -> 10;
            case "IN_ORIGIN_HUB" -> 22;
            case "LINEHAUL_IN_TRANSIT", "IN_TRANSIT_HUB" -> 42;
            case "IN_DEST_HUB" -> 68;
            case "OUT_FOR_DELIVERY" -> 84;
            default -> 4;
        };
        return Math.max(floorPct, Math.min(99, timePct));
    }

    @Scheduled(fixedDelay = 30000, initialDelay = 30000)
    @Transactional
    public void reconcileScheduled() {
        reconcileAllActiveOrders();
    }

    @Transactional
    public int reconcileAllActiveOrders() {
        ZonedDateTime nowVn = ZonedDateTime.now(VN_ZONE);
        List<OrderEntity> all = orderRepository.findAll();
        int updatedCount = 0;
        for (OrderEntity ord : all) {
            if (reconcileOrderInternal(ord, nowVn)) {
                updatedCount++;
            }
        }
        return updatedCount;
    }

    @Transactional
    public int reconcileForCustomer(String customerId) {
        ZonedDateTime nowVn = ZonedDateTime.now(VN_ZONE);
        List<OrderEntity> list = orderRepository.findAllByCustomerIdOrderByCreatedAtDesc(customerId);
        int updatedCount = 0;
        for (OrderEntity ord : list) {
            if (reconcileOrderInternal(ord, nowVn)) {
                updatedCount++;
            }
        }
        return updatedCount;
    }

    @Transactional
    public boolean reconcileByWaybillCode(String waybillCode) {
        if (waybillCode == null || waybillCode.isBlank()) return false;
        return orderRepository.findByWaybillCodeIgnoreCase(waybillCode.trim())
                .map(ord -> reconcileOrderInternal(ord, ZonedDateTime.now(VN_ZONE)))
                .orElse(false);
    }

    @Transactional
    public boolean reconcileOrder(OrderEntity order, ZonedDateTime nowVn) {
        return reconcileOrderInternal(order, nowVn);
    }

    private boolean reconcileOrderInternal(OrderEntity order, ZonedDateTime nowVn) {
        SlaSpec spec = computeSlaSpecForOrder(order);
        boolean dirtyMeta = false;
        String computedEtaIso = spec.estimatedDeliveryAt().format(ISO_FMT);
        if (order.getEstimatedDeliveryAt() == null || order.getEstimatedDeliveryAt().isBlank()) {
            order.setEstimatedDeliveryAt(computedEtaIso);
            dirtyMeta = true;
        }

        if (TERMINAL_OR_EXCEPTION.contains(order.getStatus())) {
            if ("DELIVERED".equals(order.getStatus())
                    && (order.getEtaLabel() == null || "Đã giao".equals(order.getEtaLabel()))) {
                ZonedDateTime deliveredAt = parseVnTime(order.getUpdatedAt(), spec.estimatedDeliveryAt());
                order.setEtaLabel("Đã đến • " + deliveredAt.format(CLOCK_DAY_FMT));
                dirtyMeta = true;
            }
            if (dirtyMeta) {
                orderRepository.save(order);
                dynamicRedisCacheService.evictTracking(order.getWaybillCode());
            }
            return dirtyMeta;
        }

        long totalMs = Math.max(60_000L, spec.totalSlaHours() * 3_600_000L);
        long elapsedMs = Duration.between(spec.createdAt(), nowVn).toMillis();
        if (elapsedMs < 0) elapsedMs = 0;
        double ratio = (double) elapsedMs / totalMs;

        boolean intraProv = "INTRA_PROVINCE".equalsIgnoreCase(order.getZoneType());
        String originName = resolveProvinceName(order.getOriginProvinceId());
        String destName = resolveProvinceName(order.getDestProvinceId());
        List<MilestoneSpec> schedule = buildMilestones(intraProv, originName, destName);

        int currentRank = STATUS_RANK.getOrDefault(order.getStatus(), 0);
        int targetIdx = 0;
        for (int i = 0; i < schedule.size(); i++) {
            if (ratio >= schedule.get(i).fraction()) {
                targetIdx = i;
            }
        }

        MilestoneSpec target = schedule.get(targetIdx);
        int targetRank = STATUS_RANK.getOrDefault(target.status(), 0);

        if (targetRank <= currentRank) {
            // Update ETA label if it is still vague string like "2–3 ngày" without changing status
            if (order.getEtaLabel() == null || order.getEtaLabel().contains("–") && !order.getEtaLabel().contains("Dự kiến:")) {
                order.setEtaLabel(spec.etaDisplayLabel());
                dirtyMeta = true;
            }
            if (dirtyMeta) {
                orderRepository.save(order);
                dynamicRedisCacheService.evictTracking(order.getWaybillCode());
            }
            return dirtyMeta;
        }

        List<OrderStatusHistoryEntity> existing = historyRepository.findAllByOrderIdOrderByCreatedAtDesc(order.getId());
        Set<String> seenStatuses = new HashSet<>();
        for (OrderStatusHistoryEntity h : existing) {
            seenStatuses.add(h.getStatus());
        }

        ZonedDateTime latestTs = parseVnTime(order.getUpdatedAt(), spec.createdAt());
        for (int i = 0; i <= targetIdx; i++) {
            MilestoneSpec m = schedule.get(i);
            int mRank = STATUS_RANK.getOrDefault(m.status(), 0);
            if (mRank == 0 || seenStatuses.contains(m.status())) {
                continue;
            }
            long offsetMs = Math.round(totalMs * m.fraction());
            ZonedDateTime ts = spec.createdAt().plusNanos(offsetMs * 1_000_000L);
            if (ts.isAfter(nowVn)) ts = nowVn;
            latestTs = ts;

            OrderStatusHistoryEntity h = new OrderStatusHistoryEntity();
            h.setId("hist-sla-" + order.getId() + "-" + m.status().toLowerCase());
            h.setOrderId(order.getId());
            h.setStatus(m.status());
            h.setTitle(m.title());
            h.setDescription(m.description());
            h.setActorName(m.actorName());
            h.setLocation("DEST".equals(m.locationKind()) ? destName : originName);
            h.setCreatedAt(ts.format(ISO_FMT));
            historyRepository.save(h);
            seenStatuses.add(m.status());
        }

        boolean deliveredNow = "DELIVERED".equals(target.status());
        ZonedDateTime finalUpdatedAt = deliveredNow && spec.estimatedDeliveryAt().isBefore(nowVn)
                ? spec.estimatedDeliveryAt()
                : latestTs;

        order.setStatus(target.status());
        order.setUpdatedAt(finalUpdatedAt.format(ISO_FMT));
        order.setEstimatedDeliveryAt(computedEtaIso);
        order.setEtaLabel(
                deliveredNow
                        ? "Đã đến • " + finalUpdatedAt.format(CLOCK_DAY_FMT)
                        : spec.etaDisplayLabel()
        );
        orderRepository.save(order);

        syncLegsForStatus(order.getId(), target.status());

        dynamicRedisCacheService.evictTracking(order.getWaybillCode());
        dynamicRedisCacheService.evictCustomerOrders(order.getCustomerId());
        dynamicRedisCacheService.evictAdminCustomers();
        dynamicRedisCacheService.evictOpsSummary();
        return true;
    }

    private void syncLegsForStatus(String orderId, String orderStatus) {
        List<ShipmentLegEntity> legs = legRepository.findAllByOrderIdOrderByLegSequenceAsc(orderId);
        if (legs.isEmpty()) return;
        for (ShipmentLegEntity leg : legs) {
            String nextLegStatus = leg.getStatus();
            switch (orderStatus) {
                case "DELIVERED" -> nextLegStatus = "COMPLETED";
                case "OUT_FOR_DELIVERY" -> {
                    if ("LAST_MILE".equals(leg.getLegType())) nextLegStatus = "IN_PROGRESS";
                    else nextLegStatus = "COMPLETED";
                }
                case "IN_DEST_HUB" -> {
                    if ("FIRST_MILE".equals(leg.getLegType()) || "INTER_PROVINCE".equals(leg.getLegType())) {
                        nextLegStatus = "COMPLETED";
                    }
                }
                case "LINEHAUL_IN_TRANSIT" -> {
                    if ("FIRST_MILE".equals(leg.getLegType())) nextLegStatus = "COMPLETED";
                    else if ("INTER_PROVINCE".equals(leg.getLegType())) nextLegStatus = "IN_PROGRESS";
                }
                case "IN_ORIGIN_HUB" -> {
                    if ("FIRST_MILE".equals(leg.getLegType())) nextLegStatus = "COMPLETED";
                }
                default -> { /* keep */ }
            }
            if (!nextLegStatus.equals(leg.getStatus())) {
                leg.setStatus(nextLegStatus);
                legRepository.save(leg);
            }
        }
    }

    private List<MilestoneSpec> buildMilestones(boolean intraProvince, String originName, String destName) {
        List<MilestoneSpec> list = new ArrayList<>();
        list.add(new MilestoneSpec(0.0, "CREATED",
                "Đơn hàng được khởi tạo (CREATED)",
                "Tiếp nhận yêu cầu tạo vận đơn tuyến " + originName + " → " + destName + ".",
                "Hệ thống Super Fast Delivery", "ORIGIN"));

        if (intraProvince) {
            list.add(new MilestoneSpec(0.10, "PICKED_UP",
                    "Đã lấy hàng thành công (PICKED_UP)",
                    "Bưu tá đã nhận kiện hàng từ người gửi tại " + originName + ".",
                    "Đội lấy hàng nội tỉnh", "ORIGIN"));
            list.add(new MilestoneSpec(0.28, "IN_ORIGIN_HUB",
                    "Đã phân loại tại Kho địa phương (IN_ORIGIN_HUB)",
                    "Kiện hàng đã quét mã phân luồng giao nội tỉnh " + destName + ".",
                    "Kho khai thác " + originName, "ORIGIN"));
            list.add(new MilestoneSpec(0.52, "OUT_FOR_DELIVERY",
                    "Đang giao hàng chặng cuối (OUT_FOR_DELIVERY)",
                    "Bưu tá đang trên tuyến phát hàng tận tay người nhận tại " + destName + ".",
                    "Tài xế giao hàng chặng cuối", "DEST"));
            list.add(new MilestoneSpec(1.00, "DELIVERED",
                    "Giao thành công — Hàng đã đến nơi (DELIVERED)",
                    "Đơn hàng đã đến tay người nhận đúng lịch trình cam kết tại " + destName + ".",
                    "Tài xế giao hàng", "DEST"));
        } else {
            list.add(new MilestoneSpec(0.05, "PICKED_UP",
                    "Đã lấy hàng tại điểm gửi (PICKED_UP)",
                    "Nhân viên đã lấy hàng thành công tại " + originName + ".",
                    "Bưu tá lấy hàng", "ORIGIN"));
            list.add(new MilestoneSpec(0.14, "IN_ORIGIN_HUB",
                    "Đã nhập Kho đi & đóng chuyến (IN_ORIGIN_HUB)",
                    "Kiện hàng đã kiểm tra, cân đo và lên bảng kê tuyến " + originName + " → " + destName + ".",
                    "Kho tổng " + originName, "ORIGIN"));
            list.add(new MilestoneSpec(0.26, "LINEHAUL_IN_TRANSIT",
                    "Xe tải liên tỉnh đang vận chuyển (LINEHAUL_IN_TRANSIT)",
                    "Xe tải đường dài đang vận chuyển kiện hàng từ " + originName + " đi " + destName + ".",
                    "Đội xe liên tỉnh SFD", "ORIGIN"));
            list.add(new MilestoneSpec(0.64, "IN_DEST_HUB",
                    "Hàng đã đến Kho tỉnh nhận (IN_DEST_HUB)",
                    "Kiện hàng đã cập bến Kho tổng " + destName + " và đang chuẩn bị phân bưu tá giao.",
                    "Kho tổng " + destName, "DEST"));
            list.add(new MilestoneSpec(0.80, "OUT_FOR_DELIVERY",
                    "Đang giao hàng chặng cuối (OUT_FOR_DELIVERY)",
                    "Tài xế đang giao hàng trực tiếp tới địa chỉ người nhận tại " + destName + ".",
                    "Bưu tá giao hàng " + destName, "DEST"));
            list.add(new MilestoneSpec(1.00, "DELIVERED",
                    "Giao thành công — Hàng đã đến nơi (DELIVERED)",
                    "Đơn hàng đã hoàn tất toàn trình và giao thành công tại " + destName + ".",
                    "Bưu tá giao hàng " + destName, "DEST"));
        }
        return list;
    }

    private String resolveProvinceName(String provinceId) {
        if (provinceId == null) return "Toàn quốc";
        return referenceCatalogService.findProvinceInRam(provinceId)
                .map(ProvinceEntity::getName)
                .orElse(provinceId);
    }

    public static ZonedDateTime parseVnTime(String rawIso, ZonedDateTime fallback) {
        if (rawIso == null || rawIso.isBlank()) return fallback;
        try {
            return ZonedDateTime.parse(rawIso, DateTimeFormatter.ISO_DATE_TIME).withZoneSameInstant(VN_ZONE);
        } catch (Exception ignored) {
            try {
                return Instant.parse(rawIso).atZone(VN_ZONE);
            } catch (Exception ignored2) {
                return fallback;
            }
        }
    }
}
