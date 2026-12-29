# Design Spec 21: AI Chatbot Widget — Pure Container-Bot Mascot Launcher, Super-Admin Key Governance & Multiline Composer UX

**Date:** 2026-12-29  
**Implemented In Commits:** `6d8fbca`, `18f15ec`, `7a7c154`, `56d3840`  
**Modules:** `public/images/ai-chatbot-avatar.jpg`, `src/components/shared/AiChatbotWidget.tsx`, `src/components/shared/__tests__/AiChatbotWidget.test.tsx`, `backend/src/main/java/com/superfast/delivery/service/AiChatbotService.java`, `AdminAiConfigController.java`

---

## 1. Intent & Why

Refine the floating AI Chatbot widget UX and security boundaries after Spec 09: guests should see a clean, instantly recognizable brand mascot launcher (`public/images/ai-chatbot-avatar.jpg`) without noisy text labels or exposed internal model identifiers (`gemini-3.8-flash` / `fast 3.8` / `NLP nội bộ`), API Key management must be strictly confined to Super Admin both in UI chrome and Backend headers, and shippers pasting multi-line delivery orders need an auto-growing multiline composer instead of a truncated single-line input box.

## 2. Architecture & Behavior

### Mascot Launcher & Clean Header (`AiChatbotWidget.tsx`)
- **Image-Only Launcher:** Floating circular button renders only `/images/ai-chatbot-avatar.jpg` (`alt` / accessible `aria-label="Mở Trợ lý AI Chatbot Super Fast Delivery"`), omitting overlaid badge text inside the launcher pill.
- **Hidden Internal Model Naming:** Chat drawer displays user-friendly branding (`"Tư vấn Logistics thông minh"`) rather than exposing model names (`gemini-3.8-flash`, `fast 3.8`, `NLP nội bộ`) on public screens.

### Strict Super-Admin API Key Governance (`AiChatbotWidget.tsx`, `AiChatbotService.java`)
- **Frontend UI Guard:** Settings button (`Cài đặt API Key Chatbot`) and BYOK key input drawer render strictly for authenticated `ADMIN` users (`isSuperAdmin`); guests, customers, drivers, and warehouse staff never see API Key controls or `localStorage` override inputs.
- **Backend Header Guard (`AiChatbotService.java`):** Evaluates `isAdminKeyManager = caller != null && "ADMIN".equals(caller.getRole()) && caller.isSuperAdmin()`. Any non-Super-Admin request attempting to inject `X-Gemini-Api-Key` receives `HTTP 403 Forbidden` (`"Chỉ Admin mới có quyền thêm hoặc sửa API Key của Chatbot."`).

### Auto-Growing Multiline Composer (`AiChatbotWidget.tsx`)
- Replaced `<input type="text">` with an auto-resizing `<textarea>` so long or multi-line pasted orders expand smoothly upward (`scrollHeight` capped cleanly with internal vertical scroll when needed) without horizontal text clipping.
- Keyboard handling: pressing `Enter` without `Shift` submits the form; `Shift+Enter` inserts a newline. Uses `<form noValidate>` with Zod schema `aiChatInputSchema`.

## 3. Verification

- `src/components/shared/__tests__/AiChatbotWidget.test.tsx`: validates image-only mascot launcher (`/images/ai-chatbot-avatar.jpg`, zero text inside launcher), zero model string leaks, hidden API key settings for guests, multiline `<textarea>` + `Enter` submit, and Super-Admin-only key management.
- `SuperFastIntegrationTests`: asserts `HTTP 403` when non-Admin callers send `X-Gemini-Api-Key` on `POST /api/ai/chat`.
