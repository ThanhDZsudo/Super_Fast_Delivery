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
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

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
            @Valid @RequestBody AiDtos.AiChatRequest req,
            HttpServletRequest httpReq) {
        rateLimitService.checkRegisterIpLimit(httpReq.getRemoteAddr());
        return ResponseEntity.ok(aiChatbotService.chat(req, principal));
    }

    @PostMapping("/api/ai/parse-order")
    public ResponseEntity<Map<String, Object>> parseOrder(
            @Valid @RequestBody AiDtos.ParseOrderRequest req) {
        return ResponseEntity.ok(toolService.parseOrderFromText(req.text()));
    }
}
