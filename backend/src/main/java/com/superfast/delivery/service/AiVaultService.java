package com.superfast.delivery.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.config.CacheConfig;
import com.superfast.delivery.dto.AiDtos;
import com.superfast.delivery.entity.SystemAiConfigEntity;
import com.superfast.delivery.repository.SystemAiConfigRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/**
 * Stores and caches Super Admin's AI API Key encrypted at rest (AES-256-GCM).
 * Plaintext secrets are NEVER returned over REST APIs or logged to audit logs.
 */
@Service
public class AiVaultService {

    private static final String DEFAULT_ID = "default";
    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final SystemAiConfigRepository repository;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final String envDefaultModel;
    private final SecretKeySpec aesKey;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public AiVaultService(
            SystemAiConfigRepository repository,
            AuditService auditService,
            ObjectMapper objectMapper,
            @Value("${app.ai.default-model:gemini-3.8-flash}") String envDefaultModel,
            @Value("${app.ai.encryption-secret:${app.jwt.secret}}") String secret) {
        this.repository = repository;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.envDefaultModel = envDefaultModel == null || envDefaultModel.isBlank()
                ? "gemini-3.8-flash"
                : envDefaultModel.trim();
        this.aesKey = deriveAesKey(secret);
    }

    @Cacheable(CacheConfig.CACHE_AI_CONFIG_RAM)
    public AiDtos.AiConfigStatusDto getPublicOrAdminStatus() {
        SystemAiConfigEntity entity = repository.findById(DEFAULT_ID).orElse(null);
        String resolvedKey = resolvePlaintextApiKeyUncached(entity);
        boolean hasKey = !resolvedKey.isBlank();
        String masked = entity != null && entity.getMaskedApiKey() != null && !entity.getMaskedApiKey().isBlank()
                ? entity.getMaskedApiKey()
                : (hasKey ? maskKey(resolvedKey) : null);

        return new AiDtos.AiConfigStatusDto(
                entity != null ? entity.getProvider() : "GEMINI",
                entity != null ? entity.getModelName() : envDefaultModel,
                hasKey,
                masked,
                entity == null || entity.isChatbotEnabled(),
                entity == null || entity.isMcpEnabled(),
                entity != null ? entity.getUpdatedBy() : "Mặc định hệ thống",
                entity != null && entity.getUpdatedAt() != null ? entity.getUpdatedAt().toString() : Instant.now().toString()
        );
    }

    public String getDecryptedApiKey() {
        return resolvePlaintextApiKeyUncached(repository.findById(DEFAULT_ID).orElse(null));
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_AI_CONFIG_RAM, allEntries = true)
    public AiDtos.AiConfigStatusDto updateConfig(UserPrincipal superAdmin, AiDtos.UpdateAiConfigRequest req) {
        SystemAiConfigEntity entity = repository.findById(DEFAULT_ID).orElseGet(SystemAiConfigEntity::new);
        entity.setId(DEFAULT_ID);
        entity.setProvider("GEMINI");
        entity.setModelName(req.modelName().trim());
        entity.setChatbotEnabled(req.chatbotEnabled());
        entity.setMcpEnabled(req.mcpEnabled());

        if (req.clearApiKey()) {
            entity.setEncryptedApiKey("__CLEARED__");
            entity.setMaskedApiKey(null);
        } else if (req.apiKey() != null && !req.apiKey().trim().isBlank()) {
            String raw = req.apiKey().trim();
            entity.setEncryptedApiKey(encrypt(raw));
            entity.setMaskedApiKey(maskKey(raw));
        }

        entity.setUpdatedBy(superAdmin.getFullName() + " (" + superAdmin.getEmail() + ")");
        entity.setUpdatedAt(Instant.now());
        repository.save(entity);

        auditService.record(
                superAdmin.getFullName(),
                "SUPER_ADMIN",
                "UPDATE_AI_CONFIG",
                "system_ai_configs #default",
                "Cập nhật cấu hình AI Chatbot (" + entity.getModelName() + ", chatbot=" + entity.isChatbotEnabled()
                        + ", mcp=" + entity.isMcpEnabled() + ", key=" + (entity.getMaskedApiKey() != null ? entity.getMaskedApiKey() : "env/none") + ")",
                "STAFF"
        );

        return getPublicOrAdminStatus();
    }

    public Map<String, Object> testGeminiConnection(String overrideKey, String overrideModel) {
        AiDtos.AiConfigStatusDto status = getPublicOrAdminStatus();
        String apiKey = (overrideKey != null && !overrideKey.trim().isBlank())
                ? overrideKey.trim()
                : getDecryptedApiKey();
        String targetModel = (overrideModel != null && !overrideModel.trim().isBlank())
                ? overrideModel.trim()
                : status.modelName();
        if (apiKey.isBlank()) {
            return Map.of(
                    "ok", false,
                    "mode", "LOCAL_NLP_FALLBACK",
                    "message", "Chưa có Gemini API Key. Vui lòng dán key động của bạn (hệ thống không dùng key cố định) hoặc tiếp tục dùng Smart NLP nội bộ."
            );
        }
        try {
            String url = "https://generativelanguage.googleapis.com/v1beta/models/"
                    + targetModel + ":generateContent";
            String body = objectMapper.writeValueAsString(Map.of(
                    "contents", List.of(Map.of("parts", List.of(Map.of("text", "Xin chào, trả lời ngắn gọn bằng 1 câu tiếng Việt: OK.")))),
                    "generationConfig", Map.of("maxOutputTokens", 128)
            ));
            HttpRequest httpReq = HttpRequest.newBuilder(URI.create(url))
                    .header("Content-Type", "application/json")
                    .header("x-goog-api-key", apiKey)
                    .timeout(Duration.ofSeconds(15))
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> resp = httpClient.send(httpReq, HttpResponse.BodyHandlers.ofString());
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                return Map.of(
                        "ok", true,
                        "mode", targetModel,
                        "message", "Kết nối Gemini API (" + targetModel + ") thành công (HTTP " + resp.statusCode() + ")!"
                );
            }
            String apiErrMsg = objectMapper.readTree(resp.body()).path("error").path("message").asText("");
            String detail = apiErrMsg.isBlank() ? "" : " — " + apiErrMsg;
            return Map.of(
                    "ok", false,
                    "mode", targetModel,
                    "message", "Gemini API trả mã HTTP " + resp.statusCode() + detail
            );
        } catch (Exception ex) {
            return Map.of(
                    "ok", false,
                    "mode", targetModel,
                    "message", "Không kết nối được Gemini API: " + ex.getMessage()
            );
        }
    }

    private String resolvePlaintextApiKeyUncached(SystemAiConfigEntity entity) {
        if (entity != null) {
            String enc = entity.getEncryptedApiKey();
            if ("__CLEARED__".equals(enc)) {
                return "";
            }
            if (enc != null && !enc.isBlank()) {
                try {
                    return decrypt(enc);
                } catch (Exception ignored) {
                    return "";
                }
            }
        }
        return "";
    }

    public static String maskKey(String raw) {
        String s = raw == null ? "" : raw.trim();
        if (s.length() <= 8) return "••••••••";
        return s.substring(0, 5) + "••••" + s.substring(s.length() - 4);
    }

    private String encrypt(String plaintext) {
        try {
            byte[] iv = new byte[12];
            SECURE_RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, aesKey, new GCMParameterSpec(128, iv));
            byte[] encrypted = cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
            byte[] combined = new byte[iv.length + encrypted.length];
            System.arraycopy(iv, 0, combined, 0, iv.length);
            System.arraycopy(encrypted, 0, combined, iv.length, encrypted.length);
            return Base64.getEncoder().encodeToString(combined);
        } catch (Exception ex) {
            throw new IllegalStateException("Không thể mã hóa API key", ex);
        }
    }

    private String decrypt(String encoded) {
        try {
            byte[] combined = Base64.getDecoder().decode(encoded);
            byte[] iv = new byte[12];
            byte[] ciphertext = new byte[combined.length - 12];
            System.arraycopy(combined, 0, iv, 0, 12);
            System.arraycopy(combined, 12, ciphertext, 0, ciphertext.length);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, aesKey, new GCMParameterSpec(128, iv));
            return new String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8);
        } catch (Exception ex) {
            throw new IllegalStateException("Không thể giải mã API key", ex);
        }
    }

    private static SecretKeySpec deriveAesKey(String secret) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] hash = md.digest(secret.getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(hash, "AES");
        } catch (Exception ex) {
            throw new IllegalStateException(ex);
        }
    }
}
