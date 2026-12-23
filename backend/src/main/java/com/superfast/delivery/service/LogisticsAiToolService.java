package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.NewsArticleEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;

import java.text.Normalizer;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Shared Logistics AI & MCP Tool Registry grounded directly in L1 RAM (Caffeine)
 * and L2 Redis (DynamicRedisCacheService) — guarantees fast, hallucination-free answers.
 */
@Service
public class LogisticsAiToolService {

    private static final Pattern WAYBILL_PATTERN = Pattern.compile("SFD-\\d{4}-\\d{4,6}", Pattern.CASE_INSENSITIVE);
    private static final Pattern PHONE_PATTERN = Pattern.compile("0\\d{9}");
    private static final Pattern WEIGHT_PATTERN = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(?:kg|kí|ki|cân)", Pattern.CASE_INSENSITIVE);
    private static final Pattern COD_TR_PATTERN = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(?:tr|triệu|trieu)(?:\\s*(\\d+))?", Pattern.CASE_INSENSITIVE);
    private static final Pattern COD_K_PATTERN = Pattern.compile("(?:cod|thu\\s*h[ộo]|ti[ềe]n\\s*h[àa]ng)\\D{0,10}(\\d+(?:[.,]\\d+)?)\\s*(k|nghìn|ngàn|vnđ|vnd|đ|d)?", Pattern.CASE_INSENSITIVE);
    private static final Pattern FULL_MONEY_PATTERN = Pattern.compile("(\\d{1,3}(?:[.,]\\d{3})+)(?:\\s*(?:đ|vnd|vnđ))?", Pattern.CASE_INSENSITIVE);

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
            case "track_waybill" -> trackWaybill(String.valueOf(args.getOrDefault("waybillCode", "")));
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
        Matcher m = WAYBILL_PATTERN.matcher(rawCode == null ? "" : rawCode);
        String code = m.find() ? m.group().toUpperCase() : (rawCode == null ? "" : rawCode.trim().toUpperCase());
        if (code.isBlank()) {
            return Map.of("found", false, "message", "Vui lòng cung cấp mã vận đơn hợp lệ (VD: SFD-2612-80005).");
        }
        return dynamicRedisCacheService.getOrLoad(
                "tracking:ai:" + code,
                Duration.ofSeconds(120),
                new TypeReference<>() {},
                () -> orderRepository.findByWaybillCodeIgnoreCase(code)
                        .<Map<String, Object>>map(ord -> {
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
                            out.put("totalShippingFeeVnd", ord.getTotalShippingFee());
                            out.put("codAmountVnd", ord.getCodAmount());
                            out.put("etaLabel", ord.getEtaLabel());
                            out.put("legCount", legs.size());
                            out.put("latestEvent", hist.isEmpty() ? "Đang xử lý" : hist.get(0).getTitle());
                            return out;
                        })
                        .orElseGet(() -> Map.of(
                                "found", false,
                                "waybillCode", code,
                                "message", "Không tìm thấy vận đơn mã " + code + " trên hệ thống."
                        ))
        );
    }

    public Map<String, Object> estimateShippingFee(
            String originInput,
            String destInput,
            double weightKg,
            String cargoType,
            String serviceSpeed) {
        List<ProvinceEntity> provinces = referenceCatalogService.getAllProvinces();
        ProvinceEntity origin = findBestProvince(originInput, provinces).orElse(provinces.get(0));
        ProvinceEntity dest = findBestProvince(destInput, provinces).orElse(provinces.stream()
                .filter(p -> "prov-dn".equals(p.getId())).findFirst().orElse(provinces.get(1)));

        double safeWeight = Math.max(0.5, weightKg);
        String zone = origin.getId().equals(dest.getId())
                ? "INTRA_PROVINCE"
                : origin.getRegion().equals(dest.getRegion()) ? "INTRA_REGION" : "INTER_REGION";

        long base = switch (zone) {
            case "INTRA_PROVINCE" -> 22_000L;
            case "INTRA_REGION" -> 42_000L;
            default -> 65_000L;
        };
        double speedMul = switch (serviceSpeed.toUpperCase()) {
            case "EXPRESS" -> 1.8;
            case "FAST" -> 1.3;
            case "ECONOMY" -> 0.8;
            default -> 1.0;
        };
        long cargoExtra = switch (cargoType.toUpperCase()) {
            case "FRAGILE" -> 20_000L;
            case "COLD_CHAIN" -> 55_000L;
            case "BULKY" -> 80_000L;
            case "HIGH_VALUE" -> 35_000L;
            default -> 0L;
        };
        long subtotal = Math.round((base + Math.max(0, safeWeight - 2.0) * 8_500.0) * speedMul) + cargoExtra;
        long totalFee = Math.round(subtotal * 1.05); // +5% fuel surcharge
        String suggestedVehicle = ("BULKY".equalsIgnoreCase(cargoType) || safeWeight > 50)
                ? (safeWeight > 800 ? "TRUCK_2T" : "VAN")
                : (safeWeight <= 10 ? "MOTORBIKE" : "VAN");

        Map<String, Object> quote = new LinkedHashMap<>();
        quote.put("originProvince", origin.getName());
        quote.put("originProvinceId", origin.getId());
        quote.put("destProvince", dest.getName());
        quote.put("destProvinceId", dest.getId());
        quote.put("zoneType", zone);
        quote.put("weightKg", safeWeight);
        quote.put("cargoType", cargoType.toUpperCase());
        quote.put("serviceSpeed", serviceSpeed.toUpperCase());
        quote.put("suggestedVehicle", suggestedVehicle);
        quote.put("estimatedFeeVnd", totalFee);
        quote.put("etaLabel", "EXPRESS".equalsIgnoreCase(serviceSpeed) ? "12–24 giờ" : "2–3 ngày");
        quote.put("speedComparisons", Map.of(
                "EXPRESS", Math.round((Math.round((base + Math.max(0, safeWeight - 2.0) * 8_500.0) * 1.8) + cargoExtra) * 1.05),
                "FAST", Math.round((Math.round((base + Math.max(0, safeWeight - 2.0) * 8_500.0) * 1.3) + cargoExtra) * 1.05),
                "STANDARD", Math.round((Math.round((base + Math.max(0, safeWeight - 2.0) * 8_500.0) * 1.0) + cargoExtra) * 1.05),
                "ECONOMY", Math.round((Math.round((base + Math.max(0, safeWeight - 2.0) * 8_500.0) * 0.8) + cargoExtra) * 1.05)
        ));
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
                ? Math.round(((lengthCm * widthCm * heightCm) / 4000.0) * 100.0) / 100.0
                : 0.0;
        double chargeableW = Math.max(safeW, volumetricW);
        boolean motorbikeBlocked = "BULKY".equals(cargo) || chargeableW > 50 || lengthCm > 80;

        String recommendedVehicle = motorbikeBlocked
                ? (chargeableW > 5000 ? "TRUCK_CONTAINER" : chargeableW > 2000 ? "TRUCK_5T" : chargeableW > 800 ? "TRUCK_2T" : "VAN")
                : (chargeableW <= 30 ? "MOTORBIKE" : "VAN");

        String packagingGuide = switch (cargo) {
            case "FRAGILE" -> "Hàng dễ vỡ (FRAGILE): Quấn xốp nổ tối thiểu 2–3 lớp quanh từng món, lót mút góc, dùng thùng carton 5 lớp và dán tem 'HÀNG DỄ VỠ - XIN NHẸ TAY'. Hạn chế ghép xe máy đường dài, ưu tiên Van/Tải 2T.";
            case "COLD_CHAIN" -> "Hàng đông lạnh/thực phẩm (COLD_CHAIN): Dùng thùng xốp giữ nhiệt kín kèm đá gel khô, niêm phong chống rò rỉ và ưu tiên gói Hỏa tốc/Nhanh.";
            case "BULKY" -> "Hàng cồng kềnh (BULKY): Bắt buộc chặn Xe máy tự động; tính khối lượng quy đổi (D×R×C)/4000 và điều phối tối thiểu từ Xe Van hoặc Tải 2T trở lên.";
            case "HIGH_VALUE" -> "Hàng giá trị cao (HIGH_VALUE): Bắt buộc nhập giá trị khai báo > 0 để kích hoạt bảo hiểm hàng hóa (0,5% phần giá trị > 3 triệu đồng), niêm phong seal + đối chiếu e-POD ảnh & GPS.";
            default -> "Hàng thông thường (NORMAL): Đóng thùng carton vừa kích thước để tối ưu trọng lượng quy đổi và gia cố băng keo chữ H ở các mép thùng.";
        };

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("actualWeightKg", safeW);
        out.put("volumetricWeightKg", volumetricW);
        out.put("chargeableWeightKg", chargeableW);
        out.put("volumetricFormula", "(Dài × Rộng × Cao) / 4000");
        out.put("cargoType", cargo);
        out.put("motorbikeBlocked", motorbikeBlocked);
        out.put("recommendedVehicle", recommendedVehicle);
        out.put("packagingGuide", packagingGuide);
        out.put("fleetSpecs", List.of(
                "MOTORBIKE (≤50kg): Chặng nội thành nhỏ gọn; tự động chặn hàng BULKY / >50kg / >80cm.",
                "VAN (≤800kg • 5 m³): Giao nội đô giờ cấm tải linh hoạt, phù hợp hàng dễ vỡ/Shop TMĐT.",
                "TRUCK_2T (≤2.000kg • 10 m³): Trung chuyển tỉnh lân cận & gom hàng bưu cục.",
                "TRUCK_5T (5–10 tấn • 22 m³): Đường dài cao tốc Bắc – Nam (CT01).",
                "TRUCK_CONTAINER (≤28 tấn • 65 m³): Thuê nguyên chuyến FTL, hàng công nghiệp/pallet số lượng lớn."
        ));
        return out;
    }

    public Map<String, Object> getPlatformPoliciesAndGuides(String topic) {
        String t = normalize(topic);
        List<String> guides = new java.util.ArrayList<>();
        if (t.isBlank() || t.contains("hang") || t.contains("chiet khau") || t.contains("uu dai") || t.contains("shop") || t.contains("b2b")) {
            guides.add("Hạng Khách hàng: INDIVIDUAL Cá nhân (0%), SHOP TMĐT (chiết khấu 8% tự động), ENTERPRISE B2B (chiết khấu 15% + hạn mức công nợ MONTHLY_DEBT thanh toán theo kỳ qua VNPay/MoMo HMAC-SHA512).");
        }
        if (t.isBlank() || t.contains("cod") || t.contains("doi soat") || t.contains("bao hiem") || t.contains("phi") || t.contains("shop") || t.contains("chinh sach")) {
            guides.add("COD & Bảo hiểm: Thu hộ COD tối đa 100.000.000đ/đơn (phí thu hộ 1%). Tiền COD sau khi phát thành công (DELIVERED) được chốt phiên và chuyển khoản ngân hàng minh bạch; hàng khai giá > 3 triệu áp dụng bảo hiểm 0,5%.");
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
            guides.add("Chính sách tổng quát: Super Fast Delivery hỗ trợ 63 Tỉnh/TP, 4 gói tốc độ (Hỏa tốc 12–24h, Nhanh, Chuẩn, Tiết kiệm), 3 mô hình tính cước (ZONE_WEIGHT, DISTANCE_TIER, TRUCK_CHARTER) và theo dõi e-POD theo thời gian thực. Hotline: 0368318206.");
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
        String normQ = normalize(query);
        List<HubEntity> allHubs = referenceCatalogService.getAllHubs();
        List<Map<String, Object>> matches = allHubs.stream()
                .filter(h -> normQ.isBlank()
                        || normalize(h.getName()).contains(normQ)
                        || normalize(h.getProvinceName()).contains(normQ)
                        || normalize(h.getAddress()).contains(normQ)
                        || normalize(h.getHubCode()).contains(normQ))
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
            phone = phoneM.group();
        }

        double weightKg = 2.0;
        Matcher weightM = WEIGHT_PATTERN.matcher(text);
        if (weightM.find()) {
            try {
                weightKg = Double.parseDouble(weightM.group(1).replace(',', '.'));
            } catch (NumberFormatException ignored) {}
        }

        long codAmount = 0L;
        Matcher trM = COD_TR_PATTERN.matcher(text);
        if (trM.find()) {
            double main = Double.parseDouble(trM.group(1).replace(',', '.'));
            codAmount = Math.round(main * 1_000_000);
            if (trM.group(2) != null) {
                String tail = trM.group(2);
                double frac = Double.parseDouble(tail) * Math.pow(10, 6 - tail.length());
                codAmount += Math.round(frac);
            }
        } else {
            Matcher kM = COD_K_PATTERN.matcher(text);
            if (kM.find()) {
                double val = Double.parseDouble(kM.group(1).replace(',', '.'));
                String unit = kM.group(2) == null ? "" : kM.group(2).toLowerCase();
                if (unit.startsWith("k") || unit.startsWith("ng")) {
                    codAmount = Math.round(val * 1_000);
                } else if (val < 10_000) {
                    codAmount = Math.round(val * 1_000);
                } else {
                    codAmount = Math.round(val);
                }
            } else {
                Matcher fullM = FULL_MONEY_PATTERN.matcher(text);
                if (fullM.find()) {
                    String digits = fullM.group(1).replace(".", "").replace(",", "");
                    codAmount = Long.parseLong(digits);
                }
            }
        }

        String cargoType = "NORMAL";
        if (norm.contains("de vo") || norm.contains("thuy tinh") || norm.contains("gom")) cargoType = "FRAGILE";
        else if (norm.contains("lanh") || norm.contains("thuc pham")) cargoType = "COLD_CHAIN";
        else if (norm.contains("cong kenh") || norm.contains("qua kho")) cargoType = "BULKY";
        else if (norm.contains("gia tri cao") || norm.contains("dien thoai") || norm.contains("laptop")) cargoType = "HIGH_VALUE";

        String speed = "STANDARD";
        if (norm.contains("hoa toc") || norm.contains("gap")) speed = "EXPRESS";
        else if (norm.contains("nhanh")) speed = "FAST";
        else if (norm.contains("tiet kiem") || norm.contains("cham")) speed = "ECONOMY";

        List<ProvinceEntity> mentioned = findMentionedProvincesOrdered(norm, provinces);

        boolean hasProvinceMention = !mentioned.isEmpty();
        boolean hasPhone = !phone.isBlank();
        boolean hasWeight = weightM.reset(text).find();

        ProvinceEntity origin = mentioned.isEmpty()
                ? provinces.stream().filter(p -> "prov-hn".equals(p.getId())).findFirst().orElse(provinces.get(0))
                : mentioned.get(0);
        ProvinceEntity dest = mentioned.size() >= 2
                ? mentioned.get(mentioned.size() - 1)
                : (!mentioned.isEmpty() && "prov-dn".equals(mentioned.get(0).getId()))
                    ? provinces.stream().filter(p -> "prov-hcm".equals(p.getId())).findFirst().orElse(provinces.get(1))
                    : provinces.stream().filter(p -> "prov-dn".equals(p.getId())).findFirst().orElse(provinces.get(1));

        String receiverName = "Khách nhận hàng";
        Matcher nameM = Pattern.compile("(?:cho|nguoi nhan|gửi cho|gui cho)\\s+([\\p{L}]+(?:\\s+[\\p{L}]+){1,3})", Pattern.CASE_INSENSITIVE).matcher(text);
        boolean hasReceiverName = false;
        if (nameM.find()) {
            receiverName = nameM.group(1).trim();
            hasReceiverName = true;
        }

        // Strip phone, weight, and COD tail before extracting street number so "3.5kg" never shadows street addresses
        String addrSource = text
                .replaceAll("0\\d{9}", " ")
                .replaceAll("(?i)\\d+(?:[.,]\\d+)?\\s*(?:kg|k[ií]|c[aâ]n)\\b", " ")
                .replaceAll("(?i)(?:cod|thu\\s*h[ộo])[\\s\\S]*$", " ")
                .replaceAll("(?i)\\d+(?:[.,]\\d+)?\\s*(?:tr|tri[ệe]u)\\b(?:\\s*\\d+)?", " ");

        String receiverAddress = "Trung tâm " + dest.getName();
        boolean hasStreetAddress = false;
        Matcher addrM = Pattern.compile(
                "(?:\\b(?:vào|vao|đến|den|tại|tai)\\s+|địa\\s*chỉ[:\\s]+)?(\\d{1,5}(?:/\\d{1,4})?\\s+[^\\d,\\n;]{3,65}?)(?=\\s+(?:cho|người\\s*nhận|nguoi\\s*nhan|sđt|sdt)\\b|$)",
                Pattern.CASE_INSENSITIVE
        ).matcher(addrSource);
        if (addrM.find()) {
            String candidate = addrM.group(1).replaceAll("[,\\s]+$", "").trim();
            if (candidate.length() >= 6) {
                receiverAddress = candidate;
                hasStreetAddress = true;
            }
        }

        boolean hasEnoughInfo = hasProvinceMention || hasPhone || hasWeight || hasStreetAddress || hasReceiverName;

        String vehicleType = ("BULKY".equals(cargoType) || weightKg > 50)
                ? (weightKg > 800 ? "TRUCK_2T" : "VAN")
                : "TRUCK_2T";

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
        result.put("hasProvinceMention", hasProvinceMention);
        result.put("provinceMentionCount", mentioned.size());
        result.put("hasPhone", hasPhone);
        result.put("hasWeight", hasWeight);
        result.put("hasStreetAddress", hasStreetAddress);
        result.put("hasEnoughInfo", hasEnoughInfo);
        return result;
    }

    public List<ProvinceEntity> detectMentionedProvinces(String text) {
        return findMentionedProvincesOrdered(normalize(text), referenceCatalogService.getAllProvinces());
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

    private List<ProvinceEntity> findMentionedProvincesOrdered(String norm, List<ProvinceEntity> provinces) {
        if (norm == null || norm.isBlank()) return List.of();
        return provinces.stream()
                .map(p -> Map.entry(p, indexInText(norm, p)))
                .filter(e -> e.getValue() < Integer.MAX_VALUE)
                .sorted(Map.Entry.comparingByValue())
                .map(Map.Entry::getKey)
                .toList();
    }

    private java.util.Optional<ProvinceEntity> findBestProvince(String input, List<ProvinceEntity> provinces) {
        String norm = normalize(input);
        if (norm.isBlank()) return java.util.Optional.empty();
        if (norm.equals("hn") || norm.contains("ha noi")) {
            return provinces.stream().filter(p -> "HN".equals(p.getCode())).findFirst();
        }
        if (norm.equals("hcm") || norm.equals("tphcm") || norm.contains("sai gon") || norm.contains("ho chi minh")) {
            return provinces.stream().filter(p -> "HCM".equals(p.getCode())).findFirst();
        }
        if (norm.equals("dn") || norm.contains("da nang")) {
            return provinces.stream().filter(p -> "DN".equals(p.getCode())).findFirst();
        }
        return provinces.stream()
                .filter(p -> {
                    String pn = normalize(p.getName());
                    return pn.equals(norm) || pn.contains(norm) || norm.contains(pn);
                })
                .findFirst();
    }

    private int indexInText(String normText, ProvinceEntity p) {
        if (normText == null || normText.isBlank()) return Integer.MAX_VALUE;
        int best = Integer.MAX_VALUE;
        String pn = normalize(p.getName());
        int idx = normText.indexOf(pn);
        if (idx >= 0) best = Math.min(best, idx);

        if ("HCM".equals(p.getCode())) {
            for (String alias : List.of("tp ho chi minh", "tp. ho chi minh", "ho chi minh", "sai gon", "tphcm")) {
                int i = normText.indexOf(alias);
                if (i >= 0) best = Math.min(best, i);
            }
            int hcm = matchWordIndex(normText, "hcm");
            if (hcm >= 0) best = Math.min(best, hcm);
        } else if ("HN".equals(p.getCode())) {
            int hn = matchWordIndex(normText, "ha noi");
            if (hn >= 0) best = Math.min(best, hn);
            int abbr = matchWordIndex(normText, "hn");
            if (abbr >= 0) best = Math.min(best, abbr);
        } else if ("DN".equals(p.getCode())) {
            int dn = matchWordIndex(normText, "da nang");
            if (dn >= 0) best = Math.min(best, dn);
        } else if ("HP".equals(p.getCode())) {
            int hp = matchWordIndex(normText, "hai phong");
            if (hp >= 0) best = Math.min(best, hp);
        } else if ("CT".equals(p.getCode())) {
            int ct = matchWordIndex(normText, "can tho");
            if (ct >= 0) best = Math.min(best, ct);
        } else if ("TTH".equals(p.getCode())) {
            int hue = matchWordIndex(normText, "hue");
            if (hue >= 0) best = Math.min(best, hue);
        } else if ("BRVT".equals(p.getCode())) {
            int vt = matchWordIndex(normText, "vung tau");
            if (vt >= 0) best = Math.min(best, vt);
        }
        return best;
    }

    private int matchWordIndex(String text, String phrase) {
        Matcher m = Pattern.compile("(?<![a-z0-9])" + Pattern.quote(phrase) + "(?![a-z0-9])").matcher(text);
        return m.find() ? m.start() : -1;
    }

    private static String normalize(String input) {
        if (input == null) return "";
        return Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'd')
                .toLowerCase()
                .trim();
    }
}
