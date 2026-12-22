package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.dto.AiDtos;
import com.superfast.delivery.entity.AiChatMessageEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.AiChatMessageRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.text.Normalizer;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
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
    private final AiChatMessageRepository chatMessageRepository;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public AiChatbotService(
            AiVaultService aiVaultService,
            LogisticsAiToolService toolService,
            AiChatMessageRepository chatMessageRepository,
            ObjectMapper objectMapper) {
        this.aiVaultService = aiVaultService;
        this.toolService = toolService;
        this.chatMessageRepository = chatMessageRepository;
        this.objectMapper = objectMapper;
    }

    public List<AiDtos.AiChatMessageDto> listHistory(UserPrincipal caller, String sessionId) {
        String key = resolveSessionKey(caller, sessionId);
        return chatMessageRepository.findBySessionKeyOrderByCreatedAtAsc(key).stream()
                .map(this::toMessageDto)
                .toList();
    }

    @Transactional
    public void clearHistory(UserPrincipal caller, String sessionId) {
        String key = resolveSessionKey(caller, sessionId);
        chatMessageRepository.deleteBySessionKey(key);
    }

    @Transactional
    public AiDtos.AiChatResponse chat(AiDtos.AiChatRequest req, UserPrincipal caller, String dynamicApiKey) {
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

        String sessionKey = resolveSessionKey(caller, req.sessionId());
        String message = req.message().trim();
        List<AiDtos.AiChatTurn> historyTurns = resolveHistoryTurns(req.history(), sessionKey);
        String norm = normalize(message);
        List<String> toolsInvoked = new ArrayList<>();
        StringBuilder contextBlock = new StringBuilder();
        Map<String, Object> extractedOrder = null;
        Map<String, Object> trackRes = null;
        Map<String, Object> quoteRes = null;
        Map<String, Object> hubsRes = null;
        Map<String, Object> opsRes = null;
        Map<String, Object> vehiclePkgRes = null;
        Map<String, Object> policyRes = null;
        Map<String, Object> newsRes = null;

        // 1. Waybill Tracking tool (Redis L2)
        Matcher wm = WAYBILL_PATTERN.matcher(message);
        if (wm.find()) {
            toolsInvoked.add("track_waybill (Redis L2)");
            trackRes = toolService.trackWaybill(wm.group());
            contextBlock.append("KẾT QUẢ TRA CỨU VẬN ĐƠN: ").append(toJsonSafe(trackRes)).append("\n");
        }

        // 2. Smart Order Extraction tool (RAM 63 Provinces)
        if (norm.contains("tao don") || norm.contains("gui hang") || norm.contains("giao gap")
                || norm.contains("tach don") || norm.matches(".*0\\d{9}.*")) {
            toolsInvoked.add("parse_order_from_text (RAM 63 Tỉnh)");
            extractedOrder = toolService.parseOrderFromText(message);
            contextBlock.append("ĐƠN HÀNG BÓC TÁCH: ").append(toJsonSafe(extractedOrder)).append("\n");
        }

        // 3. Pricing Quote tool (RAM Cache)
        if (norm.contains("cuoc") || norm.contains("bao nhieu") || norm.contains("uoc tinh")
                || (norm.contains("gia ") && (norm.contains("di ") || norm.contains("kg") || norm.contains("van chuyen")))) {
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
        if (norm.contains("buu cuc") || norm.contains("diem gui") || norm.contains("tram ")
                || (norm.contains("kho ") && !norm.contains("kho ngoai quan"))) {
            toolsInvoked.add("search_hubs (RAM Cache)");
            String keyword = norm.replace("tim", "").replace("buu cuc", "").replace("diem gui", "").replace("kho", "").replace("o ", "").trim();
            hubsRes = toolService.searchHubs(keyword.isBlank() ? "Hà Nội" : keyword);
            contextBlock.append("BƯU CỤC TÌM THẤY: ").append(toJsonSafe(hubsRes)).append("\n");
        }

        // 5. Vehicle Selection & Packaging Guide skill
        if (norm.contains("chon xe") || norm.contains("loai xe") || norm.contains("xe may") || norm.contains("xe van")
                || norm.contains("xe tai") || norm.contains("container") || norm.contains("dong goi")
                || norm.contains("de vo") || norm.contains("cong kenh") || norm.contains("lanh")
                || norm.contains("quy doi") || norm.contains("the tich") || norm.contains("kich thuoc")
                || norm.contains("so sanh xe")) {
            toolsInvoked.add("compare_vehicles_and_packaging (RAM Fleet)");
            double w = 5.0;
            Matcher wtM = WEIGHT_PATTERN.matcher(message);
            if (wtM.find()) {
                try {
                    w = Double.parseDouble(wtM.group(1).replace(',', '.'));
                } catch (NumberFormatException ignored) {}
            }
            String cargo = norm.contains("de vo") || norm.contains("my pham") || norm.contains("thuy tinh") ? "FRAGILE"
                    : norm.contains("lanh") || norm.contains("thuc pham") ? "COLD_CHAIN"
                    : norm.contains("cong kenh") || norm.contains("qua kho") ? "BULKY"
                    : norm.contains("gia tri cao") || norm.contains("laptop") || norm.contains("dien thoai") ? "HIGH_VALUE"
                    : "NORMAL";
            vehiclePkgRes = toolService.compareVehiclesAndPackaging(w, cargo, 0, 0, 0);
            contextBlock.append("TƯ VẤN PHƯƠNG TIỆN & ĐÓNG GÓI: ").append(toJsonSafe(vehiclePkgRes)).append("\n");
        }

        // 6. Platform Policies, Discounts, COD, Excel & Support skill
        if (norm.contains("chinh sach") || norm.contains("chiet khau") || norm.contains("uu dai")
                || norm.contains("cong no") || norm.contains("bao hiem") || norm.contains("sua don")
                || norm.contains("huy don") || norm.contains("hoan hang") || norm.contains("that bai")
                || norm.contains("excel") || norm.contains("import") || norm.contains("hang loat")
                || norm.contains("hotline") || norm.contains("lien he") || norm.contains("doi soat")
                || (norm.contains("cod") && (caller == null || "CUSTOMER".equals(caller.getRole())))) {
            toolsInvoked.add("get_platform_policies_and_guides");
            policyRes = toolService.getPlatformPoliciesAndGuides(message);
            contextBlock.append("CHÍNH SÁCH & HƯỚNG DẪN SUPER FAST: ").append(toJsonSafe(policyRes)).append("\n");
        }

        // 7. Logistics News Search skill (RAM 32 curated articles)
        if (norm.contains("tin tuc") || norm.contains("bai bao") || norm.contains("ban tin")
                || norm.contains("kho ngoai quan") || norm.contains("acfta") || norm.contains("phat thai")
                || norm.contains("lich tet") || norm.contains("cao toc") || norm.contains("thi truong logistics")) {
            toolsInvoked.add("search_logistics_news (RAM Cache)");
            String newsQuery = norm.replace("tin tuc", "").replace("moi nhat", "").replace("hom nay", "").replace("ve ", "").trim();
            newsRes = toolService.searchLogisticsNews(newsQuery);
            contextBlock.append("TIN TỨC LOGISTICS LIÊN QUAN: ").append(toJsonSafe(newsRes)).append("\n");
        }

        // 8. Internal Operations Summary tool (Redis L2, Staff/Admin only)
        if (caller != null && ("ADMIN".equals(caller.getRole()) || "OPERATIONS_STAFF".equals(caller.getRole()))
                && (norm.contains("bao cao") || norm.contains("thong ke") || norm.contains("cod")
                || norm.contains("duyet") || norm.contains("cache") || norm.contains("tong quan"))) {
            toolsInvoked.add("get_operations_summary (Redis L2)");
            opsRes = toolService.getOperationsSummary(caller);
            contextBlock.append("TỔNG QUAN VẬN HÀNH: ").append(toJsonSafe(opsRes)).append("\n");
        }

        // Only Super Admin may override or manage chatbot Gemini API keys; never accept client-supplied keys from guests/customers
        boolean isAdminKeyManager = caller != null && "ADMIN".equals(caller.getRole()) && caller.isSuperAdmin();
        if (dynamicApiKey != null && !dynamicApiKey.trim().isBlank() && !isAdminKeyManager) {
            throw new ApiExceptions.ForbiddenException("Chỉ Admin mới có quyền thêm hoặc sửa API Key của Chatbot.");
        }

        String apiKey = (isAdminKeyManager && dynamicApiKey != null && !dynamicApiKey.trim().isBlank())
                ? dynamicApiKey.trim()
                : aiVaultService.getDecryptedApiKey();

        String replyText;
        String engineUsed;
        if (!apiKey.isBlank()) {
            String geminiReply = callGemini(apiKey, cfg.modelName(), historyTurns, message, contextBlock.toString(), caller);
            if (geminiReply != null && !geminiReply.isBlank()) {
                replyText = geminiReply;
                engineUsed = "GEMINI (" + cfg.modelName() + ")";
            } else {
                replyText = buildLocalGroundedReply(
                        message, norm, extractedOrder, trackRes, quoteRes, hubsRes, opsRes,
                        vehiclePkgRes, policyRes, newsRes, toolsInvoked, caller);
                engineUsed = "SMART_NLP_LOCAL";
            }
        } else {
            replyText = buildLocalGroundedReply(
                    message, norm, extractedOrder, trackRes, quoteRes, hubsRes, opsRes,
                    vehiclePkgRes, policyRes, newsRes, toolsInvoked, caller);
            engineUsed = "SMART_NLP_LOCAL";
        }

        persistChatTurnPair(sessionKey, message, replyText, engineUsed, toolsInvoked, extractedOrder);
        return new AiDtos.AiChatResponse(
                replyText,
                engineUsed,
                toolsInvoked,
                extractedOrder,
                defaultSuggestions(caller)
        );
    }

    private String callGemini(
            String apiKey,
            String modelName,
            List<AiDtos.AiChatTurn> historyTurns,
            String userMessage,
            String toolContext,
            UserPrincipal caller) {
        try {
            String systemPrompt = """
                    Bạn là Trợ lý AI thông minh chuyên ngành Logistics, Vận tải Đường bộ & Thương mại điện tử của nền tảng Super Fast Delivery (phủ sóng 63 Tỉnh/TP Việt Nam với ~1.000 bưu cục).
                    Hãy trả lời tự nhiên, thân thiện, thông minh, mạch lạc bằng tiếng Việt có dấu và tiếp nối tốt ngữ cảnh từ lịch sử hội thoại.

                    NGUYÊN TẮC CÂN BẰNG (THÔNG MINH & ĐÚNG TRỌNG TÂM):
                    1. Khi trả lời về mã vận đơn (SFD-...), cước phí, địa chỉ bưu cục, báo cáo vận hành hoặc bài viết tin tức có trong DỮ LIỆU CÔNG CỤ bên dưới: sử dụng chính xác số liệu thực tế đó, tuyệt đối KHÔNG bịa mã vận đơn hay giá cước giả.
                    2. Với mọi câu hỏi tư vấn, phân tích, giải thích trong lĩnh vực Logistics / Giao nhận / Shop TMĐT / Chuỗi cung ứng / Điều phối xe / Đóng gói / Soạn tin nhắn CSKH / Thuật ngữ ngành (COD, FTL, LTL, e-POD, CBM, SLA, kho ngoại quan, xuất nhập khẩu...): hãy phát huy tối đa trí tuệ của bạn để phân tích, so sánh và đưa ra lời khuyên thực tế, KHÔNG gò bó người dùng chỉ vào vài câu lệnh tra cứu.
                    3. Ranh giới phạm vi: chỉ từ chối lịch sự trong 1 câu ngắn nếu câu hỏi hoàn toàn lạc đề (y tế kê đơn, giải trí/chính trị ngoài lề, bài tập không liên quan kinh doanh/logistics) và gợi ý lại cách bạn hỗ trợ công việc vận chuyển.

                    THÔNG TIN NỀN SUPER FAST DELIVERY:
                    - 5 loại xe: Xe máy (≤50kg, tự động chặn BULKY/>50kg/>80cm), Xe Van (≤800kg), Xe tải 2T (≤2.000kg), Xe tải 5–10T (cao tốc Bắc–Nam CT01), Container (≤28 tấn FTL).
                    - Quy đổi: (D×R×C)/4000. Chiết khấu hạng: Cá nhân 0%%, Shop TMĐT 8%%, B2B Enterprise 15%% + công nợ MONTHLY_DEBT.
                    - FR-09 sửa/hủy khi CREATED/PICKUP_REQUESTED; giao lại tối đa 3 lần; COD tối đa 100tr (phí 1%%), bảo hiểm 0,5%% (>3tr); Import Excel 500 dòng; Hotline 0368318206 • cskhsfdk6@gmail.com.
                    - Vai trò người hỏi hiện tại: %s

                    DỮ LIỆU CÔNG CỤ ĐÃ TRUY XUẤT (nếu có):
                    %s
                    """.formatted(caller != null ? caller.getRole() : "PUBLIC_GUEST", toolContext);

            String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                    + modelName + ":generateContent";

            List<Map<String, Object>> contents = new ArrayList<>();
            int start = Math.max(0, historyTurns.size() - 20);
            for (int i = start; i < historyTurns.size(); i++) {
                AiDtos.AiChatTurn turn = historyTurns.get(i);
                if (turn.content() == null || turn.content().isBlank()) continue;
                String geminiRole = "user".equalsIgnoreCase(turn.role()) ? "user" : "model";
                contents.add(Map.of(
                        "role", geminiRole,
                        "parts", List.of(Map.of("text", turn.content().trim()))
                ));
            }
            contents.add(Map.of(
                    "role", "user",
                    "parts", List.of(Map.of("text", userMessage))
            ));

            Map<String, Object> bodyMap = new LinkedHashMap<>();
            bodyMap.put("systemInstruction", Map.of("parts", List.of(Map.of("text", systemPrompt))));
            bodyMap.put("contents", contents);
            bodyMap.put("generationConfig", Map.of("temperature", 0.3, "maxOutputTokens", 2048));

            String payload = objectMapper.writeValueAsString(bodyMap);

            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", apiKey)
                    .timeout(Duration.ofSeconds(20))
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 200 && res.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(res.body());
                JsonNode partsNode = root.path("candidates").path(0).path("content").path("parts");
                if (partsNode.isArray()) {
                    StringBuilder joined = new StringBuilder();
                    for (JsonNode part : partsNode) {
                        if (!part.path("thought").asBoolean(false)) {
                            String txt = part.path("text").asText("");
                            if (!txt.isBlank()) {
                                if (!joined.isEmpty()) joined.append("\n");
                                joined.append(txt);
                            }
                        }
                    }
                    if (!joined.isEmpty()) {
                        return joined.toString().trim();
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall through cleanly to grounded local NLP response
        }
        return null;
    }

    private List<AiDtos.AiChatTurn> resolveHistoryTurns(List<AiDtos.AiChatTurn> reqHistory, String sessionKey) {
        if (reqHistory != null && !reqHistory.isEmpty()) {
            return reqHistory;
        }
        return chatMessageRepository.findBySessionKeyOrderByCreatedAtAsc(sessionKey).stream()
                .map(m -> new AiDtos.AiChatTurn(m.getRole(), m.getContent()))
                .toList();
    }

    private void persistChatTurnPair(
            String sessionKey,
            String userText,
            String assistantText,
            String engineUsed,
            List<String> toolsInvoked,
            Map<String, Object> extractedOrder) {
        Instant now = Instant.now();

        AiChatMessageEntity userMsg = new AiChatMessageEntity();
        userMsg.setId("msg-" + UUID.randomUUID().toString().substring(0, 12));
        userMsg.setSessionKey(sessionKey);
        userMsg.setRole("user");
        userMsg.setContent(userText);
        userMsg.setCreatedAt(now);
        chatMessageRepository.save(userMsg);

        AiChatMessageEntity botMsg = new AiChatMessageEntity();
        botMsg.setId("msg-" + UUID.randomUUID().toString().substring(0, 12));
        botMsg.setSessionKey(sessionKey);
        botMsg.setRole("assistant");
        botMsg.setContent(assistantText);
        botMsg.setEngineUsed(engineUsed);
        botMsg.setToolsInvokedJson(toJsonSafe(toolsInvoked));
        botMsg.setExtractedOrderJson(extractedOrder != null ? toJsonSafe(extractedOrder) : null);
        botMsg.setCreatedAt(now.plusMillis(1));
        chatMessageRepository.save(botMsg);
    }

    private AiDtos.AiChatMessageDto toMessageDto(AiChatMessageEntity entity) {
        List<String> tools = List.of();
        if (entity.getToolsInvokedJson() != null && !entity.getToolsInvokedJson().isBlank()) {
            try {
                tools = objectMapper.readValue(entity.getToolsInvokedJson(), new TypeReference<>() {});
            } catch (Exception ignored) {}
        }
        Map<String, Object> extracted = null;
        if (entity.getExtractedOrderJson() != null && !entity.getExtractedOrderJson().isBlank()) {
            try {
                extracted = objectMapper.readValue(entity.getExtractedOrderJson(), new TypeReference<>() {});
            } catch (Exception ignored) {}
        }
        return new AiDtos.AiChatMessageDto(
                entity.getId(),
                entity.getRole(),
                entity.getContent(),
                entity.getEngineUsed(),
                tools,
                extracted,
                entity.getCreatedAt() != null ? entity.getCreatedAt().toString() : ""
        );
    }

    private static String resolveSessionKey(UserPrincipal caller, String rawSessionId) {
        if (caller != null && caller.getId() != null && !caller.getId().isBlank()) {
            return "user:" + caller.getId();
        }
        String safe = rawSessionId == null
                ? "default"
                : rawSessionId.replaceAll("[^a-zA-Z0-9_-]", "");
        if (safe.isBlank()) safe = "default";
        if (safe.length() > 64) safe = safe.substring(0, 64);
        return "guest:" + safe;
    }

    @SuppressWarnings("unchecked")
    private String buildLocalGroundedReply(
            String rawMessage,
            String norm,
            Map<String, Object> extractedOrder,
            Map<String, Object> trackRes,
            Map<String, Object> quoteRes,
            Map<String, Object> hubsRes,
            Map<String, Object> opsRes,
            Map<String, Object> vehiclePkgRes,
            Map<String, Object> policyRes,
            Map<String, Object> newsRes,
            List<String> toolsInvoked,
            UserPrincipal caller) {
        if (toolsInvoked.isEmpty()) {
            boolean isGreeting = norm.matches("^(?:xin chao|chao|hello|hi|hey|alo|ban la ai|ban lam duoc gi).*");
            if (isGreeting) {
                return "Chào bạn! Mình là Trợ lý AI Super Fast Delivery (chế độ Smart NLP nội bộ; dán Gemini API Key 3.8 Flash ở nút 🔑 trên đầu khung chat để bật tư vấn LLM mở rộng).\n\n"
                        + "Mình hỗ trợ bạn được 8 nhóm kỹ năng:\n"
                        + "• Tra vận đơn real-time (VD: \"Tra đơn SFD-2612-80005\")\n"
                        + "• Tính & so sánh 4 gói cước (\"Ước tính cước Hà Nội đi Đà Nẵng 5kg dễ vỡ\")\n"
                        + "• Bóc tách tin nhắn tạo đơn nhanh\n"
                        + "• Tìm bưu cục trên ~1.000 điểm 63 Tỉnh/TP\n"
                        + "• Tư vấn chọn 5 loại xe & đóng gói hàng hóa\n"
                        + "• Giải đáp chính sách Shop/B2B, COD, FR-09, Excel 500 dòng\n"
                        + "• Tìm kiếm bản tin Logistics mới (logistics.gov.vn & vlr.vn)\n"
                        + "• Thống kê vận hành (dành cho Điều phối/Admin)";
            }
            return "Mình đã ghi nhận câu hỏi \"" + rawMessage + "\". Hiện chatbot đang chạy bộ kỹ năng nội bộ (Smart NLP) chưa gắn Gemini API Key, nên với câu hỏi phân tích tự do/mở rộng bạn có thể nhấn biểu tượng 🔑 ở góc trên khung chat để dán API Key Gemini 3.8 Flash.\n\n"
                    + "Hoặc hỏi trực tiếp theo các kỹ năng sẵn có:\n"
                    + "• \"Tư vấn chọn xe & đóng gói 10kg hàng dễ vỡ\"\n"
                    + "• \"Chính sách chiết khấu Shop, COD và hoàn hàng\"\n"
                    + "• \"Tin tức logistics mới hôm nay\"\n"
                    + "• \"Tra đơn SFD-2612-80005\" hoặc \"Ước tính cước Hà Nội đi Đà Nẵng 5kg\"";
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
                    .append(" • Gói chọn: ").append(quoteRes.get("serviceSpeed")).append(" • Xe gợi ý: ").append(quoteRes.get("suggestedVehicle")).append("\n")
                    .append("• Tổng cước dự kiến: ").append(formatVndNumber(quoteRes.get("estimatedFeeVnd")))
                    .append(" (ETA: ").append(quoteRes.get("etaLabel")).append(")\n");
            if (quoteRes.get("speedComparisons") instanceof Map<?, ?> cmp) {
                sb.append("• So sánh 4 tốc độ: Hỏa tốc ").append(formatVndNumber(cmp.get("EXPRESS")))
                        .append(" | Nhanh ").append(formatVndNumber(cmp.get("FAST")))
                        .append(" | Chuẩn ").append(formatVndNumber(cmp.get("STANDARD")))
                        .append(" | Tiết kiệm ").append(formatVndNumber(cmp.get("ECONOMY"))).append("\n");
            }
            sb.append("\n");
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
        if (vehiclePkgRes != null) {
            sb.append("🚚 Tư vấn phương tiện & đóng gói:\n")
                    .append("• Xe gợi ý theo trọng lượng (").append(vehiclePkgRes.get("chargeableWeightKg")).append(" kg): ")
                    .append(vehiclePkgRes.get("recommendedVehicle"))
                    .append(Boolean.TRUE.equals(vehiclePkgRes.get("motorbikeBlocked")) ? " (Đã chặn Xe máy để đảm bảo an toàn)" : "")
                    .append("\n")
                    .append("• Hướng dẫn đóng gói: ").append(vehiclePkgRes.get("packagingGuide")).append("\n");
            if (vehiclePkgRes.get("fleetSpecs") instanceof List<?> specs && !specs.isEmpty()) {
                sb.append("• So sánh 5 loại xe: ").append(String.join(" | ", specs.stream().map(String::valueOf).toList())).append("\n");
            }
            sb.append("\n");
        }
        if (policyRes != null && policyRes.get("policies") instanceof List<?> policies) {
            sb.append("📋 Chính sách & Hướng dẫn Super Fast Delivery:\n");
            for (Object p : policies) {
                sb.append("• ").append(p).append("\n");
            }
            sb.append("\n");
        }
        if (newsRes != null && newsRes.get("articles") instanceof List<?> articles && !articles.isEmpty()) {
            sb.append("📰 Tin tức Logistics mới nhất (").append(newsRes.get("totalAvailable")).append(" bài đang xuất bản):\n");
            for (Object obj : articles) {
                if (obj instanceof Map<?, ?> a) {
                    sb.append("• [").append(a.get("publishedDate")).append(" • ").append(a.get("category")).append("] ")
                            .append(a.get("title")).append("\n");
                }
            }
            sb.append("👉 Xem đầy đủ tại trang /tin-tuc.\n\n");
        }
        if (opsRes != null) {
            sb.append("📊 Tổng quan vận hành (").append(caller != null ? caller.getRole() : "ADMIN").append(" • Redis L2):\n")
                    .append("• Tổng vận đơn: ").append(opsRes.get("totalOrders"))
                    .append(" | Chờ đối soát COD: ").append(opsRes.get("pendingCodSettlementOrders")).append(" đơn\n")
                    .append("• Giao thất bại: ").append(opsRes.get("deliveryFailedOrders")).append(" đơn")
                    .append(" | Chờ duyệt Tài xế/NV: ").append(opsRes.get("pendingDriverApprovals")).append(" TX / ")
                    .append(opsRes.get("pendingStaffApprovals")).append(" NV\n\n");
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
