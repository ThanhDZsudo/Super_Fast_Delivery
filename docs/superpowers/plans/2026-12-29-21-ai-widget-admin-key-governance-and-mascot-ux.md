# Implementation Plan 21: AI Chatbot Widget — Mascot Launcher, Super-Admin Key Governance & Multiline Composer

> **For agentic workers:** Backfill / reference plan matching [Design Spec 21](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-21-ai-widget-admin-key-governance-and-mascot-ux-design.md). Status: **Implemented & Verified**.

**Goal:** Deliver an uncluttered mascot-only AI launcher, hide internal model identifiers from public UI, lock Chatbot API Key entry exclusively to Super Admin across FE & BE, and provide an auto-expanding multiline `<textarea>` composer.

**Tech Stack:** React 18, Tailwind CSS, Spring Boot 3, React Hook Form + Zod, Vitest, MockMvc.

**Spec:** [2026-12-29-21-ai-widget-admin-key-governance-and-mascot-ux-design.md](file:///e:/BaiTap/Logistics/docs/superpowers/specs/2026-12-29-21-ai-widget-admin-key-governance-and-mascot-ux-design.md)

## Global Constraints
- Never render Gemini API key controls or plaintext keys to non-Admin users.
- Never allow non-Super-Admin `X-Gemini-Api-Key` override headers through `POST /api/ai/chat`.

---

### Task 1: Backend Super-Admin API Key Header Guard
**Files:** `backend/src/main/java/com/superfast/delivery/service/AiChatbotService.java`, `backend/src/test/java/com/superfast/delivery/SuperFastIntegrationTests.java`
- [x] Check `isSuperAdmin` before honoring `X-Gemini-Api-Key`; return `403 Forbidden` otherwise.
- [x] Cover unauthorized key injection in `SuperFastIntegrationTests`.

### Task 2: Image-Only Mascot Launcher, Clean Header & Multiline Textarea
**Files:** `public/images/ai-chatbot-avatar.jpg`, `src/components/shared/AiChatbotWidget.tsx`, `src/components/shared/__tests__/AiChatbotWidget.test.tsx`
- [x] Render clean image-only launcher button (`public/images/ai-chatbot-avatar.jpg`).
- [x] Hide model labels and API Key controls from non-Admin sessions.
- [x] Replace single-line `<input>` with auto-resizing `<textarea>` supporting `Enter` send and `Shift+Enter` newline.
- [x] Verify all assertions in `AiChatbotWidget.test.tsx`.
