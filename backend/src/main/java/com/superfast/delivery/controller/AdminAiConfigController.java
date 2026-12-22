package com.superfast.delivery.controller;

import com.superfast.delivery.dto.AiDtos;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.AiVaultService;
import com.superfast.delivery.service.AuditService;
import com.superfast.delivery.service.DynamicRedisCacheService;
import com.superfast.delivery.service.ReferenceCatalogService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('SUPER_ADMIN')")
public class AdminAiConfigController {

    private final AiVaultService aiVaultService;
    private final DynamicRedisCacheService dynamicRedisCacheService;
    private final ReferenceCatalogService referenceCatalogService;
    private final AuditService auditService;

    public AdminAiConfigController(
            AiVaultService aiVaultService,
            DynamicRedisCacheService dynamicRedisCacheService,
            ReferenceCatalogService referenceCatalogService,
            AuditService auditService) {
        this.aiVaultService = aiVaultService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
        this.referenceCatalogService = referenceCatalogService;
        this.auditService = auditService;
    }

    @GetMapping("/ai-config")
    public ResponseEntity<Map<String, Object>> getAiConfig() {
        return ResponseEntity.ok(Map.of(
                "config", aiVaultService.getPublicOrAdminStatus(),
                "cacheTelemetry", dynamicRedisCacheService.getTelemetry()
        ));
    }

    @PutMapping("/ai-config")
    public ResponseEntity<AiDtos.AiConfigStatusDto> updateAiConfig(
            @AuthenticationPrincipal UserPrincipal superAdmin,
            @Valid @RequestBody AiDtos.UpdateAiConfigRequest req) {
        return ResponseEntity.ok(aiVaultService.updateConfig(superAdmin, req));
    }

    @PostMapping("/ai-config/test")
    public ResponseEntity<Map<String, Object>> testGemini(
            @RequestBody(required = false) Map<String, String> body) {
        String overrideKey = body != null ? body.get("apiKey") : null;
        String overrideModel = body != null ? body.get("modelName") : null;
        return ResponseEntity.ok(aiVaultService.testGeminiConnection(overrideKey, overrideModel));
    }

    @GetMapping("/cache/telemetry")
    public ResponseEntity<Map<String, Object>> cacheTelemetry() {
        return ResponseEntity.ok(dynamicRedisCacheService.getTelemetry());
    }

    @PostMapping("/cache/clear")
    public ResponseEntity<Map<String, Object>> clearAllCaches(@AuthenticationPrincipal UserPrincipal superAdmin) {
        dynamicRedisCacheService.clearAllCaches(referenceCatalogService);
        auditService.record(
                superAdmin.getFullName(),
                "SUPER_ADMIN",
                "CLEAR_ALL_CACHES",
                "cache #L1_RAM+L2_Redis",
                "Admin tổng làm mới toàn bộ Caffeine L1 RAM & Redis L2 Dynamic Cache",
                "STAFF"
        );
        return ResponseEntity.ok(Map.of(
                "message", "Đã làm mới toàn bộ L1 RAM Cache (Caffeine) và L2 Redis Cache.",
                "cacheTelemetry", dynamicRedisCacheService.getTelemetry()
        ));
    }
}
