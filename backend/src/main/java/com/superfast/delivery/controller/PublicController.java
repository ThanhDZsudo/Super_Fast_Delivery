package com.superfast.delivery.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.service.DynamicRedisCacheService;
import com.superfast.delivery.service.HomepageContentService;
import com.superfast.delivery.service.ReferenceCatalogService;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.Map;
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

    public PublicController(
            ReferenceCatalogService referenceCatalogService,
            HomepageContentService homepageContentService,
            DynamicRedisCacheService dynamicRedisCacheService,
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository) {
        this.referenceCatalogService = referenceCatalogService;
        this.homepageContentService = homepageContentService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
    }

    @GetMapping("/bootstrap")
    public ResponseEntity<Map<String, Object>> bootstrap() {
        Map<String, Object> body = Map.of(
                "brand", "Super Fast Delivery",
                "provinces", referenceCatalogService.getAllProvinces(),
                "hubs", referenceCatalogService.getAllHubs(),
                "pricingRules", referenceCatalogService.getAllPricingRules(),
                "surchargeConfigs", referenceCatalogService.getAllSurcharges(),
                "banners", homepageContentService.getActiveBanners(),
                "news", homepageContentService.getActiveNews()
        );
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(5, TimeUnit.MINUTES).cachePublic())
                .body(body);
    }

    @GetMapping("/banners")
    public ResponseEntity<?> activeBanners() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(2, TimeUnit.MINUTES).cachePublic())
                .body(homepageContentService.getActiveBanners());
    }

    @GetMapping("/news")
    public ResponseEntity<?> activeNews() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(2, TimeUnit.MINUTES).cachePublic())
                .body(homepageContentService.getActiveNews());
    }

    @GetMapping("/news/{slug}")
    public ResponseEntity<?> newsDetail(@PathVariable String slug) {
        return ResponseEntity.ok(homepageContentService.getPublishedNewsBySlug(slug));
    }

    @GetMapping("/tracking/{waybillCode}")
    public ResponseEntity<Map<String, Object>> trackWaybill(@PathVariable String waybillCode) {
        String cleanCode = waybillCode.trim().toUpperCase();
        Map<String, Object> payload = dynamicRedisCacheService.getOrLoad(
                "tracking:" + cleanCode,
                Duration.ofSeconds(120),
                new TypeReference<>() {},
                () -> {
                    OrderEntity ord = orderRepository.findByWaybillCodeIgnoreCase(cleanCode)
                            .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy mã vận đơn: " + waybillCode));

                    return Map.of(
                            "waybillCode", ord.getWaybillCode(),
                            "status", ord.getStatus(),
                            "senderName", ord.getSenderName(),
                            "senderPhone", maskPhone(ord.getSenderPhone()),
                            "receiverName", ord.getReceiverName(),
                            "receiverPhone", maskPhone(ord.getReceiverPhone()),
                            "etaLabel", ord.getEtaLabel(),
                            "legs", legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId()),
                            "histories", historyRepository.findAllByOrderIdOrderByCreatedAtDesc(ord.getId())
                    );
                }
        );
        return ResponseEntity.ok(payload);
    }

    private static String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) return "***";
        return phone.substring(0, 3) + "***" + phone.substring(phone.length() - 4);
    }
}
