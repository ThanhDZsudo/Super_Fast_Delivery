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
