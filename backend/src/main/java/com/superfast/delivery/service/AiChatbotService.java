package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.dto.AiDtos;
import com.superfast.delivery.entity.AiChatMessageEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.AiChatMessageRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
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
 * with zero-hallucination L1 RAM / L2 Redis tool grounding, 34-province (63->34 alias) NLU,
 * and multi-turn conversational context resolution.
 */
@Service
public class AiChatbotService {

    private static final Pattern WAYBILL_PATTERN = Pattern.compile("SFD-\\d{4}-\\d{4,6}", Pattern.CASE_INSENSITIVE);
    private static final Pattern PHONE_PATTERN = Pattern.compile("(?<![\\d])(?:\\+?84|0)[235789](?:[\\s.]?\\d){8}(?![\\d])");
    private static final Pattern WEIGHT_PATTERN = Pattern.compile("(\\d+(?:[.,]\\d+)?)\\s*(?:kg|k[ií]|c[aâ]n|k[yý])\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern MONEY_HINT_PATTERN = Pattern.compile("(?:cod|thu\\s*h[ộo]|c[ọo]c|\\d+\\s*(?:tr|tri[ệe]u|k\\b))", Pattern.CASE_INSENSITIVE);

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
        String rawMessage = req.message().trim();
        List<AiDtos.AiChatTurn> historyTurns = resolveHistoryTurns(req.history(), sessionKey);

        String normRaw = normalize(rawMessage);
        boolean isBareVagueOrderIntent = isBareCreateOrderIntent(rawMessage, normRaw);

        // Merge conversational corrections & short follow-ups ("Phan thiết cơ mà", "100kg")
        // against the most recent concrete USER turn, while never injecting stale routes into bare "t muốn tạo đon ư".
        ContextMergeResult merged = resolveEffectiveMessage(rawMessage, normRaw, isBareVagueOrderIntent, historyTurns);
        String effectiveMessage = merged.effectiveMessage();
        String norm = normalize(effectiveMessage);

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

        var currentProvinces = toolService.detectMentionedProvinces(effectiveMessage);

        Matcher wtInitial = WEIGHT_PATTERN.matcher(effectiveMessage);
        boolean hasExplicitWeight = wtInitial.find();
        double explicitWeight = 2.0;
        if (hasExplicitWeight) {
            try {
                explicitWeight = Double.parseDouble(wtInitial.group(1).replace(',', '.'));
            } catch (NumberFormatException ignored) {}
        }

        boolean looksLikeCreateOrder = isCreateOrderTurn(effectiveMessage, norm);
        boolean looksLikePolicyQuestion = norm.contains("chinh sach") || norm.contains("chiet khau")
                || norm.contains("uu dai") || norm.contains("cong no") || norm.contains("bao hiem")
                || norm.contains("sua don") || norm.contains("huy don") || norm.contains("hoan hang")
                || norm.contains("that bai") || norm.contains("excel") || norm.contains("import")
                || norm.contains("hang loat") || norm.contains("hotline") || norm.contains("lien he")
                || norm.contains("doi soat") || norm.contains("phi cod") || norm.contains("han muc cod");

        // 1. Waybill Tracking tool (Redis L2 — scoped by caller privilege)
        Matcher wm = WAYBILL_PATTERN.matcher(effectiveMessage);
        if (wm.find()) {
            toolsInvoked.add("Tra vận đơn");
            trackRes = toolService.trackWaybill(wm.group(), caller);
            contextBlock.append("KẾT QUẢ TRA CỨU VẬN ĐƠN: ").append(toJsonSafe(trackRes)).append("\n");
        }

        // 2. Smart Order Extraction tool (RAM 34 Provinces) — never fabricate fake orders on vague prompts
        if (isBareVagueOrderIntent) {
            toolsInvoked.add("Hướng dẫn tạo đơn");
            needOrderDetails = true;
        } else if (looksLikeCreateOrder) {
            Map<String, Object> parsedCandidate = toolService.parseOrderFromText(effectiveMessage);
            if (Boolean.TRUE.equals(parsedCandidate.get("hasEnoughInfo"))) {
                toolsInvoked.add("Bóc tách tạo đơn");
                extractedOrder = parsedCandidate;
                contextBlock.append("ĐƠN HÀNG BÓC TÁCH: ").append(toJsonSafe(extractedOrder)).append("\n");
            } else {
                toolsInvoked.add("Hướng dẫn tạo đơn");
                needOrderDetails = true;
            }
        }

        // 3. Route & Pricing Quote Intelligence (skip bare vague order requests)
        boolean asksRouteOrQuote = !needOrderDetails && (
                norm.contains("cuoc") || norm.contains("bao nhieu") || norm.contains("uoc tinh")
                        || norm.contains("tuyen")
                        || currentProvinces.size() >= 2
                        || (currentProvinces.size() == 1 && (hasExplicitWeight || merged.appliedCorrection() || normRaw.contains("co ma")))
                        || (norm.contains("gia ") && (norm.contains("di ") || norm.contains("kg") || norm.contains("van chuyen"))));

        if (asksRouteOrQuote || extractedOrder != null) {
            String origName;
            String destName;
            if (extractedOrder != null) {
                origName = String.valueOf(extractedOrder.getOrDefault("originProvinceName", "Hà Nội"));
                destName = String.valueOf(extractedOrder.getOrDefault("destProvinceName", "Đà Nẵng"));
            } else if (currentProvinces.size() >= 2) {
                origName = currentProvinces.get(0).getName();
                destName = currentProvinces.get(currentProvinces.size() - 1).getName();
            } else if (currentProvinces.size() == 1) {
                String pName = currentProvinces.get(0).getName();
                if ("Hà Nội".equals(pName)) {
                    origName = "Hà Nội";
                    destName = "TP. Hồ Chí Minh";
                } else {
                    origName = "Hà Nội";
                    destName = pName;
                }
            } else {
                origName = "Hà Nội";
                destName = "Đà Nẵng";
            }

            if (!toolsInvoked.contains("Tư vấn tuyến & cước")) {
                toolsInvoked.add("Tư vấn tuyến & cước");
            }
            String cargo = extractedOrder != null
                    ? String.valueOf(extractedOrder.getOrDefault("cargoType", "NORMAL"))
                    : toolService.detectCargoType(norm);
            String speed = extractedOrder != null
                    ? String.valueOf(extractedOrder.getOrDefault("serviceSpeed", "STANDARD"))
                    : toolService.detectSpeedType(norm);
            double quoteW = extractedOrder != null && extractedOrder.get("actualWeightKg") instanceof Number n
                    ? n.doubleValue()
                    : explicitWeight;

            quoteRes = toolService.estimateShippingFee(origName, destName, quoteW, cargo, speed);
            contextBlock.append("TUYẾN & BÁO GIÁ ĐƯỜNG BỘ: ").append(toJsonSafe(quoteRes)).append("\n");

            if (norm.contains("tuyen") && extractedOrder == null) {
                hubsRes = toolService.searchHubs(destName);
                contextBlock.append("BƯU CỤC ĐẦU ĐẾN: ").append(toJsonSafe(hubsRes)).append("\n");
            }
        }

        // 4. Hub Search tool (RAM Cache) — only trigger on actual hub search intent, NOT when "bưu cục" is just inside a delivery address
        boolean explicitHubQuery = normRaw.contains("tim buu cuc") || normRaw.contains("tra buu cuc")
                || normRaw.contains("buu cuc o") || normRaw.contains("buu cuc gan") || normRaw.contains("buu cuc nao")
                || normRaw.contains("danh sach buu cuc") || normRaw.contains("diem gui")
                || ((normRaw.contains("buu cuc") || normRaw.contains("tram ") || (normRaw.contains("kho ") && !normRaw.contains("kho ngoai quan")))
                    && extractedOrder == null);

        if (explicitHubQuery) {
            toolsInvoked.add("Tìm bưu cục");
            String hubSearchArg = !currentProvinces.isEmpty()
                    ? currentProvinces.get(currentProvinces.size() - 1).getName()
                    : rawMessage;
            hubsRes = toolService.searchHubs(hubSearchArg);
            contextBlock.append("BƯU CỤC TÌM THẤY: ").append(toJsonSafe(hubsRes)).append("\n");
        }

        // 5. Vehicle Selection & Packaging Guide skill
        if (normRaw.contains("chon xe") || normRaw.contains("loai xe") || normRaw.contains("xe may") || normRaw.contains("xe van")
                || normRaw.contains("xe tai") || normRaw.contains("container") || normRaw.contains("dong goi")
                || normRaw.contains("de vo") || normRaw.contains("cong kenh")
                || normRaw.contains("quy doi") || normRaw.contains("the tich") || normRaw.contains("kich thuoc")
                || normRaw.contains("so sanh xe")) {
            toolsInvoked.add("Tư vấn xe & đóng gói");
            double w = hasExplicitWeight ? explicitWeight : 5.0;
            String cargo = toolService.detectCargoType(norm);
            vehiclePkgRes = toolService.compareVehiclesAndPackaging(w, cargo, 0, 0, 0);
            contextBlock.append("TƯ VẤN PHƯƠNG TIỆN & ĐÓNG GÓI: ").append(toJsonSafe(vehiclePkgRes)).append("\n");
        }

        // 6. Platform Policies, Discounts, COD, Excel & Support skill
        if (looksLikePolicyQuestion || (normRaw.contains("cod") && extractedOrder == null && !hasExplicitWeight)) {
            toolsInvoked.add("Chính sách & hướng dẫn");
            policyRes = toolService.getPlatformPoliciesAndGuides(rawMessage);
            contextBlock.append("CHÍNH SÁCH & HƯỚNG DẪN SUPER FAST: ").append(toJsonSafe(policyRes)).append("\n");
        }

        // 7. Logistics News Search skill (RAM curated articles)
        if (normRaw.contains("tin tuc") || normRaw.contains("bai bao") || normRaw.contains("ban tin")
                || normRaw.contains("kho ngoai quan") || normRaw.contains("acfta") || normRaw.contains("phat thai")
                || normRaw.contains("lich tet") || normRaw.contains("cao toc") || normRaw.contains("thi truong logistics")) {
            toolsInvoked.add("Tin tức Logistics");
            String newsQuery = normRaw.replace("tin tuc", "").replace("moi nhat", "").replace("hom nay", "").replace("ve ", "").trim();
            newsRes = toolService.searchLogisticsNews(newsQuery);
            contextBlock.append("TIN TỨC LOGISTICS LIÊN QUAN: ").append(toJsonSafe(newsRes)).append("\n");
        }

        // 8. Internal Operations Summary tool (Redis L2, Staff/Admin only)
        if (caller != null && ("ADMIN".equals(caller.getRole()) || "OPERATIONS_STAFF".equals(caller.getRole()))
                && (normRaw.contains("bao cao") || normRaw.contains("thong ke") || normRaw.contains("cod")
                || normRaw.contains("duyet") || normRaw.contains("cache") || normRaw.contains("tong quan"))) {
            toolsInvoked.add("Thống kê vận hành");
            opsRes = toolService.getOperationsSummary(caller);
            contextBlock.append("TỔNG QUAN VẬN HÀNH: ").append(toJsonSafe(opsRes)).append("\n");
        }

        // Only Super Admin may override or manage chatbot Gemini API keys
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
            String geminiReply = callGemini(apiKey, cfg.modelName(), historyTurns, rawMessage, contextBlock.toString(), caller);
            if (geminiReply != null && !geminiReply.isBlank()) {
                replyText = geminiReply;
                engineUsed = "AI_ASSIST";
            } else {
                replyText = buildLocalGroundedReply(
                        rawMessage, normRaw, merged, needOrderDetails, extractedOrder, trackRes, quoteRes, hubsRes, opsRes,
                        vehiclePkgRes, policyRes, newsRes, toolsInvoked, caller);
                engineUsed = "AI_GROUNDED";
            }
        } else {
            replyText = buildLocalGroundedReply(
                    rawMessage, normRaw, merged, needOrderDetails, extractedOrder, trackRes, quoteRes, hubsRes, opsRes,
                    vehiclePkgRes, policyRes, newsRes, toolsInvoked, caller);
            engineUsed = "AI_GROUNDED";
        }

        persistChatTurnPair(sessionKey, rawMessage, replyText, engineUsed, toolsInvoked, extractedOrder);
        return new AiDtos.AiChatResponse(
                replyText,
                engineUsed,
                toolsInvoked,
                extractedOrder,
                defaultSuggestions(caller)
        );
    }

    private record ContextMergeResult(String effectiveMessage, boolean appliedCorrection, String correctionNote) {}

    private ContextMergeResult resolveEffectiveMessage(
            String rawMessage,
            String normRaw,
            boolean isBareVagueOrderIntent,
            List<AiDtos.AiChatTurn> historyTurns) {
        if (isBareVagueOrderIntent || historyTurns == null || historyTurns.isEmpty()) {
            return new ContextMergeResult(rawMessage, false, null);
        }

        var currentProvinces = toolService.detectMentionedProvinces(rawMessage);
        boolean hasPhone = PHONE_PATTERN.matcher(rawMessage).find();
        boolean hasWeight = WEIGHT_PATTERN.matcher(rawMessage).find();
        boolean hasMoney = MONEY_HINT_PATTERN.matcher(rawMessage).find();
        boolean hasLabeledAddr = normRaw.contains("dia chi") || normRaw.contains("giao tai") || normRaw.contains("nhan tai");

        boolean hasCorrectionCue = normRaw.contains("co ma") || normRaw.contains("chu khong phai")
                || normRaw.contains("nham roi") || normRaw.contains("sai roi") || normRaw.contains("y minh")
                || normRaw.contains("y tao") || normRaw.contains("y la")
                || normRaw.contains("doi thanh") || normRaw.contains("doi lai")
                || normRaw.contains("sua thanh") || normRaw.contains("sua lai")
                || normRaw.contains("chuyen sang") || normRaw.contains("chuyen thanh");

        int wordCount = normRaw.isBlank() ? 0 : normRaw.split("\\s+").length;
        boolean isPartialSlotFragment = wordCount <= 10
                && !isCreateOrderTurn(rawMessage, normRaw)
                && (currentProvinces.size() == 1 || hasWeight || hasPhone || hasMoney
                    || normRaw.contains("hoa toc") || normRaw.contains("goi nhanh") || normRaw.contains("tiet kiem"));

        if (!hasCorrectionCue && !isPartialSlotFragment) {
            return new ContextMergeResult(rawMessage, false, null);
        }

        // Find most recent concrete USER turn (ignore assistant text so past bot errors never re-enter context)
        String priorUserText = null;
        for (int i = historyTurns.size() - 1; i >= 0; i--) {
            AiDtos.AiChatTurn turn = historyTurns.get(i);
            if (!"user".equalsIgnoreCase(turn.role()) || turn.content() == null) continue;
            String candidate = turn.content().trim();
            if (candidate.equalsIgnoreCase(rawMessage)) continue;
            String normCand = normalize(candidate);
            if (isBareCreateOrderIntent(candidate, normCand)) continue;
            boolean candConcrete = !toolService.detectMentionedProvinces(candidate).isEmpty()
                    || PHONE_PATTERN.matcher(candidate).find()
                    || WEIGHT_PATTERN.matcher(candidate).find();
            if (candConcrete) {
                priorUserText = candidate;
                break;
            }
        }
        if (priorUserText == null) {
            return new ContextMergeResult(rawMessage, false, null);
        }

        // If user is correcting destination/origin province ("Phan thiết cơ mà", "đến Nha Trang nhé", "từ Đà Nẵng")
        if (currentProvinces.size() == 1) {
            ProvinceEntity replacement = currentProvinces.get(0);
            List<ProvinceEntity> priorProvinces = toolService.detectMentionedProvinces(priorUserText);
            boolean explicitOriginOnly = Pattern.compile("\\b(?:tu|di tu|gui tu)\\b").matcher(normRaw).find()
                    && !Pattern.compile("\\b(?:den|vao|toi|co ma)\\b").matcher(normRaw).find();

            String origName;
            String destName;
            if (explicitOriginOnly) {
                origName = replacement.getName();
                destName = priorProvinces.size() >= 2
                        ? priorProvinces.get(priorProvinces.size() - 1).getName()
                        : (!priorProvinces.isEmpty() && !priorProvinces.get(0).getId().equals(replacement.getId())
                            ? priorProvinces.get(0).getName()
                            : "TP. Hồ Chí Minh");
            } else {
                origName = !priorProvinces.isEmpty()
                        ? priorProvinces.get(0).getName()
                        : ("Hà Nội".equals(replacement.getName()) ? "TP. Hồ Chí Minh" : "Hà Nội");
                destName = replacement.getName();
            }

            // Strip only the old directional route phrase ("từ A đến B"), keeping single-line package/receiver details intact
            String strippedPrior = priorUserText.replaceAll(
                    "(?i)(?:t[ừu]|tu|tuy[ếe]n|g[ửu]i\\s*t[ừu]|[đd]i\\s*t[ừu])\\s+[\\p{L}0-9.\\-\\s]{2,32}?\\s+(?:[đd][ếe]n|den|v[àa]o|vao|t[ớo]i|toi|->|→)\\s+(?:tp\\.?\\s*)?[\\p{L}.\\-\\s]{2,32}?(?=\\s*(?:\\d|kh[áa]ch|ng[ưu][ờo]i|cho\\b|[đd][ịi]a\\s*ch[ỉi]|h[àa]ng\\b|cod\\b|c[ọo]c\\b|,|;|$|\\n))",
                    ""
            ).trim();
            String prefix = (isCreateOrderTurn(priorUserText, normalize(priorUserText)) ? "tạo đơn từ " : "tuyến từ ")
                    + origName + " đến " + destName;
            String combined = (prefix + "\n" + strippedPrior + "\n" + rawMessage).trim();
            String note = explicitOriginOnly
                    ? "Đã cập nhật điểm đi thành " + origName + " theo yêu cầu của bạn:"
                    : "Đã cập nhật điểm đến thành " + destName + " (" + rawMessage + "):";
            return new ContextMergeResult(combined, true, note);
        }

        if (currentProvinces.isEmpty() && (hasWeight || hasPhone || hasMoney || hasLabeledAddr
                || normRaw.contains("hoa toc") || normRaw.contains("nhanh") || normRaw.contains("tiet kiem"))) {
            return new ContextMergeResult(priorUserText + "\n" + rawMessage, hasCorrectionCue, hasCorrectionCue ? "Đã cập nhật thông tin đơn theo yêu cầu của bạn:" : null);
        }

        return new ContextMergeResult(rawMessage, false, null);
    }

    private boolean isBareCreateOrderIntent(String raw, String norm) {
        boolean mentionsOrder = norm.contains("tao don") || norm.contains("muon gui hang")
                || norm.contains("dat don") || norm.contains("len don");
        if (!mentionsOrder) return false;
        boolean hasAnySlot = !toolService.detectMentionedProvinces(raw).isEmpty()
                || PHONE_PATTERN.matcher(raw).find()
                || WEIGHT_PATTERN.matcher(raw).find()
                || MONEY_HINT_PATTERN.matcher(raw).find()
                || norm.contains("dia chi")
                || norm.contains("cho anh")
                || norm.contains("cho chi")
                || WAYBILL_PATTERN.matcher(raw).find();
        return !hasAnySlot;
    }

    private boolean isCreateOrderTurn(String raw, String norm) {
        if (norm.contains("tra don") || norm.contains("huy don") || norm.contains("sua don") || WAYBILL_PATTERN.matcher(raw).find()) {
            if (!PHONE_PATTERN.matcher(raw).find()) {
                return false;
            }
        }
        return norm.contains("tao don")
                || norm.contains("gui hang")
                || norm.contains("giao gap")
                || norm.contains("tach don")
                || norm.contains("boc tach")
                || norm.contains("len don")
                || norm.contains("dat don")
                || norm.contains("don tu ")
                || norm.contains("don di ")
                || PHONE_PATTERN.matcher(raw).find()
                || (WEIGHT_PATTERN.matcher(raw).find() && (norm.contains("dia chi") || norm.contains("nguoi nhan")));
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
                    Bạn là Trợ lý AI thông minh chuyên ngành Logistics, Vận tải Đường bộ & Thương mại điện tử của nền tảng Super Fast Delivery (phủ sóng 34 Tỉnh/TP Việt Nam gồm 25 Tỉnh & 9 Thành phố trực thuộc TW với mạng lưới bưu cục thực tế).
                    Hãy trả lời tự nhiên, thân thiện, thông minh, mạch lạc bằng tiếng Việt có dấu và tiếp nối tốt ngữ cảnh từ lịch sử hội thoại.

                    NGUYÊN TẮC CÂN BẰNG (THÔNG MINH & ĐÚNG TRỌNG TÂM):
                    1. Khi trả lời về mã vận đơn (SFD-...), cước phí, địa chỉ bưu cục, báo cáo vận hành hoặc bài viết tin tức có trong DỮ LIỆU CÔNG CỤ bên dưới: sử dụng chính xác số liệu thực tế đó, tuyệt đối KHÔNG bịa mã vận đơn hay giá cước giả.
                    2. Với mọi câu hỏi tư vấn, phân tích, giải thích trong lĩnh vực Logistics / Giao nhận / Shop TMĐT / Chuỗi cung ứng / Điều phối xe / Đóng gói / Soạn tin nhắn CSKH / Thuật ngữ ngành (COD, FTL, LTL, e-POD, CBM, SLA, kho ngoại quan, xuất nhập khẩu...): hãy phát huy tối đa trí tuệ của bạn để phân tích, so sánh và đưa ra lời khuyên thực tế, KHÔNG gò bó người dùng chỉ vào vài câu lệnh tra cứu.
                    3. Ranh giới phạm vi: chỉ từ chối lịch sự trong 1 câu ngắn nếu câu hỏi hoàn toàn lạc đề (y tế kê đơn, giải trí/chính trị ngoài lề, bài tập không liên quan kinh doanh/logistics) và gợi ý lại cách bạn hỗ trợ công việc vận chuyển.

                    THÔNG TIN NỀN SUPER FAST DELIVERY:
                    - 5 loại xe: Xe máy (≤50kg, CHỈ nội tỉnh bán kính ≤ 20 km và 3 gói Chuẩn/Nhanh/Hỏa tốc; tự động chặn liên tỉnh/Tiết kiệm/thuê nguyên chuyến/BULKY/COLD_CHAIN/>50kg/>80cm), Xe Van (≤800kg), Xe tải 2T (≤2.000kg), Xe tải 5–10T (cao tốc Bắc–Nam, hỗ trợ bảng giá cố định tuyến Vận Tải Lưu Lê), Container (≤28 tấn FTL, 30tr–36tr/chuyến Bắc–Nam).
                    - Chỉ Admin tổng và Admin phụ có quyền MANAGE_PRICING mới được chỉnh sửa bảng giá/phụ phí; tài xế tự chủ chọn tuyến Google Maps và hiển thị đường cong/đường thẳng trên tiến độ giao hàng.
                    - Biểu phí GHN Hàng nhẹ & Hàng nặng (ZONE_WEIGHT): Hàng nhẹ (< 20 kg) từ 15.500đ/đơn, quy đổi (D×R×C)/5000 (tối đa 50kg, 200cm/chiều); Hàng nặng (≥ 20 kg) tính 4.000đ/kg cho 20 kg đầu (80.000đ) + 3.500đ/kg từ kg thứ 21. Chiết khấu hạng: Cá nhân 0%%, Shop TMĐT 8%%, B2B Enterprise 15%% + công nợ MONTHLY_DEBT.
                    - FR-09 sửa/hủy khi CREATED/PICKUP_REQUESTED; giao lại tối đa 3 lần; COD tối đa 100tr (phí 1%%), miễn phí khai giá ≤ 1tr (bảo hiểm 0,5%% khi > 1tr); Import Excel 500 dòng; Hotline 0368318206 • cskhsfdk6@gmail.com.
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
            ContextMergeResult merged,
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
                    + "• Tuyến Tỉnh/TP đi → đến (VD: Hà Nội đi Phan Thiết / Bình Thuận)\n"
                    + "• Khối lượng (kg), loại hàng & gói tốc độ (nếu có)\n"
                    + "• Địa chỉ, tên và SĐT người nhận + COD (nếu thu hộ)\n\n"
                    + "Ví dụ: \"Đơn từ Hà Nội đến Phan Thiết, SĐT 0827523505, địa chỉ trung tâm Phan Thiết, 5kg, chuẩn, COD 1tr2\"";
        }
        if (toolsInvoked.isEmpty()) {
            boolean isGreeting = norm.matches("^(?:xin chao|chao|hello|hi|hey|alo|ban la ai|ban lam duoc gi).*");
            if (isGreeting) {
                return "Chào bạn! Mình là Trợ lý AI Super Fast Delivery.\n\n"
                        + "Mình hỗ trợ bạn được ngay:\n"
                        + "• Tra cứu hành trình vận đơn (VD: \"Tra đơn SFD-2612-80005\")\n"
                        + "• Tra tuyến đường & ước tính 4 gói cước giữa 34 Tỉnh/TP (hỗ trợ tự quy đổi địa danh cũ như Bình Dương, Phan Thiết, Quy Nhơn...)\n"
                        + "• Tạo đơn nhanh bằng tin nhắn tự nhiên nhiều dòng\n"
                        + "• Tìm bưu cục gần nhất, tư vấn 5 loại xe & đóng gói hàng hóa\n"
                        + "• Giải đáp chính sách Shop/B2B, COD, hoàn hàng và tin tức Logistics";
            }
            return "Mình đã tiếp nhận nội dung \"" + rawMessage + "\". Để hỗ trợ chính xác nhất, bạn có thể nhắn rõ nhu cầu như:\n"
                    + "• \"Tuyến Hà Nội đến Hồ Chí Minh 10kg\" hoặc \"Tuyến Hà Nội đến Phan Thiết\"\n"
                    + "• \"Tạo đơn 3kg từ Hà Nội vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2\"\n"
                    + "• \"Tra đơn SFD-2612-80005\" hoặc \"Tìm bưu cục Phan Thiết\"\n"
                    + "• \"Tư vấn chọn xe & đóng gói hàng dễ vỡ\" hoặc \"Chính sách chiết khấu Shop\"";
        }
        StringBuilder sb = new StringBuilder();
        if (merged.appliedCorrection() && merged.correctionNote() != null) {
            sb.append("🔄 ").append(merged.correctionNote()).append("\n\n");
        }
        if (extractedOrder != null) {
            boolean hasPhone = Boolean.TRUE.equals(extractedOrder.get("hasPhone"));
            boolean hasStreet = Boolean.TRUE.equals(extractedOrder.get("hasStreetAddress"));
            long depositAmt = extractedOrder.get("depositAmount") instanceof Number dn ? dn.longValue() : 0L;
            long codAmt = extractedOrder.get("codAmount") instanceof Number cn ? cn.longValue() : 0L;

            sb.append("📝 Đã bóc tách thông tin vận đơn đường bộ:\n")
                    .append("• Tuyến: ").append(extractedOrder.get("originProvinceName")).append(" → ").append(extractedOrder.get("destProvinceName")).append("\n")
                    .append("• Người nhận: ").append(extractedOrder.get("receiverName"))
                    .append(hasPhone ? " (" + extractedOrder.get("receiverPhone") + ")" : " (Chưa có SĐT — sẽ điền ở bước tiếp)").append("\n")
                    .append("• Địa chỉ: ").append(extractedOrder.get("receiverAddress"))
                    .append(hasStreet ? "" : " (Bạn có thể bổ sung số nhà/đường)").append("\n")
                    .append("• Hàng hóa: ").append(extractedOrder.get("actualWeightKg")).append(" kg • ").append(extractedOrder.get("cargoType"))
                    .append(" • Tốc độ: ").append(extractedOrder.get("serviceSpeed"))
                    .append(" • Xe gợi ý: ").append(extractedOrder.get("vehicleType")).append("\n");
            if (depositAmt > 0 && codAmt == 0) {
                sb.append("• Cọc trước: ").append(formatVndNumber(depositAmt))
                        .append(" • COD thu hộ: 0 ₫ (Nếu phần còn lại cần thu hộ, bạn nhắn thêm \"COD ...\")\n\n");
            } else if (depositAmt > 0) {
                sb.append("• Cọc trước: ").append(formatVndNumber(depositAmt))
                        .append(" • COD thu hộ: ").append(formatVndNumber(codAmt)).append("\n\n");
            } else {
                sb.append("• COD thu hộ: ").append(formatVndNumber(codAmt)).append("\n\n");
            }
        }
        if (trackRes != null) {
            boolean found = Boolean.TRUE.equals(trackRes.get("found"));
            if (found) {
                boolean redacted = Boolean.TRUE.equals(trackRes.get("redacted"));
                sb.append("📦 Vận đơn ").append(trackRes.get("waybillCode")).append(":\n")
                        .append("• Tuyến: ").append(trackRes.get("route")).append(" | Xe: ").append(trackRes.get("vehicleType"))
                        .append(" | Tốc độ: ").append(trackRes.get("serviceSpeed")).append("\n")
                        .append("• Trạng thái: ").append(trackRes.get("status")).append(" | ETA: ").append(trackRes.get("etaLabel")).append("\n");
                if (!redacted && trackRes.get("totalShippingFeeVnd") != null) {
                    sb.append("• Phí vận chuyển: ").append(formatVndNumber(trackRes.get("totalShippingFeeVnd")))
                            .append(" | Thu hộ COD: ").append(formatVndNumber(trackRes.get("codAmountVnd"))).append("\n");
                } else {
                    sb.append("• Thông tin tài chính & PII: Được ẩn để bảo mật (xác thực 4 số cuối SĐT + CAPTCHA tại /tra-cuu để mở khóa).\n");
                }
                sb.append("• Sự kiện mới nhất: ").append(trackRes.get("latestEvent")).append("\n\n");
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
                sb.append("• So sánh gói tốc độ: Hỏa tốc ").append(formatVndNumber(cmp.get("EXPRESS")))
                        .append(" | Nhanh ").append(formatVndNumber(cmp.get("FAST")))
                        .append(" | Chuẩn ").append(formatVndNumber(cmp.get("STANDARD")));
                if (cmp.get("ECONOMY") != null) {
                    sb.append(" | Tiết kiệm ").append(formatVndNumber(cmp.get("ECONOMY")));
                }
                sb.append("\n");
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

    private static String normalize(String input) {
        return ProvinceAliasMatcher.normalize(input);
    }
}
