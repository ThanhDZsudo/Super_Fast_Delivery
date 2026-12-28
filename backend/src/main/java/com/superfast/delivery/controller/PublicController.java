package com.superfast.delivery.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.service.DynamicRedisCacheService;
import com.superfast.delivery.service.HomepageContentService;
import com.superfast.delivery.service.OrderLifecycleService;
import com.superfast.delivery.service.ReferenceCatalogService;
import com.superfast.delivery.service.RoadRoutingService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/public")
public class PublicController {

    private final ReferenceCatalogService referenceCatalogService;
    private final HomepageContentService homepageContentService;
    private final DynamicRedisCacheService dynamicRedisCacheService;
    private final OrderRepository orderRepository;
    private final ShipmentLegRepository legRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final OrderLifecycleService orderLifecycleService;
    private final RoadRoutingService roadRoutingService;

    public PublicController(
            ReferenceCatalogService referenceCatalogService,
            HomepageContentService homepageContentService,
            DynamicRedisCacheService dynamicRedisCacheService,
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository,
            OrderLifecycleService orderLifecycleService,
            RoadRoutingService roadRoutingService) {
        this.referenceCatalogService = referenceCatalogService;
        this.homepageContentService = homepageContentService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
        this.orderLifecycleService = orderLifecycleService;
        this.roadRoutingService = roadRoutingService;
    }

    @GetMapping("/bootstrap")
    public ResponseEntity<Map<String, Object>> bootstrap() {
        var banners = homepageContentService.getActiveBanners();
        var news = homepageContentService.getActiveNews();
        Map<String, Object> body = Map.of(
                "brand", "Super Fast Delivery",
                "provinces", referenceCatalogService.getAllProvinces(),
                "hubs", referenceCatalogService.getAllHubs(),
                "pricingRules", referenceCatalogService.getAllPricingRules(),
                "surchargeConfigs", referenceCatalogService.getAllSurcharges(),
                "banners", banners,
                "news", news
        );
        CacheControl cc = (banners.isEmpty() || news.isEmpty())
                ? CacheControl.noStore()
                : CacheControl.maxAge(5, TimeUnit.MINUTES).cachePublic();
        return ResponseEntity.ok()
                .cacheControl(cc)
                .body(body);
    }

    @GetMapping("/banners")
    public ResponseEntity<?> activeBanners() {
        var banners = homepageContentService.getActiveBanners();
        CacheControl cc = banners.isEmpty()
                ? CacheControl.noStore()
                : CacheControl.maxAge(2, TimeUnit.MINUTES).cachePublic();
        return ResponseEntity.ok()
                .cacheControl(cc)
                .body(banners);
    }

    @GetMapping("/news")
    public ResponseEntity<?> activeNews() {
        var news = homepageContentService.getActiveNews();
        CacheControl cc = news.isEmpty()
                ? CacheControl.noStore()
                : CacheControl.maxAge(2, TimeUnit.MINUTES).cachePublic();
        return ResponseEntity.ok()
                .cacheControl(cc)
                .body(news);
    }

    @GetMapping("/news/{slug}")
    public ResponseEntity<?> newsDetail(@PathVariable String slug) {
        return ResponseEntity.ok(homepageContentService.getPublishedNewsBySlug(slug));
    }

    @GetMapping("/tracking/{waybillCode}")
    public ResponseEntity<Map<String, Object>> trackWaybill(@PathVariable String waybillCode) {
        String cleanCode = waybillCode.trim().toUpperCase();
        orderLifecycleService.reconcileByWaybillCode(cleanCode);
        Map<String, Object> payload = dynamicRedisCacheService.getOrLoad(
                "tracking:" + cleanCode,
                Duration.ofSeconds(10),
                new TypeReference<>() {},
                () -> {
                    OrderEntity ord = orderRepository.findByWaybillCodeIgnoreCase(cleanCode)
                            .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy mã vận đơn: " + waybillCode));

                    ZonedDateTime nowVn = ZonedDateTime.now(OrderLifecycleService.VN_ZONE);
                    OrderLifecycleService.SlaSpec sla = orderLifecycleService.computeSlaSpecForOrder(ord);
                    int slaProgressPct = orderLifecycleService.computeSlaProgressPct(ord, sla, nowVn);
                    long elapsedHours = Math.max(0L, Duration.between(sla.createdAt(), nowVn).toHours());

                    Map<String, Object> res = new LinkedHashMap<>();
                    res.put("waybillCode", ord.getWaybillCode());
                    res.put("status", ord.getStatus());
                    res.put("originProvinceId", ord.getOriginProvinceId());
                    res.put("destProvinceId", ord.getDestProvinceId());
                    res.put("senderName", ord.getSenderName());
                    res.put("senderPhone", maskPhone(ord.getSenderPhone()));
                    res.put("receiverName", ord.getReceiverName());
                    res.put("receiverPhone", maskPhone(ord.getReceiverPhone()));
                    res.put("cargoType", ord.getCargoType());
                    res.put("serviceSpeed", ord.getServiceSpeed());
                    res.put("vehicleType", ord.getVehicleType());
                    res.put("standardDistanceKm", ord.getStandardDistanceKm());
                    res.put("chargeableWeightKg", ord.getChargeableWeightKg());
                    res.put("codAmount", ord.getCodAmount());
                    res.put("totalShippingFee", ord.getTotalShippingFee());
                    res.put("etaLabel", ord.getEtaLabel());
                    res.put("createdAt", ord.getCreatedAt());
                    res.put("estimatedDeliveryAt", ord.getEstimatedDeliveryAt() != null
                            ? ord.getEstimatedDeliveryAt()
                            : sla.estimatedDeliveryAt().format(OrderLifecycleService.ISO_FMT));
                    res.put("routeTier", sla.routeTier());
                    res.put("routeTierLabel", sla.routeTierLabel());
                    res.put("totalSlaHours", sla.totalSlaHours());
                    res.put("elapsedHours", elapsedHours);
                    res.put("slaProgressPct", slaProgressPct);
                    res.put("arrived", "DELIVERED".equals(ord.getStatus()));
                    res.put("arrivedAtDestHub", Set.of("IN_DEST_HUB", "OUT_FOR_DELIVERY", "DELIVERED").contains(ord.getStatus()));
                    res.put("updatedAt", ord.getUpdatedAt());
                    res.put("serverTime", nowVn.format(DateTimeFormatter.ISO_OFFSET_DATE_TIME));
                    res.put("legs", legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId()));
                    res.put("histories", historyRepository.findAllByOrderIdOrderByCreatedAtDesc(ord.getId()));
                    return res;
                }
        );
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(payload);
    }

    @GetMapping("/routing/road")
    public ResponseEntity<Map<String, Object>> resolveRoadRoute(
            @RequestParam double originLng,
            @RequestParam double originLat,
            @RequestParam double destLng,
            @RequestParam double destLat,
            @RequestParam(defaultValue = "CT01") String variant) {
        Map<String, Object> route = roadRoutingService.resolveRoadRoute(
                originLng,
                originLat,
                destLng,
                destLat,
                variant
        );
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(12, TimeUnit.HOURS).cachePublic())
                .body(route);
    }

    private static String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) return "***";
        return phone.substring(0, 3) + "***" + phone.substring(phone.length() - 4);
    }
}
