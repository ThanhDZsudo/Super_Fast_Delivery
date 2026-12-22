package com.superfast.delivery.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.dto.AiDtos;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.text.Normalizer;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * AI Logistics Copilot combining live Gemini API (when Super Admin configures key)
 * with zero-hallucination L1 RAM / L2 Redis tool grounding and offline Vietnamese NLP fallback.
 */
@Service
public class AiChatbotService {

    private static final Pattern WAYBILL_PATTERN = Pattern.compile("SFD-\\d{4}-\\d{4,6}", Pattern.CASE_INSENSITIVE);
    private static final Pattern WEIGHT_PATTERN = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(?:kg|kí|cân)", Pattern.CASE_INSENSITIVE);

    private final AiVaultService aiVaultService;
    private final LogisticsAiToolService toolService;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public AiChatbotService(
            AiVaultService aiVaultService,
            LogisticsAiToolService toolService,
            ObjectMapper objectMapper) {
        this.aiVaultService = aiVaultService;
        this.toolService = toolService;
        this.objectMapper = objectMapper;
    }

    public AiDtos.AiChatResponse chat(AiDtos.AiChatRequest req, UserPrincipal caller) {
        AiDtos.AiConfigStatusDto cfg = aiVaultService.getPublicOrAdminStatus();
        if (!cfg.chatbotEnabled()) {
            return new AiDtos.AiChatResponse(
                    "Trợ lý AI Chatbot hiện đang được Admin tổng tạm tắt trong cấu hình hệ thống.",
                    "DISABLED",
                    List.of(),
                    null,
                    List.of()
            );
        }

        String message = req.message().trim();
        String norm = normalize(message);
        List<String> toolsInvoked = new ArrayList<>();
        StringBuilder contextBlock = new StringBuilder();
        Map<String, Object> extractedOrder = null;
        Map<String, Object> trackRes = null;
        Map<String, Object> quoteRes = null;
        Map<String, Object> hubsRes = null;
        Map<String, Object> opsRes = null;

        // 1. Waybill Tracking tool (Redis L2)
        Matcher wm = WAYBILL_PATTERN.matcher(message);
        if (wm.find()) {
            toolsInvoked.add("track_waybill (Redis L2)");
            trackRes = toolService.trackWaybill(wm.group());
            contextBlock.append("KẾT QUẢ TRA CỨU VẬN ĐƠN: ").append(toJsonSafe(trackRes)).append("\n");
        }

        // 2. Smart Order Extraction tool (RAM 63 Provinces)
        if (norm.contains("tao don") || norm.contains("gui hang") || norm.contains("giao ") || norm.contains("tach don")
                || norm.contains("09") || norm.contains("03") || norm.contains("08") || norm.contains("07")) {
            toolsInvoked.add("parse_order_from_text (RAM 63 Tỉnh)");
            extractedOrder = toolService.parseOrderFromText(message);
            contextBlock.append("ĐƠN HÀNG BÓC TÁCH: ").append(toJsonSafe(extractedOrder)).append("\n");
        }

        // 3. Pricing Quote tool (RAM Cache)
        if (norm.contains("cuoc") || norm.contains("gia") || norm.contains("bao nhieu") || norm.contains("uoc tinh")) {
            toolsInvoked.add("estimate_shipping_fee (RAM Cache)");
            Map<String, Object> parsed = extractedOrder != null ? extractedOrder : toolService.parseOrderFromText(message);
            double w = 2.0;
            Matcher wtM = WEIGHT_PATTERN.matcher(message);
            if (wtM.find()) {
                try {
                    w = Double.parseDouble(wtM.group(1).replace(',', '.'));
                } catch (NumberFormatException ignored) {}
            }
            quoteRes = toolService.estimateShippingFee(
                    String.valueOf(parsed.getOrDefault("originProvinceName", "Hà Nội")),
                    String.valueOf(parsed.getOrDefault("destProvinceName", "Đà Nẵng")),
                    w,
                    String.valueOf(parsed.getOrDefault("cargoType", "NORMAL")),
                    String.valueOf(parsed.getOrDefault("serviceSpeed", "STANDARD"))
            );
            contextBlock.append("BÁO GIÁ ĐƯỜNG BỘ: ").append(toJsonSafe(quoteRes)).append("\n");
        }

        // 4. Hub Search tool (RAM Cache)
        if (norm.contains("buu cuc") || norm.contains("kho ") || norm.contains("tram")) {
            toolsInvoked.add("search_hubs (RAM Cache)");
            String keyword = norm.replace("tim", "").replace("buu cuc", "").replace("kho", "").replace("o ", "").trim();
            hubsRes = toolService.searchHubs(keyword.isBlank() ? "Hà Nội" : keyword);
            contextBlock.append("BƯU CỤC TÌM THẤY: ").append(toJsonSafe(hubsRes)).append("\n");
        }

        // 5. Internal Operations Summary tool (Redis L2, Staff/Admin only)
        if (caller != null && ("ADMIN".equals(caller.getRole()) || "OPERATIONS_STAFF".equals(caller.getRole()))
                && (norm.contains("bao cao") || norm.contains("thong ke") || norm.contains("cod")
                || norm.contains("duyet") || norm.contains("cache") || norm.contains("tong quan"))) {
            toolsInvoked.add("get_operations_summary (Redis L2)");
            opsRes = toolService.getOperationsSummary(caller);
            contextBlock.append("TỔNG QUAN VẬN HÀNH: ").append(toJsonSafe(opsRes)).append("\n");
        }

        String apiKey = aiVaultService.getDecryptedApiKey();
        if (!apiKey.isBlank()) {
            String geminiReply = callGemini(apiKey, cfg.modelName(), message, contextBlock.toString(), caller);
            if (geminiReply != null && !geminiReply.isBlank()) {
                return new AiDtos.AiChatResponse(
                        geminiReply,
                        "GEMINI (" + cfg.modelName() + ")",
                        toolsInvoked,
                        extractedOrder,
                        defaultSuggestions(caller)
                );
            }
        }

        // Offline / No-Key Smart Grounded Vietnamese Response
        String fallbackReply = buildLocalGroundedReply(extractedOrder, trackRes, quoteRes, hubsRes, opsRes, toolsInvoked, caller);
        return new AiDtos.AiChatResponse(
                fallbackReply,
                "SMART_NLP_LOCAL",
                toolsInvoked,
                extractedOrder,
                defaultSuggestions(caller)
        );
    }

    private String callGemini(
            String apiKey,
            String modelName,
            String userMessage,
            String toolContext,
            UserPrincipal caller) {
        try {
            String systemPrompt = """
                    Bạn là Trợ lý AI chính thức của nền tảng vận tải đường bộ Super Fast Delivery (63 Tỉnh/TP Việt Nam).
                    Trả lời ngắn gọn, súc tích, thân thiện bằng tiếng Việt có dấu.
                    CHỈ sử dụng số liệu thực tế từ DỮ LIỆU HỆ THỐNG (RAM/Redis) dưới đây, không bịa mã vận đơn hay giá cước.
                    Nếu chưa có API tool match, hướng dẫn người dùng tra cứu mã SFD-2612-XXXXX hoặc nhập tuyến tỉnh/kg.
                    Vai trò hiện tại của người hỏi: %s
                    DỮ LIỆU HỆ THỐNG:
                    %s
                    """.formatted(caller != null ? caller.getRole() : "PUBLIC_GUEST", toolContext);

            String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                    + modelName + ":generateContent?key=" + apiKey;

            String payload = objectMapper.writeValueAsString(Map.of(
                    "systemInstruction", Map.of("parts", List.of(Map.of("text", systemPrompt))),
                    "contents", List.of(Map.of("role", "user", "parts", List.of(Map.of("text", userMessage)))),
                    "generationConfig", Map.of("temperature", 0.3, "maxOutputTokens", 512)
            ));

            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(15))
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 200 && res.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(res.body());
                JsonNode textNode = root.path("candidates").path(0).path("content").path("parts").path(0).path("text");
                if (!textNode.isMissingNode() && !textNode.asText().isBlank()) {
                    return textNode.asText().trim();
                }
            }
        } catch (Exception ignored) {
            // Fall through cleanly to grounded local NLP response
        }
        return null;
    }

    private String buildLocalGroundedReply(
            Map<String, Object> extractedOrder,
            Map<String, Object> trackRes,
            Map<String, Object> quoteRes,
            Map<String, Object> hubsRes,
            Map<String, Object> opsRes,
            List<String> toolsInvoked,
            UserPrincipal caller) {
        if (toolsInvoked.isEmpty()) {
            return "Mình là Trợ lý AI Super Fast Delivery (đang chạy Smart NLP trên dữ liệu RAM & Redis cục bộ; Admin tổng có thể dán Gemini API Key tại /admin/ai-settings để nâng cấp LLM).\n\n"
                    + "Bạn có thể hỏi mình:\n"
                    + "• \"Tra đơn SFD-2612-80005\"\n"
                    + "• \"Ước tính cước Hà Nội đi Đà Nẵng 5kg hàng dễ vỡ\"\n"
                    + "• \"Tìm bưu cục ở TP. Hồ Chí Minh\"\n"
                    + "• \"Giao gấp 3kg dễ vỡ từ Hà Nội vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2\"";
        }
        StringBuilder sb = new StringBuilder();
        if (extractedOrder != null) {
            sb.append("📝 Đã bóc tách thông tin vận đơn đường bộ:\n")
                    .append("• Tuyến: ").append(extractedOrder.get("originProvinceName")).append(" → ").append(extractedOrder.get("destProvinceName")).append("\n")
                    .append("• Người nhận: ").append(extractedOrder.get("receiverName")).append(" (").append(extractedOrder.get("receiverPhone")).append(")\n")
                    .append("• Địa chỉ: ").append(extractedOrder.get("receiverAddress")).append("\n")
                    .append("• Hàng hóa: ").append(extractedOrder.get("actualWeightKg")).append(" kg • ").append(extractedOrder.get("cargoType"))
                    .append(" • Tốc độ: ").append(extractedOrder.get("serviceSpeed"))
                    .append(" • COD: ").append(formatVndNumber(extractedOrder.get("codAmount"))).append("\n\n");
        }
        if (trackRes != null) {
            boolean found = Boolean.TRUE.equals(trackRes.get("found"));
            if (found) {
                sb.append("📦 Vận đơn ").append(trackRes.get("waybillCode")).append(" (Redis L2 Cache):\n")
                        .append("• Tuyến: ").append(trackRes.get("route")).append(" | Xe: ").append(trackRes.get("vehicleType"))
                        .append(" | Tốc độ: ").append(trackRes.get("serviceSpeed")).append("\n")
                        .append("• Trạng thái: ").append(trackRes.get("status")).append(" | ETA: ").append(trackRes.get("etaLabel")).append("\n")
                        .append("• Phí vận chuyển: ").append(formatVndNumber(trackRes.get("totalShippingFeeVnd")))
                        .append(" | Thu hộ COD: ").append(formatVndNumber(trackRes.get("codAmountVnd"))).append("\n")
                        .append("• Sự kiện mới nhất: ").append(trackRes.get("latestEvent")).append("\n\n");
            } else {
                sb.append("📦 ").append(trackRes.getOrDefault("message", "Không tìm thấy vận đơn."))
                        .append(" Gợi ý thử mã SFD-2612-80005.\n\n");
            }
        }
        if (quoteRes != null) {
            sb.append("💰 Báo giá ước tính (L1 Caffeine RAM):\n")
                    .append("• Tuyến: ").append(quoteRes.get("originProvince")).append(" → ").append(quoteRes.get("destProvince"))
                    .append(" (").append(quoteRes.get("zoneType")).append(")\n")
                    .append("• Kiện hàng: ").append(quoteRes.get("weightKg")).append(" kg • ").append(quoteRes.get("cargoType"))
                    .append(" • Tốc độ: ").append(quoteRes.get("serviceSpeed")).append(" • Xe gợi ý: ").append(quoteRes.get("suggestedVehicle")).append("\n")
                    .append("• Tổng cước dự kiến: ").append(formatVndNumber(quoteRes.get("estimatedFeeVnd")))
                    .append(" (ETA: ").append(quoteRes.get("etaLabel")).append(")\n\n");
        }
        if (hubsRes != null) {
            Object hubsObj = hubsRes.get("hubs");
            sb.append("🏢 Bưu cục tìm thấy (L1 RAM - ").append(hubsRes.get("totalMatched")).append(" điểm phù hợp):\n");
            if (hubsObj instanceof List<?> list && !list.isEmpty()) {
                for (Object item : list) {
                    if (item instanceof Map<?, ?> h) {
                        sb.append("• [").append(h.get("hubCode")).append("] ").append(h.get("name"))
                                .append(" — ").append(h.get("address")).append(" (").append(h.get("workingHours")).append(")\n");
                    }
                }
            } else {
                sb.append("• Chưa có bưu cục khớp từ khóa này.\n");
            }
            sb.append("\n");
        }
        if (opsRes != null) {
            sb.append("📊 Tổng quan vận hành (").append(caller != null ? caller.getRole() : "ADMIN").append(" • Redis L2):\n")
                    .append("• Tổng vận đơn: ").append(opsRes.get("totalOrders"))
                    .append(" | Chờ đối soát COD: ").append(opsRes.get("pendingCodSettlementOrders")).append(" đơn\n")
                    .append("• Chờ duyệt Tài xế/NV: ").append(opsRes.get("pendingApprovals"))
                    .append(" | Kho/Tỉnh RAM: ").append(opsRes.get("ramCachedHubs")).append(" bưu cục / ").append(opsRes.get("ramCachedProvinces")).append(" tỉnh\n\n");
        }
        return sb.toString().trim();
    }

    private String formatVndNumber(Object val) {
        if (val instanceof Number n) {
            return String.format("%,d ₫", Math.round(n.doubleValue())).replace(',', '.');
        }
        return String.valueOf(val) + " ₫";
    }

    private List<String> defaultSuggestions(UserPrincipal caller) {
        if (caller != null && ("ADMIN".equals(caller.getRole()) || "OPERATIONS_STAFF".equals(caller.getRole()))) {
            return List.of(
                    "Tổng quan vận hành & Cache RAM/Redis",
                    "Tra đơn SFD-2612-80005",
                    "Tìm bưu cục Đà Nẵng"
            );
        }
        return List.of(
                "Tra đơn SFD-2612-80005",
                "Ước tính cước Hà Nội đi Đà Nẵng 5kg",
                "Tạo đơn giao gấp 3kg vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2"
        );
    }

    private String toJsonSafe(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception ex) {
            return String.valueOf(obj);
        }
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
