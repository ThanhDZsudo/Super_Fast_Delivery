-- V3: AI Chatbot & MCP Server configuration managed by Super Admin

CREATE TABLE IF NOT EXISTS system_ai_configs (
    id VARCHAR(32) PRIMARY KEY,
    provider VARCHAR(32) NOT NULL DEFAULT 'GEMINI',
    model_name VARCHAR(80) NOT NULL DEFAULT 'gemini-2.5-flash',
    encrypted_api_key TEXT NULL,
    masked_api_key VARCHAR(64) NULL,
    chatbot_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    mcp_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    updated_by VARCHAR(160) NULL,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);
