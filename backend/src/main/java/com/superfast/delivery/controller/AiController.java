package com.superfast.delivery.controller;

import com.superfast.delivery.dto.AiDtos;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.AiChatbotService;
import com.superfast.delivery.service.AiVaultService;
import com.superfast.delivery.service.LogisticsAiToolService;
import com.superfast.delivery.service.RateLimitService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
public class AiController {

    private final AiChatbotService aiChatbotService;
    private final AiVaultService aiVaultService;
    private final LogisticsAiToolService toolService;
    private final RateLimitService rateLimitService;

    public AiController(
            AiChatbotService aiChatbotService,
            AiVaultService aiVaultService,
            LogisticsAiToolService toolService,
            RateLimitService rateLimitService) {
        this.aiChatbotService = aiChatbotService;
        this.aiVaultService = aiVaultService;
        this.toolService = toolService;
        this.rateLimitService = rateLimitService;
    }

    @GetMapping("/api/public/ai-status")
    public ResponseEntity<Map<String, Object>> publicAiStatus() {
        AiDtos.AiConfigStatusDto status = aiVaultService.getPublicOrAdminStatus();
        return ResponseEntity.ok(Map.of(
                "provider", status.provider(),
                "modelName", status.modelName(),
                "hasApiKey", status.hasApiKey(),
                "chatbotEnabled", status.chatbotEnabled(),
                "mcpEnabled", status.mcpEnabled()
        ));
    }

    @PostMapping("/api/ai/chat")
    public ResponseEntity<AiDtos.AiChatResponse> chat(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestHeader(value = "X-Gemini-Api-Key", required = false) String dynamicApiKey,
            @Valid @RequestBody AiDtos.AiChatRequest req,
            HttpServletRequest httpReq) {
        String forwardedFor = httpReq.getHeader("X-Forwarded-For");
        String clientIp = (forwardedFor != null && !forwardedFor.isBlank())
                ? forwardedFor.split(",")[0].trim()
                : httpReq.getRemoteAddr();
        String chatLimitKey = principal != null
                ? "user:" + principal.getId()
                : "guest:" + clientIp + ":" + (req.sessionId() != null ? req.sessionId() : "default");
        rateLimitService.checkAiChatLimit(chatLimitKey);
        return ResponseEntity.ok(aiChatbotService.chat(req, principal, dynamicApiKey));
    }

    @GetMapping("/api/ai/history")
    public ResponseEntity<List<AiDtos.AiChatMessageDto>> getChatHistory(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String sessionId) {
        return ResponseEntity.ok(aiChatbotService.listHistory(principal, sessionId));
    }

    @DeleteMapping("/api/ai/history")
    public ResponseEntity<Map<String, Object>> clearChatHistory(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam(required = false) String sessionId) {
        aiChatbotService.clearHistory(principal, sessionId);
        return ResponseEntity.ok(Map.of("ok", true, "message", "Đã xóa lịch sử trò chuyện."));
    }

    @PostMapping("/api/ai/parse-order")
    public ResponseEntity<Map<String, Object>> parseOrder(
            @Valid @RequestBody AiDtos.ParseOrderRequest req) {
        return ResponseEntity.ok(toolService.parseOrderFromText(req.text()));
    }
}
