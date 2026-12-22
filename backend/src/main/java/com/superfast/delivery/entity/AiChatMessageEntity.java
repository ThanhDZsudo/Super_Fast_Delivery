package com.superfast.delivery.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "ai_chat_messages")
public class AiChatMessageEntity {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "session_key", nullable = false, length = 120)
    private String sessionKey;

    @Column(nullable = false, length = 16)
    private String role;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String content;

    @Column(name = "engine_used", length = 80)
    private String engineUsed;

    @Column(name = "tools_invoked_json", columnDefinition = "TEXT")
    private String toolsInvokedJson;

    @Column(name = "extracted_order_json", columnDefinition = "TEXT")
    private String extractedOrderJson;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSessionKey() { return sessionKey; }
    public void setSessionKey(String sessionKey) { this.sessionKey = sessionKey; }
    public String getRole() { return role; }
    public void setRole(String role) { this.role = role; }
    public String getContent() { return content; }
    public void setContent(String content) { this.content = content; }
    public String getEngineUsed() { return engineUsed; }
    public void setEngineUsed(String engineUsed) { this.engineUsed = engineUsed; }
    public String getToolsInvokedJson() { return toolsInvokedJson; }
    public void setToolsInvokedJson(String toolsInvokedJson) { this.toolsInvokedJson = toolsInvokedJson; }
    public String getExtractedOrderJson() { return extractedOrderJson; }
    public void setExtractedOrderJson(String extractedOrderJson) { this.extractedOrderJson = extractedOrderJson; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
