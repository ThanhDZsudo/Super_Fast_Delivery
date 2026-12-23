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
        boolean needOrderDetails = false;

        var currentProvinces = toolService.detectMentionedProvinces(message);
        var inheritedProvinces = resolveInheritedProvinces(currentProvinces, historyTurns);

        Matcher wtInitial = WEIGHT_PATTERN.matcher(message);
        boolean hasExplicitWeight = wtInitial.find();
        double explicitWeight = 2.0;
        if (hasExplicitWeight) {
            try {
                explicitWeight = Double.parseDouble(wtInitial.group(1).replace(',', '.'));
            } catch (NumberFormatException ignored) {}
        }

        boolean looksLikeCreateOrder = norm.contains("tao don") || norm.contains("gui hang")
                || norm.contains("giao gap") || norm.contains("tach don")
                || norm.matches(".*0\\d{9}.*")
                || norm.contains("boc tach");

        boolean looksLikePolicyQuestion = norm.contains("chinh sach") || norm.contains("chiet khau")
                || norm.contains("uu dai") || norm.contains("cong no") || norm.contains("bao hiem")
                || norm.contains("sua don") || norm.contains("huy don") || norm.contains("hoan hang")
                || norm.contains("that bai") || norm.contains("excel") || norm.contains("import")
                || norm.contains("hang loat") || norm.contains("hotline") || norm.contains("lien he")
                || norm.contains("doi soat") || norm.contains("phi cod") || norm.contains("han muc cod");

        // 1. Waybill Tracking tool (Redis L2)
        Matcher wm = WAYBILL_PATTERN.matcher(message);
        if (wm.find()) {
            toolsInvoked.add("Tra vận đơn");
            trackRes = toolService.trackWaybill(wm.group());
            contextBlock.append("KẾT QUẢ TRA CỨU VẬN ĐƠN: ").append(toJsonSafe(trackRes)).append("\n");
        }

        // 2. Smart Order Extraction tool (RAM 63 Provinces) — never hallucinate fake data on vague "tạo đơn nhanh"
        if (looksLikeCreateOrder) {
            String orderInput = enrichMessageWithInheritedRoute(message, currentProvinces, inheritedProvinces);
            Map<String, Object> parsedCandidate = toolService.parseOrderFromText(orderInput);
            if (Boolean.TRUE.equals(parsedCandidate.get("hasEnoughInfo"))) {
                toolsInvoked.add("Bóc tách tạo đơn");
                extractedOrder = parsedCandidate;
                contextBlock.append("ĐƠN HÀNG BÓC TÁCH: ").append(toJsonSafe(extractedOrder)).append("\n");
            } else {
                toolsInvoked.add("Hướng dẫn tạo đơn");
                needOrderDetails = true;
            }
        }

        // 3. Route & Pricing Quote Intelligence (supports "tuyến X đến Y", multi-turn weight follow-ups, & fee queries)
        boolean asksRouteOrQuote = norm.contains("cuoc") || norm.contains("bao nhieu") || norm.contains("uoc tinh")
                || norm.contains("tuyen")
                || currentProvinces.size() >= 2
                || (hasExplicitWeight && !inheritedProvinces.isEmpty())
                || (norm.contains("gia ") && (norm.contains("di ") || norm.contains("kg") || norm.contains("van chuyen")));

        if (asksRouteOrQuote || extractedOrder != null) {
            List<com.superfast.delivery.entity.ProvinceEntity> routeProvinces =
                    currentProvinces.size() >= 2 ? currentProvinces : inheritedProvinces;
            String origName;
            String destName;
            if (extractedOrder != null) {
                origName = String.valueOf(extractedOrder.getOrDefault("originProvinceName", "Hà Nội"));
                destName = String.valueOf(extractedOrder.getOrDefault("destProvinceName", "Đà Nẵng"));
            } else if (routeProvinces.size() >= 2) {
                origName = routeProvinces.get(0).getName();
                destName = routeProvinces.get(routeProvinces.size() - 1).getName();
            } else if (routeProvinces.size() == 1) {
                String pName = routeProvinces.get(0).getName();
                origName = pName;
                destName = "TP. Hồ Chí Minh".equals(pName) ? "Hà Nội" : "TP. Hồ Chí Minh";
            } else {
                origName = "Hà Nội";
                destName = "Đà Nẵng";
            }

            if (!toolsInvoked.contains("Tư vấn tuyến & cước")) {
                toolsInvoked.add("Tư vấn tuyến & cước");
            }
            String cargo = extractedOrder != null
                    ? String.valueOf(extractedOrder.getOrDefault("cargoType", "NORMAL"))
                    : detectCargoFromText(norm);
            String speed = extractedOrder != null
                    ? String.valueOf(extractedOrder.getOrDefault("serviceSpeed", "STANDARD"))
                    : detectSpeedFromText(norm);
            double quoteW = extractedOrder != null && extractedOrder.get("actualWeightKg") instanceof Number n
                    ? n.doubleValue()
                    : explicitWeight;

            quoteRes = toolService.estimateShippingFee(origName, destName, quoteW, cargo, speed);
            contextBlock.append("TUYẾN & BÁO GIÁ ĐƯỜNG BỘ: ").append(toJsonSafe(quoteRes)).append("\n");

            if (norm.contains("tuyen") || (currentProvinces.size() >= 2 && extractedOrder == null)) {
                hubsRes = toolService.searchHubs(destName);
                contextBlock.append("BƯU CỤC ĐẦU ĐẾN: ").append(toJsonSafe(hubsRes)).append("\n");
            }
        }

        // 4. Hub Search tool (RAM Cache)
        if (norm.contains("buu cuc") || norm.contains("diem gui") || norm.contains("tram ")
                || (norm.contains("kho ") && !norm.contains("kho ngoai quan"))) {
            toolsInvoked.add("Tìm bưu cục");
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
            toolsInvoked.add("Tư vấn xe & đóng gói");
            double w = hasExplicitWeight ? explicitWeight : 5.0;
            String cargo = detectCargoFromText(norm);
            vehiclePkgRes = toolService.compareVehiclesAndPackaging(w, cargo, 0, 0, 0);
            contextBlock.append("TƯ VẤN PHƯƠNG TIỆN & ĐÓNG GÓI: ").append(toJsonSafe(vehiclePkgRes)).append("\n");
        }

        // 6. Platform Policies, Discounts, COD, Excel & Support skill
        if (looksLikePolicyQuestion || (norm.contains("cod") && !looksLikeCreateOrder && !hasExplicitWeight)) {
            toolsInvoked.add("Chính sách & hướng dẫn");
            policyRes = toolService.getPlatformPoliciesAndGuides(message);
            contextBlock.append("CHÍNH SÁCH & HƯỚNG DẪN SUPER FAST: ").append(toJsonSafe(policyRes)).append("\n");
        }

        // 7. Logistics News Search skill (RAM curated articles)
        if (norm.contains("tin tuc") || norm.contains("bai bao") || norm.contains("ban tin")
                || norm.contains("kho ngoai quan") || norm.contains("acfta") || norm.contains("phat thai")
                || norm.contains("lich tet") || norm.contains("cao toc") || norm.contains("thi truong logistics")) {
            toolsInvoked.add("Tin tức Logistics");
            String newsQuery = norm.replace("tin tuc", "").replace("moi nhat", "").replace("hom nay", "").replace("ve ", "").trim();
            newsRes = toolService.searchLogisticsNews(newsQuery);
            contextBlock.append("TIN TỨC LOGISTICS LIÊN QUAN: ").append(toJsonSafe(newsRes)).append("\n");
        }

        // 8. Internal Operations Summary tool (Redis L2, Staff/Admin only)
        if (caller != null && ("ADMIN".equals(caller.getRole()) || "OPERATIONS_STAFF".equals(caller.getRole()))
                && (norm.contains("bao cao") || norm.contains("thong ke") || norm.contains("cod")
                || norm.contains("duyet") || norm.contains("cache") || norm.contains("tong quan"))) {
            toolsInvoked.add("Thống kê vận hành");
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
                engineUsed = "AI_ASSIST";
            } else {
                replyText = buildLocalGroundedReply(
                        message, norm, needOrderDetails, extractedOrder, trackRes, quoteRes, hubsRes, opsRes,
                        vehiclePkgRes, policyRes, newsRes, toolsInvoked, caller);
                engineUsed = "AI_GROUNDED";
            }
        } else {
            replyText = buildLocalGroundedReply(
                    message, norm, needOrderDetails, extractedOrder, trackRes, quoteRes, hubsRes, opsRes,
                    vehiclePkgRes, policyRes, newsRes, toolsInvoked, caller);
            engineUsed = "AI_GROUNDED";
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
            boolean needOrderDetails,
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
        if (needOrderDetails) {
            return "Mình sẵn sàng hỗ trợ bạn tạo đơn nhanh! Hiện bạn chưa cung cấp thông tin kiện hàng.\n\n"
                    + "Bạn chỉ cần nhắn theo mẫu tự nhiên gồm:\n"
                    + "• Tuyến Tỉnh/TP đi → đến (VD: Hà Nội đi TP. Hồ Chí Minh)\n"
                    + "• Khối lượng (kg), loại hàng & gói tốc độ (nếu có)\n"
                    + "• Địa chỉ, tên và SĐT người nhận + COD (nếu thu hộ)\n\n"
                    + "Ví dụ: \"Gửi 5kg hàng dễ vỡ từ Hà Nội vào 120 Lê Lợi TP. Hồ Chí Minh cho anh Nam 0987654321 COD 1tr2\"";
        }
        if (toolsInvoked.isEmpty()) {
            boolean isGreeting = norm.matches("^(?:xin chao|chao|hello|hi|hey|alo|ban la ai|ban lam duoc gi).*");
            if (isGreeting) {
                return "Chào bạn! Mình là Trợ lý AI Super Fast Delivery.\n\n"
                        + "Mình hỗ trợ bạn được ngay:\n"
                        + "• Tra cứu hành trình vận đơn (VD: \"Tra đơn SFD-2612-80005\")\n"
                        + "• Tra tuyến đường & ước tính 4 gói cước giữa 63 Tỉnh/TP (VD: \"Tuyến Hà Nội đến Hồ Chí Minh 10kg\")\n"
                        + "• Tạo đơn nhanh bằng tin nhắn tự nhiên\n"
                        + "• Tìm bưu cục gần nhất, tư vấn 5 loại xe & đóng gói hàng hóa\n"
                        + "• Giải đáp chính sách Shop/B2B, COD, hoàn hàng và tin tức Logistics";
            }
            return "Mình đã tiếp nhận nội dung \"" + rawMessage + "\". Để hỗ trợ chính xác nhất, bạn có thể nhắn rõ nhu cầu như:\n"
                    + "• \"Tuyến Hà Nội đến Hồ Chí Minh 10kg\"\n"
                    + "• \"Tạo đơn 3kg từ Hà Nội vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2\"\n"
                    + "• \"Tra đơn SFD-2612-80005\" hoặc \"Tìm bưu cục Đà Nẵng\"\n"
                    + "• \"Tư vấn chọn xe & đóng gói hàng dễ vỡ\" hoặc \"Chính sách chiết khấu Shop\"";
        }
        StringBuilder sb = new StringBuilder();
        if (extractedOrder != null) {
            boolean hasPhone = Boolean.TRUE.equals(extractedOrder.get("hasPhone"));
            boolean hasStreet = Boolean.TRUE.equals(extractedOrder.get("hasStreetAddress"));
            sb.append("📝 Đã bóc tách thông tin vận đơn đường bộ:\n")
                    .append("• Tuyến: ").append(extractedOrder.get("originProvinceName")).append(" → ").append(extractedOrder.get("destProvinceName")).append("\n")
                    .append("• Người nhận: ").append(extractedOrder.get("receiverName"))
                    .append(hasPhone ? " (" + extractedOrder.get("receiverPhone") + ")" : " (Chưa có SĐT — sẽ điền ở bước tiếp)").append("\n")
                    .append("• Địa chỉ: ").append(extractedOrder.get("receiverAddress"))
                    .append(hasStreet ? "" : " (Bạn có thể bổ sung số nhà/đường)").append("\n")
                    .append("• Hàng hóa: ").append(extractedOrder.get("actualWeightKg")).append(" kg • ").append(extractedOrder.get("cargoType"))
                    .append(" • Tốc độ: ").append(extractedOrder.get("serviceSpeed"))
                    .append(" • COD: ").append(formatVndNumber(extractedOrder.get("codAmount"))).append("\n\n");
        }
        if (trackRes != null) {
            boolean found = Boolean.TRUE.equals(trackRes.get("found"));
            if (found) {
                sb.append("📦 Vận đơn ").append(trackRes.get("waybillCode")).append(":\n")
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
            sb.append("🚚 Thông tin tuyến & Báo giá đường bộ:\n")
                    .append("• Tuyến: ").append(quoteRes.get("originProvince")).append(" → ").append(quoteRes.get("destProvince"))
                    .append(" (").append(quoteRes.get("zoneType")).append(")\n")
                    .append("• Kiện hàng: ").append(quoteRes.get("weightKg")).append(" kg • ").append(quoteRes.get("cargoType"))
                    .append(" • Gói gợi ý: ").append(quoteRes.get("serviceSpeed")).append(" • Xe phù hợp: ").append(quoteRes.get("suggestedVehicle")).append("\n")
                    .append("• Cước dự kiến (").append(quoteRes.get("serviceSpeed")).append("): ").append(formatVndNumber(quoteRes.get("estimatedFeeVnd")))
                    .append(" (ETA: ").append(quoteRes.get("etaLabel")).append(")\n");
            if (quoteRes.get("speedComparisons") instanceof Map<?, ?> cmp) {
                sb.append("• So sánh 4 gói tốc độ: Hỏa tốc ").append(formatVndNumber(cmp.get("EXPRESS")))
                        .append(" | Nhanh ").append(formatVndNumber(cmp.get("FAST")))
                        .append(" | Chuẩn ").append(formatVndNumber(cmp.get("STANDARD")))
                        .append(" | Tiết kiệm ").append(formatVndNumber(cmp.get("ECONOMY"))).append("\n");
            }
            if (extractedOrder == null) {
                sb.append("💡 Bạn chỉ cần nhắn tiếp số kg, địa chỉ và SĐT người nhận để mình tạo đơn ngay trên tuyến này!\n");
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

    private List<com.superfast.delivery.entity.ProvinceEntity> resolveInheritedProvinces(
            List<com.superfast.delivery.entity.ProvinceEntity> current,
            List<AiDtos.AiChatTurn> historyTurns) {
        if (current.size() >= 2) return current;
        if (historyTurns == null || historyTurns.isEmpty()) return current;
        for (int i = historyTurns.size() - 1; i >= Math.max(0, historyTurns.size() - 6); i--) {
            AiDtos.AiChatTurn turn = historyTurns.get(i);
            if (turn.content() == null) continue;
            var found = toolService.detectMentionedProvinces(turn.content());
            if (found.size() >= 2) {
                return found;
            }
        }
        return current;
    }

    private String enrichMessageWithInheritedRoute(
            String message,
            List<com.superfast.delivery.entity.ProvinceEntity> currentProvinces,
            List<com.superfast.delivery.entity.ProvinceEntity> inheritedProvinces) {
        if (currentProvinces.size() >= 2 || inheritedProvinces.size() < 2) {
            return message;
        }
        return message + " từ " + inheritedProvinces.get(0).getName()
                + " đến " + inheritedProvinces.get(inheritedProvinces.size() - 1).getName();
    }

    private String detectCargoFromText(String norm) {
        if (norm.contains("de vo") || norm.contains("my pham") || norm.contains("thuy tinh")) return "FRAGILE";
        if (norm.contains("lanh") || norm.contains("thuc pham")) return "COLD_CHAIN";
        if (norm.contains("cong kenh") || norm.contains("qua kho")) return "BULKY";
        if (norm.contains("gia tri cao") || norm.contains("laptop") || norm.contains("dien thoai")) return "HIGH_VALUE";
        return "NORMAL";
    }

    private String detectSpeedFromText(String norm) {
        if (norm.contains("hoa toc") || norm.contains("gap")) return "EXPRESS";
        if (norm.contains("nhanh")) return "FAST";
        if (norm.contains("tiet kiem") || norm.contains("cham")) return "ECONOMY";
        return "STANDARD";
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
