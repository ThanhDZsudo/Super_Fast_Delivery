package com.superfast.delivery.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.OrderStatusHistoryEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.ShipmentLegEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.CaptchaService;
import com.superfast.delivery.service.DynamicRedisCacheService;
import com.superfast.delivery.service.HomepageContentService;
import com.superfast.delivery.service.OrderLifecycleService;
import com.superfast.delivery.service.RateLimitService;
import com.superfast.delivery.service.ReferenceCatalogService;
import com.superfast.delivery.service.RoadRoutingService;
import com.superfast.delivery.service.SensitiveDataMasker;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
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
    private final DriverProfileRepository driverProfileRepository;
    private final OrderLifecycleService orderLifecycleService;
    private final RoadRoutingService roadRoutingService;
    private final CaptchaService captchaService;
    private final RateLimitService rateLimitService;

    public record VerifyTrackingRequest(
            @NotBlank(message = "Vui lòng nhập mã vận đơn")
            String waybillCode,
            @NotBlank(message = "Vui lòng nhập 4 số cuối SĐT")
            @Pattern(regexp = "^\\d{4}$", message = "Vui lòng nhập đúng 4 chữ số cuối SĐT người gửi hoặc người nhận")
            String phoneLast4,
            @NotBlank(message = "Thiếu mã phiên CAPTCHA, vui lòng tải lại")
            String captchaId,
            @NotBlank(message = "Vui lòng nhập mã CAPTCHA")
            String captchaCode
    ) {
    }

    public PublicController(
            ReferenceCatalogService referenceCatalogService,
            HomepageContentService homepageContentService,
            DynamicRedisCacheService dynamicRedisCacheService,
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository,
            DriverProfileRepository driverProfileRepository,
            OrderLifecycleService orderLifecycleService,
            RoadRoutingService roadRoutingService,
            CaptchaService captchaService,
            RateLimitService rateLimitService) {
        this.referenceCatalogService = referenceCatalogService;
        this.homepageContentService = homepageContentService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.orderLifecycleService = orderLifecycleService;
        this.roadRoutingService = roadRoutingService;
        this.captchaService = captchaService;
        this.rateLimitService = rateLimitService;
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

    @GetMapping("/captcha")
    public ResponseEntity<Map<String, Object>> issueCaptcha(HttpServletRequest request) {
        rateLimitService.checkCaptchaIssueLimit(extractClientIp(request));
        CaptchaService.CaptchaChallenge challenge = captchaService.issueCaptcha();
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of(
                        "captchaId", challenge.captchaId(),
                        "imageSvg", challenge.imageSvg(),
                        "expiresInSeconds", challenge.expiresInSeconds()
                ));
    }

    @PostMapping("/tracking/verify")
    public ResponseEntity<Map<String, Object>> verifyTracking(
            @Valid @RequestBody VerifyTrackingRequest req,
            Authentication authentication,
            HttpServletRequest request) {
        rateLimitService.checkTrackingLookupLimit(extractClientIp(request));
        // Always verify & consume CAPTCHA first so brute-forcing phoneLast4 cannot reuse one solved challenge
        captchaService.verifyCaptchaAndConsume(req.captchaId(), req.captchaCode());

        String cleanCode = req.waybillCode().trim().toUpperCase();
        OrderEntity ord = orderRepository.findByWaybillCodeIgnoreCase(cleanCode).orElse(null);
        if (ord == null || !SensitiveDataMasker.matchesPhoneLast4(
                req.phoneLast4(), ord.getSenderPhone(), ord.getReceiverPhone())) {
            throw new ApiExceptions.BadRequestException(
                    "Mã vận đơn hoặc 4 số cuối SĐT người gửi/nhận không khớp. Vui lòng kiểm tra lại.");
        }

        orderLifecycleService.reconcileByWaybillCode(cleanCode);
        OrderEntity updatedOrd = orderRepository.findByWaybillCodeIgnoreCase(cleanCode).orElse(ord);
        boolean privileged = isPrivilegedViewer(extractPrincipal(authentication), updatedOrd);
        Map<String, Object> trackingPayload = loadSanitizedTrackingPayload(cleanCode, updatedOrd, privileged);
        String trackingToken = captchaService.issueTrackingToken(updatedOrd.getWaybillCode());

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("verified", true);
        response.put("waybillCode", updatedOrd.getWaybillCode());
        response.put("trackingToken", trackingToken);
        response.put("expiresInSeconds", 900);
        response.put("tracking", trackingPayload);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(response);
    }

    @GetMapping("/tracking/{waybillCode}")
    public ResponseEntity<Map<String, Object>> trackWaybill(
            @PathVariable String waybillCode,
            @RequestHeader(value = "X-Tracking-Token", required = false) String headerToken,
            @RequestParam(required = false) String trackingToken,
            @RequestParam(required = false) String phoneLast4,
            @RequestParam(required = false) String captchaId,
            @RequestParam(required = false) String captchaCode,
            Authentication authentication,
            HttpServletRequest request) {
        String cleanCode = waybillCode.trim().toUpperCase();
        UserPrincipal principal = extractPrincipal(authentication);
        String candidateToken = (headerToken != null && !headerToken.isBlank()) ? headerToken : trackingToken;
        boolean hasValidToken = captchaService.isValidTrackingToken(candidateToken, cleanCode);
        boolean hasInlineChallenge = phoneLast4 != null && !phoneLast4.isBlank()
                && captchaId != null && !captchaId.isBlank()
                && captchaCode != null && !captchaCode.isBlank();

        OrderEntity ord = orderRepository.findByWaybillCodeIgnoreCase(cleanCode).orElse(null);
        boolean privileged = ord != null && isPrivilegedViewer(principal, ord);

        if (!privileged && !hasValidToken) {
            if (!hasInlineChallenge) {
                throw new ApiExceptions.ForbiddenException(
                        "Vui lòng nhập 4 số cuối SĐT người gửi/nhận và mã CAPTCHA để tra cứu vận đơn.");
            }
            rateLimitService.checkTrackingLookupLimit(extractClientIp(request));
            captchaService.verifyCaptchaAndConsume(captchaId, captchaCode);
            if (ord == null || !SensitiveDataMasker.matchesPhoneLast4(
                    phoneLast4, ord.getSenderPhone(), ord.getReceiverPhone())) {
                throw new ApiExceptions.BadRequestException(
                        "Mã vận đơn hoặc 4 số cuối SĐT người gửi/nhận không khớp.");
            }
        }

        if (ord == null) {
            throw new ApiExceptions.BadRequestException("Không tìm thấy mã vận đơn: " + waybillCode);
        }

        orderLifecycleService.reconcileByWaybillCode(cleanCode);
        OrderEntity latestOrd = orderRepository.findByWaybillCodeIgnoreCase(cleanCode).orElse(ord);
        Map<String, Object> payload = loadSanitizedTrackingPayload(cleanCode, latestOrd, privileged);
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

    private Map<String, Object> loadSanitizedTrackingPayload(
            String cleanCode,
            OrderEntity ord,
            boolean privileged) {
        String cacheKey = (privileged ? "tracking:priv:" : "tracking:pub:") + cleanCode;
        return dynamicRedisCacheService.getOrLoad(
                cacheKey,
                Duration.ofSeconds(10),
                new TypeReference<>() {},
                () -> {
                    String origProvName = referenceCatalogService.findProvinceInRam(ord.getOriginProvinceId())
                            .map(ProvinceEntity::getName).orElse("");
                    String destProvName = referenceCatalogService.findProvinceInRam(ord.getDestProvinceId())
                            .map(ProvinceEntity::getName).orElse("");

                    ZonedDateTime nowVn = ZonedDateTime.now(OrderLifecycleService.VN_ZONE);
                    OrderLifecycleService.SlaSpec sla = orderLifecycleService.computeSlaSpecForOrder(ord);
                    int slaProgressPct = orderLifecycleService.computeSlaProgressPct(ord, sla, nowVn);
                    long elapsedHours = Math.max(0L, Duration.between(sla.createdAt(), nowVn).toHours());

                    Map<String, Object> res = new LinkedHashMap<>();
                    res.put("waybillCode", ord.getWaybillCode());
                    res.put("status", ord.getStatus());
                    res.put("originProvinceId", ord.getOriginProvinceId());
                    res.put("destProvinceId", ord.getDestProvinceId());
                    res.put("cargoType", ord.getCargoType());
                    res.put("serviceSpeed", ord.getServiceSpeed());
                    res.put("vehicleType", ord.getVehicleType());
                    res.put("standardDistanceKm", ord.getStandardDistanceKm());
                    res.put("chargeableWeightKg", ord.getChargeableWeightKg());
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

                    List<ShipmentLegEntity> rawLegs = legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId());
                    List<OrderStatusHistoryEntity> rawHistories = historyRepository.findAllByOrderIdOrderByCreatedAtDesc(ord.getId());

                    if (privileged) {
                        res.put("senderName", ord.getSenderName());
                        res.put("senderPhone", SensitiveDataMasker.maskPhone(ord.getSenderPhone()));
                        res.put("senderAddress", ord.getSenderAddress());
                        res.put("receiverName", ord.getReceiverName());
                        res.put("receiverPhone", SensitiveDataMasker.maskPhone(ord.getReceiverPhone()));
                        res.put("receiverAddress", ord.getReceiverAddress());
                        res.put("codAmount", ord.getCodAmount());
                        res.put("totalShippingFee", ord.getTotalShippingFee());
                        res.put("financialsRedacted", false);
                        res.put("legs", rawLegs);
                        res.put("histories", rawHistories);
                    } else {
                        res.put("senderName", SensitiveDataMasker.maskName(ord.getSenderName()));
                        res.put("senderPhone", SensitiveDataMasker.maskPhone(ord.getSenderPhone()));
                        res.put("senderAddress", SensitiveDataMasker.maskAddress(ord.getSenderAddress(), origProvName));
                        res.put("receiverName", SensitiveDataMasker.maskName(ord.getReceiverName()));
                        res.put("receiverPhone", SensitiveDataMasker.maskPhone(ord.getReceiverPhone()));
                        res.put("receiverAddress", SensitiveDataMasker.maskAddress(ord.getReceiverAddress(), destProvName));
                        res.put("codAmount", null);
                        res.put("totalShippingFee", null);
                        res.put("financialsRedacted", true);
                        res.put("legs", rawLegs.stream().map(leg -> toPublicLegMap(leg, origProvName, destProvName)).toList());
                        res.put("histories", rawHistories.stream()
                                .map(h -> toPublicHistoryMap(h, ord))
                                .toList());
                    }
                    return res;
                }
        );
    }

    private Map<String, Object> toPublicLegMap(ShipmentLegEntity leg, String origProvName, String destProvName) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", leg.getId());
        m.put("orderId", leg.getOrderId());
        m.put("waybillCode", leg.getWaybillCode());
        m.put("legSequence", leg.getLegSequence());
        m.put("legType", leg.getLegType());
        m.put("fromProvinceId", leg.getFromProvinceId());
        m.put("toProvinceId", leg.getToProvinceId());
        m.put("fromLabel", sanitizeLabel(leg.getFromLabel(), origProvName));
        m.put("toLabel", sanitizeLabel(leg.getToLabel(), destProvName));
        m.put("district", leg.getDistrict());
        m.put("status", leg.getStatus());
        m.put("selectedRouteName", leg.getSelectedRouteName());
        m.put("selectedDistanceKm", leg.getSelectedDistanceKm());
        m.put("selectedEtaMinutes", leg.getSelectedEtaMinutes());
        return m;
    }

    private static Map<String, Object> toPublicHistoryMap(OrderStatusHistoryEntity h, OrderEntity ord) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", h.getId());
        m.put("orderId", h.getOrderId());
        m.put("status", h.getStatus());
        m.put("title", h.getTitle());
        String desc = h.getDescription() == null ? "" : h.getDescription();
        if (ord.getSenderName() != null && !ord.getSenderName().isBlank()) {
            desc = desc.replace(ord.getSenderName(), SensitiveDataMasker.maskName(ord.getSenderName()));
        }
        if (ord.getReceiverName() != null && !ord.getReceiverName().isBlank()) {
            desc = desc.replace(ord.getReceiverName(), SensitiveDataMasker.maskName(ord.getReceiverName()));
        }
        m.put("description", SensitiveDataMasker.sanitizePublicText(desc));
        m.put("actorName", "Hệ thống vận hành Super Fast");
        m.put("location", sanitizeLabel(h.getLocation(), ""));
        m.put("createdAt", h.getCreatedAt());
        return m;
    }

    private static String sanitizeLabel(String label, String fallbackProvince) {
        if (label == null || label.isBlank()) {
            return fallbackProvince != null ? fallbackProvince : "";
        }
        String trimmed = label.trim();
        if (trimmed.startsWith("Kho ") || trimmed.startsWith("Bưu cục ")
                || trimmed.startsWith("Trung tâm ") || trimmed.startsWith("Quận ")
                || trimmed.startsWith("Huyện ") || trimmed.startsWith("TP.")) {
            return trimmed;
        }
        return SensitiveDataMasker.maskAddress(trimmed, fallbackProvince);
    }

    private boolean isPrivilegedViewer(UserPrincipal principal, OrderEntity ord) {
        if (principal == null || ord == null) {
            return false;
        }
        String role = principal.getRole();
        if ("ADMIN".equals(role) || "OPERATIONS_STAFF".equals(role)) {
            return true;
        }
        if ("CUSTOMER".equals(role)) {
            return ord.getCustomerId() != null && ord.getCustomerId().equals(principal.getId());
        }
        if ("DRIVER".equals(role)) {
            String profileId = driverProfileRepository.findByUserId(principal.getId())
                    .map(d -> d.getId())
                    .orElse("");
            return legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId()).stream()
                    .anyMatch(l -> l.getDriverId() != null
                            && (l.getDriverId().equals(principal.getId()) || l.getDriverId().equals(profileId)));
        }
        return false;
    }

    private static UserPrincipal extractPrincipal(Authentication authentication) {
        if (authentication != null && authentication.getPrincipal() instanceof UserPrincipal p) {
            return p;
        }
        return null;
    }

    private static String extractClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String fwd = request.getHeader("X-Forwarded-For");
        if (fwd != null && !fwd.isBlank()) {
            return fwd.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }
}
