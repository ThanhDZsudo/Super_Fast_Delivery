package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.NewsArticleEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.PricingRuleEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.SurchargeConfigEntity;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Shared Logistics AI & MCP Tool Registry grounded directly in L1 RAM (Caffeine)
 * and L2 Redis (DynamicRedisCacheService) — guarantees fast, hallucination-free answers.
 */
@Service
public class LogisticsAiToolService {

    private static final Pattern WAYBILL_PATTERN = Pattern.compile("SFD-\\d{4}-\\d{4,6}", Pattern.CASE_INSENSITIVE);
    private static final Pattern PHONE_PATTERN = Pattern.compile("(?<![\\d])(?:\\+?84|0)[235789](?:[\\s.]?\\d){8}(?![\\d])");
    private static final Pattern WEIGHT_PATTERN = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(?:kg|k[ií]|c[aâ]n|k[yý])\\b", Pattern.CASE_INSENSITIVE);

    private static final Pattern DEPOSIT_PATTERN = Pattern.compile(
            "(?:[đd][ặa]t\\s*)?c[ọo]c(?:\\s*tr[ưu][ớo]c)?\\s*[:\\-]?\\s*(\\d+(?:[.,]\\d+)?\\s*(?:tr|tri[ệe]u|trieu|k|ngh[iì]n|ng[aà]n|vn[đd]|[đd])?(?:\\s*\\d{1,3})?)",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern EXPLICIT_COD_PATTERN = Pattern.compile(
            "(?:cod|thu\\s*h[ộo]|thu\\s*ti[ềe]n|ph[ảa]i\\s*thu)\\s*[:\\-]?\\s*(\\d+(?:[.,]\\d+)?\\s*(?:tr|tri[ệe]u|trieu|k|ngh[iì]n|ng[aà]n|vn[đd]|[đd])?(?:\\s*\\d{1,3})?)",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern COD_TR_PATTERN = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(?:tr|tri[ệe]u|trieu)(?:\\s*(\\d+))?", Pattern.CASE_INSENSITIVE);
    private static final Pattern COD_K_PATTERN = Pattern.compile("(?:cod|thu\\s*h[ộo]|ti[ềe]n\\s*h[àa]ng)\\D{0,10}(\\d+(?:[.,]\\d+)?)\\s*(k|ngh[iì]n|ng[aà]n|vn[đd]|vnd|[đd]|d)?", Pattern.CASE_INSENSITIVE);
    private static final Pattern FULL_MONEY_PATTERN = Pattern.compile("(\\d{1,3}(?:[.,]\\d{3})+)(?:\\s*(?:[đd]|vnd|vn[đd]))?", Pattern.CASE_INSENSITIVE);
    private static final Pattern ROUTE_CLAUSE_PATTERN = Pattern.compile(
            "(?:^|\\b)(?:t[ừu]|tu|tuy[ếe]n|g[ửu]i\\s*t[ừu]|gui\\s*t[ừu]|[đd]i\\s*t[ừu]|di\\s*t[ừu])\\s+(.+?)\\s+(?:[đd][ếe]n|den|v[àa]o|vao|t[ớo]i|toi|[đd]i|di|sang|ra|l[êe]n|xu[ốo]ng|->|→)\\s+([^\\n]+)",
            Pattern.CASE_INSENSITIVE);
    private static final Pattern LABELED_ADDRESS_PATTERN = Pattern.compile(
            "(?im)(?:[đd][ịi]a\\s*ch[ỉi](?:\\s*nh[ậa]n(?:\\s*h[àa]ng)?|\\s*giao(?:\\s*h[àa]ng)?)?|giao\\s*(?:t[ạa]i|[đd][ếe]n|t[ớo]i)|nh[ậa]n\\s*(?:h[àa]ng\\s*)?t[ạa]i)\\s*(?:l[àa]|:|-)?\\s*([^\\n;]+)");

    private static final Set<String> HUB_SEARCH_STOPWORDS = Set.of(
            "tim", "tra", "buu cuc", "diem gui", "tram", "kho", "gan", "o", "tai", "cua", "trung tam", "danh sach", "khu vuc", "nao", "co"
    );

    private final ReferenceCatalogService referenceCatalogService;
    private final DynamicRedisCacheService dynamicRedisCacheService;
    private final HomepageContentService homepageContentService;
    private final OrderRepository orderRepository;
    private final ShipmentLegRepository legRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final UserRepository userRepository;

    public LogisticsAiToolService(
            ReferenceCatalogService referenceCatalogService,
            DynamicRedisCacheService dynamicRedisCacheService,
            HomepageContentService homepageContentService,
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository,
            UserRepository userRepository) {
        this.referenceCatalogService = referenceCatalogService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
        this.homepageContentService = homepageContentService;
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
        this.userRepository = userRepository;
    }

    public List<Map<String, Object>> getMcpToolDefinitions() {
        return List.of(
                Map.of(
                        "name", "track_waybill",
                        "description", "Tra cứu trạng thái vận đơn Super Fast Delivery theo mã SFD-2612-XXXXX từ Redis Cache",
                        "inputSchema", Map.of(
                                "type", "object",
                                "properties", Map.of("waybillCode", Map.of("type", "string", "description", "Mã vận đơn, ví dụ SFD-2612-80001")),
                                "required", List.of("waybillCode")
                        )
                ),
                Map.of(
                        "name", "estimate_shipping_fee",
                        "description", "Tính ước tính cước vận tải đường bộ giữa 2 tỉnh theo bảng giá RAM Caffeine",
                        "inputSchema", Map.of(
                                "type", "object",
                                "properties", Map.of(
                                        "originProvince", Map.of("type", "string"),
                                        "destProvince", Map.of("type", "string"),
                                        "weightKg", Map.of("type", "number"),
                                        "cargoType", Map.of("type", "string"),
                                        "serviceSpeed", Map.of("type", "string")
                                ),
                                "required", List.of("originProvince", "destProvince", "weightKg")
                        )
                ),
                Map.of(
                        "name", "search_hubs",
                        "description", "Tìm kiếm kho tổng & bưu cục trên toàn quốc từ RAM Cache",
                        "inputSchema", Map.of(
                                "type", "object",
                                "properties", Map.of("query", Map.of("type", "string")),
                                "required", List.of("query")
                        )
                ),
                Map.of(
                        "name", "parse_order_from_text",
                        "description", "Bóc tách tin nhắn đặt hàng tiếng Việt thành dữ liệu vận đơn chuẩn (Tỉnh đi/đến, SĐT, khối lượng, COD, loại hàng)",
                        "inputSchema", Map.of(
                                "type", "object",
                                "properties", Map.of("text", Map.of("type", "string")),
                                "required", List.of("text")
                        )
                ),
                Map.of(
                        "name", "get_operations_summary",
                        "description", "Xem tổng hợp vận đơn, hồ sơ chờ duyệt và chỉ số Cache RAM/Redis (chỉ dành cho Admin / Nhân viên vận hành)",
                        "inputSchema", Map.of("type", "object", "properties", Map.of())
                ),
                Map.of(
                        "name", "compare_vehicles_and_packaging",
                        "description", "Tư vấn chọn 5 loại xe đường bộ (Xe máy, Van, Tải 2T, Tải 5-10T, Container), tính trọng lượng quy đổi và quy chuẩn đóng gói theo loại hàng",
                        "inputSchema", Map.of(
                                "type", "object",
                                "properties", Map.of(
                                        "weightKg", Map.of("type", "number"),
                                        "cargoType", Map.of("type", "string"),
                                        "lengthCm", Map.of("type", "number"),
                                        "widthCm", Map.of("type", "number"),
                                        "heightCm", Map.of("type", "number")
                                )
                        )
                ),
                Map.of(
                        "name", "get_platform_policies_and_guides",
                        "description", "Tra cứu chính sách hạng thành viên (0%/8%/15%), đối soát COD, công nợ B2B, sửa/hủy đơn FR-09, hoàn hàng 3 lần, import Excel 500 dòng và hỗ trợ CSKH",
                        "inputSchema", Map.of(
                                "type", "object",
                                "properties", Map.of("topic", Map.of("type", "string"))
                        )
                ),
                Map.of(
                        "name", "search_logistics_news",
                        "description", "Tìm kiếm tin tức logistics, lịch vận hành Tết, ưu đãi và bản tin thị trường mới nhất từ logistics.gov.vn & vlr.vn",
                        "inputSchema", Map.of(
                                "type", "object",
                                "properties", Map.of("query", Map.of("type", "string"))
                        )
                )
        );
    }

    public Map<String, Object> executeTool(String toolName, Map<String, Object> args, UserPrincipal caller) {
        return switch (toolName) {
            case "track_waybill" -> trackWaybill(String.valueOf(args.getOrDefault("waybillCode", "")), caller);
            case "estimate_shipping_fee" -> estimateShippingFee(
                    String.valueOf(args.getOrDefault("originProvince", "Hà Nội")),
                    String.valueOf(args.getOrDefault("destProvince", "Đà Nẵng")),
                    args.get("weightKg") instanceof Number n ? n.doubleValue() : 2.0,
                    String.valueOf(args.getOrDefault("cargoType", "NORMAL")),
                    String.valueOf(args.getOrDefault("serviceSpeed", "STANDARD"))
            );
            case "search_hubs" -> searchHubs(String.valueOf(args.getOrDefault("query", "")));
            case "parse_order_from_text" -> parseOrderFromText(String.valueOf(args.getOrDefault("text", "")));
            case "get_operations_summary" -> getOperationsSummary(caller);
            case "compare_vehicles_and_packaging" -> compareVehiclesAndPackaging(
                    args.get("weightKg") instanceof Number n ? n.doubleValue() : 5.0,
                    String.valueOf(args.getOrDefault("cargoType", "NORMAL")),
                    args.get("lengthCm") instanceof Number l ? l.doubleValue() : 0.0,
                    args.get("widthCm") instanceof Number w ? w.doubleValue() : 0.0,
                    args.get("heightCm") instanceof Number h ? h.doubleValue() : 0.0
            );
            case "get_platform_policies_and_guides" -> getPlatformPoliciesAndGuides(String.valueOf(args.getOrDefault("topic", "")));
            case "search_logistics_news" -> searchLogisticsNews(String.valueOf(args.getOrDefault("query", "")));
            default -> Map.of("error", "Tool không tồn tại: " + toolName);
        };
    }

    public Map<String, Object> trackWaybill(String rawCode) {
        return trackWaybill(rawCode, null);
    }

    public Map<String, Object> trackWaybill(String rawCode, UserPrincipal caller) {
        Matcher m = WAYBILL_PATTERN.matcher(rawCode == null ? "" : rawCode);
        String code = m.find() ? m.group().toUpperCase() : (rawCode == null ? "" : rawCode.trim().toUpperCase());
        if (code.isBlank()) {
            return Map.of("found", false, "message", "Vui lòng cung cấp mã vận đơn hợp lệ (VD: SFD-2612-80005).");
        }
        OrderEntity ord = orderRepository.findByWaybillCodeIgnoreCase(code).orElse(null);
        if (ord == null) {
            return Map.of(
                    "found", false,
                    "waybillCode", code,
                    "message", "Không tìm thấy vận đơn mã " + code + " trên hệ thống."
            );
        }

        boolean privileged = caller != null && (
                "ADMIN".equals(caller.getRole())
                        || "OPERATIONS_STAFF".equals(caller.getRole())
                        || ("CUSTOMER".equals(caller.getRole()) && ord.getCustomerId().equals(caller.getId()))
        );
        String cacheKey = (privileged ? "tracking:ai:priv:" : "tracking:ai:pub:") + code;
        return dynamicRedisCacheService.getOrLoad(
                cacheKey,
                Duration.ofSeconds(120),
                new TypeReference<>() {},
                () -> {
                    String orig = referenceCatalogService.findProvinceInRam(ord.getOriginProvinceId())
                            .map(ProvinceEntity::getName).orElse(ord.getOriginProvinceId());
                    String dest = referenceCatalogService.findProvinceInRam(ord.getDestProvinceId())
                            .map(ProvinceEntity::getName).orElse(ord.getDestProvinceId());
                    var legs = legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId());
                    var hist = historyRepository.findAllByOrderIdOrderByCreatedAtDesc(ord.getId());
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("found", true);
                    out.put("waybillCode", ord.getWaybillCode());
                    out.put("status", ord.getStatus());
                    out.put("route", orig + " → " + dest);
                    out.put("vehicleType", ord.getVehicleType());
                    out.put("serviceSpeed", ord.getServiceSpeed());
                    out.put("etaLabel", ord.getEtaLabel());
                    out.put("legCount", legs.size());
                    String rawLatest = hist.isEmpty() ? "Đang xử lý" : hist.get(0).getTitle();
                    if (privileged) {
                        out.put("redacted", false);
                        out.put("totalShippingFeeVnd", ord.getTotalShippingFee());
                        out.put("codAmountVnd", ord.getCodAmount());
                        out.put("latestEvent", rawLatest);
                    } else {
                        out.put("redacted", true);
                        out.put("latestEvent", SensitiveDataMasker.sanitizePublicText(rawLatest));
                        out.put("privacyNotice", "Thông tin phí cước, COD và người gửi/nhận được ẩn để bảo mật. Vui lòng đăng nhập hoặc tra cứu tại /tra-cuu kèm 4 số cuối SĐT & CAPTCHA.");
                    }
                    return out;
                }
        );
    }

    public Map<String, Object> estimateShippingFee(
            String originInput,
            String destInput,
            double weightKg,
            String cargoType,
            String serviceSpeed) {
        List<ProvinceEntity> provinces = referenceCatalogService.getAllProvinces();
        ProvinceEntity origin = ProvinceAliasMatcher.findBestProvince(originInput, provinces).orElse(provinces.get(0));
        ProvinceEntity dest = ProvinceAliasMatcher.findBestProvince(destInput, provinces).orElse(provinces.stream()
                .filter(p -> "prov-dn".equals(p.getId())).findFirst().orElse(provinces.get(1)));

        double safeWeight = Math.max(0.5, weightKg);
        String normSpeed = (serviceSpeed == null || serviceSpeed.isBlank()) ? "STANDARD" : serviceSpeed.trim().toUpperCase();
        String normCargo = (cargoType == null || cargoType.isBlank()) ? "NORMAL" : cargoType.trim().toUpperCase();
        boolean sameProvince = origin.getId().equals(dest.getId());
        String zone = sameProvince
                ? "INTRA_PROVINCE"
                : (origin.isRemote() || dest.isRemote())
                    ? "REMOTE"
                    : origin.getRegion().equals(dest.getRegion()) ? "INTRA_REGION" : "INTER_REGION";
        double distKm = OrderService.estimateDistanceKm(origin, dest);
        String suggestedVehicle = selectVehicleForOrder(safeWeight, normCargo, sameProvince, distKm, normSpeed);
        if ("MOTORBIKE".equals(suggestedVehicle) && "ECONOMY".equals(normSpeed)) {
            normSpeed = "STANDARD";
        }

        List<PricingRuleEntity> rules = referenceCatalogService.getAllPricingRules();
        List<SurchargeConfigEntity> surcharges = referenceCatalogService.getAllSurcharges();
        PricingRuleEntity mainRule = OrderService.findMatchingPricingRule(rules, "ZONE_WEIGHT", zone, suggestedVehicle, safeWeight);
        long totalFee = OrderService.computeTotalShippingFee(
                origin, dest, mainRule, surcharges,
                "ZONE_WEIGHT", zone, distKm, safeWeight, normSpeed, normCargo,
                "INDIVIDUAL", BigDecimal.ZERO, BigDecimal.ZERO);

        Map<String, Object> comparisons = new LinkedHashMap<>();
        for (String sp : List.of("EXPRESS", "FAST", "STANDARD", "ECONOMY")) {
            if ("MOTORBIKE".equals(suggestedVehicle) && "ECONOMY".equals(sp)) {
                continue;
            }
            comparisons.put(sp, OrderService.computeTotalShippingFee(
                    origin, dest, mainRule, surcharges,
                    "ZONE_WEIGHT", zone, distKm, safeWeight, sp, normCargo,
                    "INDIVIDUAL", BigDecimal.ZERO, BigDecimal.ZERO));
        }

        Map<String, Object> quote = new LinkedHashMap<>();
        quote.put("originProvince", origin.getName());
        quote.put("originProvinceId", origin.getId());
        quote.put("destProvince", dest.getName());
        quote.put("destProvinceId", dest.getId());
        quote.put("zoneType", zone);
        quote.put("weightKg", safeWeight);
        quote.put("parcelTier", safeWeight < 20.0 ? "Hàng nhẹ (< 20 kg)" : "Hàng nặng (≥ 20 kg)");
        quote.put("cargoType", normCargo);
        quote.put("serviceSpeed", normSpeed);
        quote.put("suggestedVehicle", suggestedVehicle);
        quote.put("estimatedFeeVnd", totalFee);
        quote.put("etaLabel", "EXPRESS".equals(normSpeed) ? "12–24 giờ" : "INTRA_PROVINCE".equals(zone) ? "Trong ngày" : "2–3 ngày");
        quote.put("speedComparisons", comparisons);
        quote.put("cacheSource", "L1 Caffeine RAM");
        return quote;
    }

    public Map<String, Object> compareVehiclesAndPackaging(
            double weightKg,
            String cargoType,
            double lengthCm,
            double widthCm,
            double heightCm) {
        String cargo = (cargoType == null || cargoType.isBlank()) ? "NORMAL" : cargoType.trim().toUpperCase();
        double safeW = Math.max(0.5, weightKg);
        double volumetricW = (lengthCm > 0 && widthCm > 0 && heightCm > 0)
                ? Math.round(((lengthCm * widthCm * heightCm) / 5000.0) * 100.0) / 100.0
                : 0.0;
        double chargeableW = Math.max(safeW, volumetricW);
        boolean motorbikeBlocked = "BULKY".equals(cargo) || "COLD_CHAIN".equals(cargo)
                || chargeableW > 50 || lengthCm > 80 || widthCm > 80 || heightCm > 80;

        String recommendedVehicle = selectVehicleForOrder(chargeableW, cargo);

        String packagingGuide = switch (cargo) {
            case "FRAGILE" -> "Hàng dễ vỡ (FRAGILE): Quấn xốp nổ tối thiểu 2–3 lớp quanh từng món, lót mút góc, dùng thùng carton 5 lớp và dán tem 'HÀNG DỄ VỠ - XIN NHẸ TAY'. Hạn chế ghép xe máy đường dài, ưu tiên Van/Tải 2T.";
            case "COLD_CHAIN" -> "Hàng đông lạnh/thực phẩm (COLD_CHAIN): Dùng thùng xốp giữ nhiệt kín kèm đá gel khô, niêm phong chống rò rỉ và ưu tiên gói Hỏa tốc/Nhanh.";
            case "BULKY" -> "Hàng cồng kềnh (BULKY): Bắt buộc chặn Xe máy tự động; tính khối lượng quy đổi (D×R×C)/5000 (GHN Hàng nhẹ <20kg / Hàng nặng ≥20kg) và điều phối tối thiểu từ Xe Van hoặc Tải 2T trở lên.";
            case "HIGH_VALUE" -> "Hàng giá trị cao (HIGH_VALUE): Miễn phí khai giá ≤ 1 triệu đồng; > 1 triệu áp dụng bảo hiểm 0,5% (tối thiểu 15.000đ), niêm phong seal + đối chiếu e-POD ảnh & GPS.";
            default -> "Hàng thông thường (NORMAL): Đóng thùng carton vừa kích thước để tối ưu trọng lượng quy đổi /5000 và gia cố băng keo chữ H ở các mép thùng.";
        };

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("actualWeightKg", safeW);
        out.put("volumetricWeightKg", volumetricW);
        out.put("chargeableWeightKg", chargeableW);
        out.put("volumetricFormula", "(Dài × Rộng × Cao) / 5000 (bưu kiện) • / 4000 (xe tải)");
        out.put("cargoType", cargo);
        out.put("motorbikeBlocked", motorbikeBlocked);
        out.put("recommendedVehicle", recommendedVehicle);
        out.put("packagingGuide", packagingGuide);
        out.put("fleetSpecs", List.of(
                "MOTORBIKE (≤50kg • nội tỉnh ≤ 20 km): Chỉ áp dụng 3 gói Chuẩn / Nhanh / Hỏa tốc (không hỗ trợ Tiết kiệm & nguyên chuyến); tự động chặn BULKY / COLD_CHAIN / >50kg / >80cm.",
                "VAN (≤800kg • 5 m³): Giao nội đô và liên tỉnh nhẹ linh hoạt, phù hợp hàng dễ vỡ/Shop TMĐT.",
                "TRUCK_2T (≤2.000kg • 10 m³): Trung chuyển liên tỉnh & thuê nguyên chuyến (bảng giá Vận Tải Lưu Lê).",
                "TRUCK_5T (5–10 tấn • 22 m³): Đường dài cao tốc Bắc – Nam cố định tuyến (Vận Tải Lưu Lê).",
                "TRUCK_CONTAINER (≤28 tấn • 65 m³): Thuê nguyên chuyến FTL Bắc – Nam 30tr–36tr/chuyến."
        ));
        return out;
    }

    public Map<String, Object> getPlatformPoliciesAndGuides(String topic) {
        String t = normalize(topic);
        List<String> guides = new ArrayList<>();
        if (t.isBlank() || t.contains("hang") || t.contains("chiet khau") || t.contains("uu dai") || t.contains("shop") || t.contains("b2b")) {
            guides.add("Hạng Khách hàng: INDIVIDUAL Cá nhân (0%), SHOP TMĐT (chiết khấu 8% tự động), ENTERPRISE B2B (chiết khấu 15% + hạn mức công nợ MONTHLY_DEBT thanh toán theo kỳ qua VNPay/MoMo HMAC-SHA512).");
        }
        if (t.isBlank() || t.contains("cod") || t.contains("doi soat") || t.contains("bao hiem") || t.contains("phi") || t.contains("shop") || t.contains("chinh sach")) {
            guides.add("COD & Bảo hiểm: Thu hộ COD tối đa 100.000.000đ/đơn (phí thu hộ 1%). Hàng nhẹ (< 20 kg) đồng giá từ 15.500đ, quy đổi (D×R×C)/5000; Hàng nặng (≥ 20 kg) 4.000đ/kg 20 kg đầu + 3.500đ/kg từ kg 21. Miễn phí khai giá ≤ 1 triệu (> 1 triệu thu 0,5%).");
        }
        if (t.isBlank() || t.contains("sua") || t.contains("huy") || t.contains("hoan") || t.contains("that bai") || t.contains("fr-09")) {
            guides.add("Sửa/Hủy & Giao lại: Cho phép sửa địa chỉ/hủy đơn ở trạng thái CREATED và PICKUP_REQUESTED (FR-09), khóa khi đã lấy hàng. Khi giao thất bại (DELIVERY_FAILED), hỗ trợ hẹn giao lại tối đa 3 lần trước khi chuyển luồng hoàn (RETURNING/RETURNED).");
        }
        if (t.isBlank() || t.contains("excel") || t.contains("import") || t.contains("hang loat") || t.contains("shop") || t.contains("chinh sach")) {
            guides.add("Tạo đơn & Import Excel: Đơn lẻ tối đa 5 đơn/phút/tài khoản; Import Excel/CSV hỗ trợ tối đa 500 dòng/lượt (tối đa 2 lượt/phút), tự động chuẩn hóa Mốc Tỉnh và bóc lỗi từng ô.");
        }
        if (t.isBlank() || t.contains("tai xe") || t.contains("nhan vien") || t.contains("duyet") || t.contains("lien he") || t.contains("hotline")) {
            guides.add("Tài khoản & Hỗ trợ: Khách hàng tự đăng ký kích hoạt dùng ngay; Tài xế (DRIVER) & Nhân viên Kho (OPERATIONS_STAFF) đăng ký xong ở trạng thái PENDING_APPROVAL chờ Admin duyệt. Hotline 24/7: 0368318206 • Email: cskhsfdk6@gmail.com.");
        }
        if (guides.isEmpty()) {
            guides.add("Chính sách tổng quát: Super Fast Delivery hỗ trợ 34 Tỉnh/TP (25 Tỉnh, 9 Thành phố trực thuộc TW, bỏ cấp huyện về Phường/Xã), 4 gói tốc độ (Hỏa tốc 12–24h, Nhanh, Chuẩn, Tiết kiệm), 3 mô hình tính cước (ZONE_WEIGHT, DISTANCE_TIER, TRUCK_CHARTER) và theo dõi e-POD theo thời gian thực. Hotline: 0368318206.");
        }
        return Map.of(
                "topic", topic == null || topic.isBlank() ? "ALL_POLICIES" : topic,
                "policies", guides,
                "supportHotline", "0368318206",
                "supportEmail", "cskhsfdk6@gmail.com"
        );
    }

    public Map<String, Object> searchLogisticsNews(String query) {
        String normQ = normalize(query);
        List<NewsArticleEntity> activeNews = homepageContentService.getActiveNews();
        List<Map<String, Object>> matched = activeNews.stream()
                .filter(n -> normQ.isBlank()
                        || normalize(n.getTitle()).contains(normQ)
                        || normalize(n.getSummary()).contains(normQ)
                        || normalize(n.getCategory()).contains(normQ))
                .limit(5)
                .map(n -> Map.<String, Object>of(
                        "title", n.getTitle(),
                        "category", n.getCategory(),
                        "publishedDate", n.getPublishedDate(),
                        "summary", n.getSummary(),
                        "url", "/tin-tuc/" + n.getSlug()
                ))
                .toList();
        if (matched.isEmpty() && !activeNews.isEmpty()) {
            matched = activeNews.stream().limit(4).map(n -> Map.<String, Object>of(
                    "title", n.getTitle(),
                    "category", n.getCategory(),
                    "publishedDate", n.getPublishedDate(),
                    "summary", n.getSummary(),
                    "url", "/tin-tuc/" + n.getSlug()
            )).toList();
        }
        return Map.of(
                "totalAvailable", activeNews.size(),
                "matchedCount", matched.size(),
                "articles", matched,
                "cacheSource", "L1 Caffeine RAM"
        );
    }

    public Map<String, Object> searchHubs(String query) {
        List<ProvinceEntity> allProvinces = referenceCatalogService.getAllProvinces();
        List<HubEntity> allHubs = referenceCatalogService.getAllHubs();

        // Resolve province / city / typo aliases first so "Phan Thiết", "Phan Thiến", "Nha Trang", "Đà Lạt" find provincial hubs immediately
        List<ProvinceEntity> matchedProvinces = ProvinceAliasMatcher.findMentionedProvincesOrdered(query, allProvinces);
        Set<String> matchedProvinceIds = new LinkedHashSet<>();
        for (ProvinceEntity p : matchedProvinces) {
            matchedProvinceIds.add(p.getId());
        }

        String cleanedNorm = cleanHubSearchKeyword(query);
        List<Map<String, Object>> matches = allHubs.stream()
                .filter(h -> {
                    if (!matchedProvinceIds.isEmpty()) {
                        return matchedProvinceIds.contains(h.getProvinceId());
                    }
                    return cleanedNorm.isBlank()
                            || normalize(h.getName()).contains(cleanedNorm)
                            || normalize(h.getProvinceName()).contains(cleanedNorm)
                            || normalize(h.getAddress()).contains(cleanedNorm)
                            || normalize(h.getHubCode()).contains(cleanedNorm);
                })
                .limit(8)
                .map(h -> Map.<String, Object>of(
                        "hubCode", h.getHubCode(),
                        "name", h.getName(),
                        "provinceName", h.getProvinceName(),
                        "address", h.getAddress(),
                        "workingHours", h.getWorkingHours()
                ))
                .toList();

        return Map.of(
                "totalMatched", matches.size(),
                "hubs", matches,
                "cacheSource", "L1 Caffeine RAM"
        );
    }

    public Map<String, Object> parseOrderFromText(String rawText) {
        String text = rawText == null ? "" : rawText.trim();
        String norm = normalize(text);
        List<ProvinceEntity> provinces = referenceCatalogService.getAllProvinces();

        String phone = "";
        Matcher phoneM = PHONE_PATTERN.matcher(text);
        if (phoneM.find()) {
            String digits = phoneM.group().replaceAll("\\D", "");
            if (digits.startsWith("84") && digits.length() == 11) {
                digits = "0" + digits.substring(2);
            }
            phone = digits;
        }

        double weightKg = 2.0;
        Matcher weightM = WEIGHT_PATTERN.matcher(text);
        boolean hasWeight = false;
        if (weightM.find()) {
            try {
                weightKg = Double.parseDouble(weightM.group(1).replace(',', '.'));
                hasWeight = weightKg > 0;
            } catch (NumberFormatException ignored) {}
        }

        long depositAmount = 0L;
        Matcher depositM = DEPOSIT_PATTERN.matcher(text);
        String textWithoutDeposit = text;
        if (depositM.find()) {
            depositAmount = parseMoneyExpression(depositM.group(1));
            textWithoutDeposit = text.substring(0, depositM.start()) + " " + text.substring(depositM.end());
        }

        long codAmount = extractCodAmount(textWithoutDeposit);
        boolean hasCodOrDeposit = codAmount > 0 || depositAmount > 0;

        String cargoType = detectCargoType(norm);
        String speed = detectSpeedType(norm);

        RouteResolution route = resolveOrderRoute(text, norm, provinces);
        List<ProvinceEntity> mentioned = route.mentionedProvinces();
        ProvinceEntity origin = route.origin();
        ProvinceEntity dest = route.dest();

        String receiverName = "Khách nhận hàng";
        boolean hasReceiverName = false;
        Matcher nameM = Pattern.compile(
                "(?i)(?:t[êe]n\\s*ng[ưu][ờo]i\\s*nh[ậa]n|ng[ưu][ờo]i\\s*nh[ậa]n|g[ửu]i\\s*cho|cho)\\s*(?:l[àa]|:)?\\s*((?:anh|ch[ịi]|b[ạa]n|c[ôo]|ch[úu]|em)?\\s*[\\p{L}]+(?:\\s+[\\p{L}]+){0,3})")
                .matcher(text);
        if (nameM.find()) {
            String candidate = nameM.group(1).replaceAll("(?i)\\b(?:s[đd]t|c[óo]|l[àa])\\b", "").trim();
            String normCand = normalize(candidate);
            if (candidate.length() >= 2
                    && !normCand.startsWith("co so")
                    && !normCand.startsWith("so dien")
                    && !normCand.startsWith("dia chi")
                    && !normCand.startsWith("hang hoa")) {
                receiverName = candidate;
                hasReceiverName = true;
            }
        }

        String receiverAddress = "Trung tâm " + dest.getName();
        boolean hasStreetAddress = false;
        String addrSource = text
                .replaceAll(PHONE_PATTERN.pattern(), " ")
                .replaceAll("(?i)\\d+(?:[.,]\\d+)?\\s*(?:kg|k[ií]|c[aâ]n|k[yý])\\b", " ");

        Matcher labeledAddrM = LABELED_ADDRESS_PATTERN.matcher(addrSource);
        if (labeledAddrM.find()) {
            String cand = cleanExtractedAddress(labeledAddrM.group(1));
            if (cand.length() >= 4) {
                receiverAddress = capitalizeFirst(cand);
                hasStreetAddress = true;
            }
        } else {
            String stripTail = addrSource
                    .replaceAll("(?i)(?:cod|thu\\s*h[ộo]|c[ọo]c)[\\s\\S]*$", " ")
                    .replaceAll("(?i)\\d+(?:[.,]\\d+)?\\s*(?:tr|tri[ệe]u|trieu)\\b(?:\\s*\\d+)?", " ");
            Matcher streetM = Pattern.compile(
                    "(?:\\b(?:v[àa]o|vao|[đd][ếe]n|den|t[ạa]i|tai)\\s+)?(\\d{1,5}(?:/\\d{1,4})?\\s+[^\\d,\\n;]{3,65}?)(?=\\s+(?:cho|ng[ưu][ờo]i\\s*nh[ậa]n|nguoi\\s*nhan|s[đd]t|sdt)\\b|$)",
                    Pattern.CASE_INSENSITIVE
            ).matcher(stripTail);
            if (streetM.find()) {
                String candidate = streetM.group(1).replaceAll("[,\\s]+$", "").trim();
                if (candidate.length() >= 6) {
                    receiverAddress = candidate;
                    hasStreetAddress = true;
                }
            }
        }

        boolean hasProvinceMention = !mentioned.isEmpty();
        boolean hasPhone = !phone.isBlank();
        boolean hasEnoughInfo = hasPhone || hasWeight || hasStreetAddress || hasReceiverName || hasCodOrDeposit || mentioned.size() >= 2;
        boolean sameProv = origin.getId().equals(dest.getId());
        String vehicleType = selectVehicleForOrder(
                weightKg, cargoType, sameProv, OrderService.estimateDistanceKm(origin, dest), speed);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("originProvinceId", origin.getId());
        result.put("originProvinceName", origin.getName());
        result.put("destProvinceId", dest.getId());
        result.put("destProvinceName", dest.getName());
        result.put("receiverName", receiverName);
        result.put("receiverPhone", phone.isBlank() ? "0987654321" : phone);
        result.put("receiverAddress", receiverAddress);
        result.put("actualWeightKg", weightKg);
        result.put("cargoType", cargoType);
        result.put("serviceSpeed", speed);
        result.put("vehicleType", vehicleType);
        result.put("codAmount", codAmount);
        result.put("depositAmount", depositAmount);
        result.put("hasProvinceMention", hasProvinceMention);
        result.put("provinceMentionCount", mentioned.size());
        result.put("hasPhone", hasPhone);
        result.put("hasWeight", hasWeight);
        result.put("hasStreetAddress", hasStreetAddress);
        result.put("hasReceiverName", hasReceiverName);
        result.put("hasEnoughInfo", hasEnoughInfo);
        return result;
    }

    public List<ProvinceEntity> detectMentionedProvinces(String text) {
        return ProvinceAliasMatcher.findMentionedProvincesOrdered(text, referenceCatalogService.getAllProvinces());
    }

    public String detectCargoType(String norm) {
        // Guard: "số điện thoại" is a contact-number label, NOT shipping smartphones (HIGH_VALUE)
        String safe = norm
                .replaceAll("\\b(?:so|sdt)\\s*dien\\s*thoai\\b", " ")
                .replaceAll("\\bdien\\s*thoai\\s*(?:lien\\s*he|nguoi\\s*nhan|khach)\\b", " ");
        if (safe.contains("de vo") || safe.contains("thuy tinh") || safe.contains("gom su") || safe.contains("my pham")) return "FRAGILE";
        if (safe.contains("dong lanh") || safe.contains("thuc pham") || safe.contains("hai san") || safe.contains("trai cay")
                || (safe.contains("hang lanh") || safe.contains("chuoi lanh"))) return "COLD_CHAIN";
        if (safe.contains("cong kenh") || safe.contains("qua kho") || safe.contains("noi that") || safe.contains("pallet")) return "BULKY";
        if (safe.contains("gia tri cao") || safe.contains("laptop") || safe.contains("macbook")
                || safe.contains("iphone") || safe.contains("dien thoai")) return "HIGH_VALUE";
        return "NORMAL";
    }

    public String detectSpeedType(String norm) {
        if (norm.contains("hoa toc") || norm.contains("giao gap") || norm.contains("sieu toc")) return "EXPRESS";
        if (norm.contains("tieu chuan") || norm.contains("goi chuan") || norm.contains("giao chuan")
                || norm.contains("gia hang chuan") || norm.contains("hang chuan")) return "STANDARD";
        if (norm.contains("tiet kiem") || norm.contains("gia re") || norm.contains("goi cham")) return "ECONOMY";
        if (norm.contains("nhanh")) return "FAST";
        return "STANDARD";
    }

    public static String selectVehicleForOrder(double weightKg, String cargoType) {
        return selectVehicleForOrder(weightKg, cargoType, false, 100.0, "STANDARD");
    }

    public static String selectVehicleForOrder(
            double weightKg,
            String cargoType,
            boolean sameProvince,
            double distanceKm,
            String serviceSpeed) {
        if (weightKg > 10_000) return "TRUCK_CONTAINER";
        if (weightKg > 2_000) return "TRUCK_5T";
        if (weightKg > 800) return "TRUCK_2T";
        if (!sameProvince
                || distanceKm > 20.0
                || "BULKY".equalsIgnoreCase(cargoType)
                || "COLD_CHAIN".equalsIgnoreCase(cargoType)
                || "ECONOMY".equalsIgnoreCase(serviceSpeed)
                || weightKg > 30) {
            return "VAN";
        }
        return "MOTORBIKE";
    }

    public Map<String, Object> getOperationsSummary(UserPrincipal caller) {
        if (caller == null || (!"ADMIN".equals(caller.getRole()) && !"OPERATIONS_STAFF".equals(caller.getRole()))) {
            return Map.of("authorized", false, "message", "Chỉ Admin hoặc Nhân viên Điều phối mới xem được báo cáo tổng hợp nội bộ.");
        }
        return dynamicRedisCacheService.getOrLoad(
                "ops:summary",
                Duration.ofSeconds(45),
                new TypeReference<>() {},
                () -> {
                    List<OrderEntity> orders = orderRepository.findAll();
                    long pendingCodCount = orders.stream()
                            .filter(o -> "DELIVERED".equals(o.getStatus()) && o.getCodAmount().signum() > 0 && o.getCodSettlementId() == null)
                            .count();
                    long failedCount = orders.stream().filter(o -> "DELIVERY_FAILED".equals(o.getStatus())).count();
                    long pendingDrivers = userRepository.findAllByRole("DRIVER").stream()
                            .filter(u -> "PENDING_APPROVAL".equals(u.getAccountStatus())).count();
                    long pendingStaff = userRepository.findAllByRole("OPERATIONS_STAFF").stream()
                            .filter(u -> "PENDING_APPROVAL".equals(u.getAccountStatus())).count();

                    return Map.of(
                            "authorized", true,
                            "totalOrders", orders.size(),
                            "pendingCodSettlementOrders", pendingCodCount,
                            "deliveryFailedOrders", failedCount,
                            "pendingDriverApprovals", pendingDrivers,
                            "pendingStaffApprovals", pendingStaff,
                            "cacheTelemetry", dynamicRedisCacheService.getTelemetry()
                    );
                }
        );
    }

    private record RouteResolution(ProvinceEntity origin, ProvinceEntity dest, List<ProvinceEntity> mentionedProvinces) {}

    private RouteResolution resolveOrderRoute(String text, String norm, List<ProvinceEntity> provinces) {
        ProvinceEntity defaultOrigin = provinces.stream().filter(p -> "prov-hn".equals(p.getId())).findFirst().orElse(provinces.get(0));
        ProvinceEntity defaultDest = provinces.stream().filter(p -> "prov-dn".equals(p.getId())).findFirst().orElse(provinces.get(1));
        ProvinceEntity hcm = provinces.stream().filter(p -> "prov-hcm".equals(p.getId())).findFirst().orElse(defaultDest);

        // 1. Prefer explicit directional clause ("từ A đến B", "tuyến A vào B") on the route line
        Matcher clauseM = ROUTE_CLAUSE_PATTERN.matcher(text);
        if (clauseM.find()) {
            List<ProvinceEntity> fromPart = ProvinceAliasMatcher.findMentionedProvincesOrdered(clauseM.group(1), provinces);
            List<ProvinceEntity> toPart = ProvinceAliasMatcher.findMentionedProvincesOrdered(clauseM.group(2), provinces);
            if (!fromPart.isEmpty() && !toPart.isEmpty()) {
                List<ProvinceEntity> combined = new ArrayList<>();
                combined.add(fromPart.get(0));
                if (!toPart.get(0).getId().equals(fromPart.get(0).getId())) {
                    combined.add(toPart.get(0));
                }
                return new RouteResolution(fromPart.get(0), toPart.get(0), combined);
            }
        }

        // 2. Fallback to ordered mentions across full text
        List<ProvinceEntity> mentioned = ProvinceAliasMatcher.findMentionedProvincesOrdered(text, provinces);
        if (mentioned.size() >= 2) {
            return new RouteResolution(mentioned.get(0), mentioned.get(mentioned.size() - 1), mentioned);
        }
        if (mentioned.size() == 1) {
            ProvinceEntity single = mentioned.get(0);
            boolean looksIntraCity = Pattern.compile("\\b(?:noi thanh|noi tinh|cung tinh)\\b").matcher(norm).find();
            if (looksIntraCity) {
                return new RouteResolution(single, single, mentioned);
            }
            boolean looksDestOnly = Pattern.compile("\\b(?:vao|den|toi|giao di|gui di|nhan o|nhan tai)\\b").matcher(norm).find()
                    && !Pattern.compile("\\b(?:tu|di tu|gui tu)\\b").matcher(norm).find();
            if (looksDestOnly) {
                ProvinceEntity origin = "prov-hn".equals(single.getId()) ? hcm : defaultOrigin;
                return new RouteResolution(origin, single, mentioned);
            }
            ProvinceEntity dest = "prov-dn".equals(single.getId()) ? hcm : defaultDest;
            return new RouteResolution(single, dest, mentioned);
        }
        return new RouteResolution(defaultOrigin, defaultDest, mentioned);
    }

    private long extractCodAmount(String text) {
        if (text == null || text.isBlank()) return 0L;
        Matcher explicitM = EXPLICIT_COD_PATTERN.matcher(text);
        if (explicitM.find()) {
            return parseMoneyExpression(explicitM.group(1));
        }
        Matcher trM = COD_TR_PATTERN.matcher(text);
        if (trM.find()) {
            return parseMoneyExpression(trM.group(0));
        }
        Matcher kM = COD_K_PATTERN.matcher(text);
        if (kM.find()) {
            double val = Double.parseDouble(kM.group(1).replace(',', '.'));
            String unit = kM.group(2) == null ? "" : kM.group(2).toLowerCase();
            if (unit.startsWith("k") || unit.startsWith("ng") || val < 10_000) {
                return Math.round(val * 1_000);
            }
            return Math.round(val);
        }
        Matcher fullM = FULL_MONEY_PATTERN.matcher(text);
        if (fullM.find()) {
            String digits = fullM.group(1).replace(".", "").replace(",", "");
            try {
                return Long.parseLong(digits);
            } catch (NumberFormatException ignored) {}
        }
        return 0L;
    }

    private long parseMoneyExpression(String expr) {
        if (expr == null || expr.isBlank()) return 0L;
        String clean = expr.trim();
        Matcher trM = COD_TR_PATTERN.matcher(clean);
        if (trM.find()) {
            double main = Double.parseDouble(trM.group(1).replace(',', '.'));
            long vnd = Math.round(main * 1_000_000);
            if (trM.group(2) != null) {
                String tail = trM.group(2);
                double frac = Double.parseDouble(tail) * Math.pow(10, 6 - tail.length());
                vnd += Math.round(frac);
            }
            return vnd;
        }
        Matcher kM = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(k|ngh[iì]n|ng[aà]n)\\b", Pattern.CASE_INSENSITIVE).matcher(clean);
        if (kM.find()) {
            return Math.round(Double.parseDouble(kM.group(1).replace(',', '.')) * 1_000);
        }
        Matcher fullM = FULL_MONEY_PATTERN.matcher(clean);
        if (fullM.find()) {
            return Long.parseLong(fullM.group(1).replace(".", "").replace(",", ""));
        }
        String digits = clean.replaceAll("[^0-9.,]", "").replace(",", ".");
        if (digits.isBlank()) return 0L;
        try {
            double v = Double.parseDouble(digits);
            return v < 1_000 ? Math.round(v * 1_000) : Math.round(v);
        } catch (NumberFormatException ex) {
            return 0L;
        }
    }

    private String cleanHubSearchKeyword(String query) {
        String s = normalize(query);
        for (String stop : HUB_SEARCH_STOPWORDS) {
            s = s.replaceAll("(?<![a-z0-9])" + Pattern.quote(stop) + "(?![a-z0-9])", " ");
        }
        return s.replaceAll("\\s+", " ").trim();
    }

    private String cleanExtractedAddress(String raw) {
        if (raw == null) return "";
        return raw
                .replaceAll("(?i)\\s+(?:cho|ng[ưu][ờo]i\\s*nh[ậa]n|s[đd]t|sdt)\\b[\\s\\S]*$", "")
                .replaceAll("^[\\s:,-]+|[\\s.,;:-]+$", "")
                .trim();
    }

    private String capitalizeFirst(String s) {
        if (s == null || s.isBlank()) return "";
        return Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    private static String normalize(String input) {
        return ProvinceAliasMatcher.normalize(input);
    }
}
