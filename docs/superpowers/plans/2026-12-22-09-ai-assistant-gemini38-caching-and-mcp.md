# AI Copilot (Gemini 3.8 Flash), Caching & MCP Integration Plan

> **For agentic workers:** Implemented via TDD against Spec 09 (`V3` & `V5` migrations, L1 Caffeine + L2 Redis caching, AES-GCM key vault, 8 skills, and persistent chat drawer).

**Goal:** Deliver fast L1 RAM / L2 Redis cached APIs alongside a persistent, BYOK-capable `gemini-3.8-flash` AI Copilot and JSON-RPC MCP server.

**Tech Stack:** Spring Boot Cache (Caffeine + Redis), AES-256-GCM encryption, Google Gemini API (`gemini-3.8-flash`), React, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-09-ai-assistant-gemini38-caching-and-mcp-design.md`

---

### Task 1: Two-Tier Caching (`Caffeine L1` + `Redis L2`) & MCP Server
- [x] Configure `CacheConfig.java` and `ReferenceCacheService.java` with `@CacheEvict` on pricing/hub/CMS mutations.
- [x] Expose `/api/mcp` JSON-RPC 2.0 `tools/list` and `tools/call`.

### Task 2: BYOK Key Vault (`V3`), Persistent History (`V5`), `gemini-3.8-flash` & 8 Skills
- [x] Build `AiVaultService`, `AdminAiSettingsPage`, `V5` `ai_chat_messages`, and 8 grounded backend + offline fallback skills.
- [x] Verify `AiChatbotWidget.test.tsx` and `SuperFastIntegrationTests` pass green.
