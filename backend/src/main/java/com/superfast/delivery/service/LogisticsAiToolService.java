package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.entity.HubEntity;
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
    private final OrderRepository orderRepository;
    private final ShipmentLegRepository legRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final UserRepository userRepository;

    public LogisticsAiToolService(
            ReferenceCatalogService referenceCatalogService,
            DynamicRedisCacheService dynamicRedisCacheService,
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository,
            UserRepository userRepository) {
        this.referenceCatalogService = referenceCatalogService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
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
        quote.put("cacheSource", "L1 Caffeine RAM");
        return quote;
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

        List<ProvinceEntity> mentioned = provinces.stream()
                .filter(p -> {
                    String pNorm = normalize(p.getName());
                    return norm.contains(pNorm)
                            || ("HN".equals(p.getCode()) && (norm.contains(" ha noi") || norm.startsWith("ha noi") || norm.contains(" hn")))
                            || ("HCM".equals(p.getCode()) && (norm.contains("sai gon") || norm.contains("hcm") || norm.contains("tp ho chi minh")))
                            || ("DN".equals(p.getCode()) && norm.contains("da nang"));
                })
                .toList();

        // Sort mentions by earliest appearance in string so origin comes before destination
        List<ProvinceEntity> ordered = mentioned.stream()
                .sorted((a, b) -> Integer.compare(indexInText(norm, a), indexInText(norm, b)))
                .toList();

        ProvinceEntity origin = ordered.isEmpty()
                ? provinces.stream().filter(p -> "prov-hn".equals(p.getId())).findFirst().orElse(provinces.get(0))
                : ordered.get(0);
        ProvinceEntity dest = ordered.size() >= 2
                ? ordered.get(ordered.size() - 1)
                : provinces.stream().filter(p -> "prov-dn".equals(p.getId())).findFirst().orElse(provinces.get(1));

        String receiverName = "Khách nhận hàng";
        Matcher nameM = Pattern.compile("(?:cho|nguoi nhan|gửi cho|gui cho)\\s+([\\p{L}]+(?:\\s+[\\p{L}]+){1,3})", Pattern.CASE_INSENSITIVE).matcher(text);
        if (nameM.find()) {
            receiverName = nameM.group(1).trim();
        }

        // Strip phone, weight, and COD tail before extracting street number so "3.5kg" never shadows "123 Lê Duẩn"
        String addrSource = text
                .replaceAll("0\\d{9}", " ")
                .replaceAll("(?i)\\d+(?:[.,]\\d+)?\\s*(?:kg|k[ií]|c[aâ]n)\\b", " ")
                .replaceAll("(?i)(?:cod|thu\\s*h[ộo])[\\s\\S]*$", " ")
                .replaceAll("(?i)\\d+(?:[.,]\\d+)?\\s*(?:tr|tri[ệe]u)\\b(?:\\s*\\d+)?", " ");

        String receiverAddress = "Trung tâm " + dest.getName();
        Matcher addrM = Pattern.compile(
                "(?:\\b(?:vào|vao|đến|den|tại|tai)\\s+|địa\\s*chỉ[:\\s]+)?(\\d{1,5}(?:/\\d{1,4})?\\s+[^\\d,\\n;]{3,65}?)(?=\\s+(?:cho|người\\s*nhận|nguoi\\s*nhan|sđt|sdt)\\b|$)",
                Pattern.CASE_INSENSITIVE
        ).matcher(addrSource);
        if (addrM.find()) {
            String candidate = addrM.group(1).replaceAll("[,\\s]+$", "").trim();
            if (candidate.length() >= 6) {
                receiverAddress = candidate;
            }
        }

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
        return result;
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

    private java.util.Optional<ProvinceEntity> findBestProvince(String input, List<ProvinceEntity> provinces) {
        String norm = normalize(input);
        if (norm.isBlank()) return java.util.Optional.empty();
        if (norm.equals("hn") || norm.contains("ha noi")) {
            return provinces.stream().filter(p -> "HN".equals(p.getCode())).findFirst();
        }
        if (norm.equals("hcm") || norm.contains("sai gon") || norm.contains("ho chi minh")) {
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
        String pn = normalize(p.getName());
        int idx = normText.indexOf(pn);
        if (idx >= 0) return idx;
        if ("HCM".equals(p.getCode())) {
            int s = normText.indexOf("sai gon");
            if (s >= 0) return s;
            int h = normText.indexOf("hcm");
            if (h >= 0) return h;
        }
        if ("HN".equals(p.getCode())) {
            int h = normText.indexOf(" hn");
            if (h >= 0) return h;
        }
        return Integer.MAX_VALUE;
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
