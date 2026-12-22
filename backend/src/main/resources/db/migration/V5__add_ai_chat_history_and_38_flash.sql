-- V5: Persist multi-turn AI Chatbot history & migrate default Gemini model to gemini-3.8-flash

UPDATE system_ai_configs
SET model_name = 'gemini-3.8-flash'
WHERE id = 'default'
  AND model_name IN ('gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash');

CREATE TABLE IF NOT EXISTS ai_chat_messages (
    id VARCHAR(64) PRIMARY KEY,
    session_key VARCHAR(120) NOT NULL,
    role VARCHAR(16) NOT NULL,
    content TEXT NOT NULL,
    engine_used VARCHAR(80) NULL,
    tools_invoked_json TEXT NULL,
    extracted_order_json TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_session_created
    ON ai_chat_messages (session_key, created_at);
