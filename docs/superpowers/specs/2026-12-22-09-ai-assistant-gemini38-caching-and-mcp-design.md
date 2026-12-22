# Design Spec 09: AI Copilot (`Gemini 3.8 Flash`), 8 Agentic Skills, Persistent Multi-Turn Chat History, Two-Tier RAM/Redis Caching & MCP Server

**Date:** 2026-12-22  
**Modules:** `backend/src/main/java/com/superfast/delivery/service/AiAssistantService.java`, `AiVaultService.java`, `ReferenceCacheService.java`, `McpController.java`, `V3__add_ai_settings_table.sql`, `V5__add_ai_chat_history_and_38_flash.sql`, `src/components/shared/AiChatbotWidget.tsx`, `src/pages/admin/AdminAiSettingsPage.tsx`

---

## 1. Intent & Why

Accelerate page loads via two-tier caching (L1 Caffeine RAM for reference provinces/hubs/pricing/CMS and L2 Redis for live waybill lookup) while embedding an intelligent, domain-aware Logistics Copilot powered by `gemini-3.8-flash`. Admin/Sub-Admin users configure API keys dynamically via encrypted AES-GCM storage (`V3`), or visitors bring their own session key (`X-Gemini-Api-Key`), without hardcoded keys. Conversation history persists cleanly (`V5`) so follow-up questions preserve full context across reloads.

## 2. Goals & Architecture

### Goals
- **L1/L2 Caching:** `@Cacheable` Caffeine RAM (`referenceProvinces`, `referenceHubs`, `pricingRules`, `publicBanners`, `publicNews`, `aiRuntimeConfig`) + Redis waybill lookup (`waybill:track:{code}`, TTL 120s) + instant cache eviction on admin mutations.
- **Model & BYOK Vault:** Default to `gemini-3.8-flash` (`app.ai.default-model`). Encrypt stored Admin API keys with AES-256-GCM; support header `X-Gemini-Api-Key` from Copilot widget with clear source priority (`User BYOK -> Admin DB -> Offline NLP Fallback`). Never use fixed API keys.
- **8 Agentic Skills & Natural Scope:** Grounded multi-skill dispatch (`lookup_waybill`, `estimate_road_shipping`, `extract_order_from_text`, `find_nearest_hubs`, `advise_vehicle_and_cargo`, `explain_policy_and_cod`, `query_logistics_news`, `compare_speed_packages`) handling logistics, pricing, packing, routes, news, and polite multi-turn dialogue cleanly without overly rigid prompt refusals.
- **Persistent Multi-Turn History (`V5`):** Store messages in `ai_chat_messages` keyed by authenticated user or guest session (`GET/DELETE /api/ai/history`) synced with client `localStorage`.
- **MCP Endpoint (`/api/mcp`):** Expose JSON-RPC `tools/list` & `tools/call` for external AI agent integration.

### Non-Goals
- Never leak decrypted Gemini API keys in API responses or logs (`maskedKey` only).

## 3. Test Coverage

- `AiChatbotWidget.test.tsx`: verifies persistent history across remounts, `gemini-3.8-flash` badge, and dynamic BYOK key management.
- `SuperFastIntegrationTests`: validates BYOK key lifecycle (`/api/admin/ai-settings`), multi-turn history persistence/clear, natural multi-skill answers, and `/api/mcp` JSON-RPC tool execution.
