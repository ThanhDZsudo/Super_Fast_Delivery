package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;

@Entity
@Table(name = "system_ai_configs")
public class SystemAiConfigEntity {

    @Id
    @Column(length = 32)
    private String id = "default";

    @Column(nullable = false, length = 32)
    private String provider = "GEMINI";

    @Column(name = "model_name", nullable = false, length = 80)
    private String modelName = "gemini-2.5-flash";

    @Column(name = "encrypted_api_key", columnDefinition = "TEXT")
    private String encryptedApiKey;

    @Column(name = "masked_api_key", length = 64)
    private String maskedApiKey;

    @Column(name = "chatbot_enabled", nullable = false)
    private boolean chatbotEnabled = true;

    @Column(name = "mcp_enabled", nullable = false)
    private boolean mcpEnabled = true;

    @Column(name = "updated_by", length = 160)
    private String updatedBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }
    public String getModelName() { return modelName; }
    public void setModelName(String modelName) { this.modelName = modelName; }
    public String getEncryptedApiKey() { return encryptedApiKey; }
    public void setEncryptedApiKey(String encryptedApiKey) { this.encryptedApiKey = encryptedApiKey; }
    public String getMaskedApiKey() { return maskedApiKey; }
    public void setMaskedApiKey(String maskedApiKey) { this.maskedApiKey = maskedApiKey; }
    public boolean isChatbotEnabled() { return chatbotEnabled; }
    public void setChatbotEnabled(boolean chatbotEnabled) { this.chatbotEnabled = chatbotEnabled; }
    public boolean isMcpEnabled() { return mcpEnabled; }
    public void setMcpEnabled(boolean mcpEnabled) { this.mcpEnabled = mcpEnabled; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
