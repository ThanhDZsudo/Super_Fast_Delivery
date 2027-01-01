import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  RotateCcw,
  Send,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { backendApi } from '../../services/apiClient';
import { runOfflineAiChatFallback } from '../../utils/aiLocalParser';
import { FieldError } from '../ui/FieldError';
import {
  aiChatInputSchema,
  errorInputClass,
  type AiChatInputValues,
} from '../../validation/schemas';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  engineUsed?: string;
  toolsInvoked?: string[];
  extractedOrder?: Record<string, unknown> | null;
}

const DEFAULT_PROMPTS = [
  'Tra đơn SFD-2612-80005',
  'Tuyến Hà Nội đến Hồ Chí Minh',
  'Tư vấn chọn xe & đóng gói hàng dễ vỡ',
  'Chính sách chiết khấu Shop & hoàn hàng',
  'Tin tức logistics mới hôm nay',
  'Giao gấp 3kg dễ vỡ từ Hà Nội vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2',
];

import { isOptimizationCookieAllowed } from '../../utils/cookieConsentStorage';

const CHAT_GUEST_SESSION_KEY = 'sfd_ai_guest_session_v1';
const CHAT_HISTORY_PREFIX = 'sfd_ai_chat_history_v1_';
const DYNAMIC_KEY_STORAGE = 'sfd_ai_dynamic_gemini_key_v1';
const MAX_STORED_MESSAGES = 60;

function formatNowTime(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function formatIsoTime(iso?: string): string {
  if (!iso) return formatNowTime();
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return formatNowTime();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function getOrCreateGuestSessionId(): string {
  try {
    const allowOpt = isOptimizationCookieAllowed();
    const existing = allowOpt
      ? window.localStorage.getItem(CHAT_GUEST_SESSION_KEY) ??
        window.sessionStorage.getItem(CHAT_GUEST_SESSION_KEY)
      : window.sessionStorage.getItem(CHAT_GUEST_SESSION_KEY);
    if (existing) return existing;
    const generated = `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    if (allowOpt) {
      window.localStorage.setItem(CHAT_GUEST_SESSION_KEY, generated);
    } else {
      window.sessionStorage.setItem(CHAT_GUEST_SESSION_KEY, generated);
    }
    return generated;
  } catch {
    return 'guest-default';
  }
}

function createWelcomeMessage(): ChatMessage {
  return {
    id: 'welcome-1',
    role: 'assistant',
    text: 'Xin chào! Mình là Trợ lý AI Super Fast Delivery. Mình lưu toàn bộ lịch sử trò chuyện để hỗ trợ bạn tra cứu vận đơn, xem tuyến & cước đường bộ 34 Tỉnh/TP, tìm bưu cục thực tế và bóc tách tạo đơn nhanh.',
    timestamp: formatNowTime(),
    toolsInvoked: ['Tra vận đơn', 'Tuyến & cước', 'Tìm bưu cục'],
  };
}

function loadHistoryFromStorage(storageKey: string): ChatMessage[] {
  try {
    const raw = isOptimizationCookieAllowed()
      ? window.localStorage.getItem(storageKey) ??
        window.sessionStorage.getItem(storageKey)
      : window.sessionStorage.getItem(storageKey);
    if (!raw) return [createWelcomeMessage()];
    const parsed = JSON.parse(raw) as ChatMessage[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createWelcomeMessage()];
    }
    return parsed;
  } catch {
    return [createWelcomeMessage()];
  }
}

function loadDynamicKey(): string {
  try {
    return window.localStorage.getItem(DYNAMIC_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function AiChatbotWidget() {
  const { state, currentUser } = useOmniLogiXStore();
  const navigate = useNavigate();

  const canManageAiKey =
    currentUser?.role === 'ADMIN' && Boolean(currentUser.isSuperAdmin);

  const guestSessionId = useMemo(() => getOrCreateGuestSessionId(), []);
  const storageKey = `${CHAT_HISTORY_PREFIX}${currentUser?.id ?? guestSessionId}`;

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadHistoryFromStorage(storageKey),
  );
  const [activeModel, setActiveModel] = useState('gemini-3.8-flash');
  const [serverHasKey, setServerHasKey] = useState(false);
  const [dynamicKey, setDynamicKey] = useState<string>(loadDynamicKey);
  const [keyDraft, setKeyDraft] = useState<string>(loadDynamicKey);
  const [showKeyPanel, setShowKeyPanel] = useState(false);
  const [revealKey, setRevealKey] = useState(false);
  const [keyNotice, setKeyNotice] = useState<string | null>(null);

  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Reload per-user / guest conversation history on account switch + sync backend history
  useEffect(() => {
    const localSnapshot = loadHistoryFromStorage(storageKey);
    setMessages(localSnapshot);

    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (mode === 'test') return;

    let alive = true;
    Promise.allSettled([
      backendApi.getPublicAiStatus(),
      backendApi.getAiHistory(currentUser ? undefined : guestSessionId),
    ]).then(([statusRes, historyRes]) => {
      if (!alive) return;
      if (statusRes.status === 'fulfilled') {
        if (statusRes.value.modelName) {
          setActiveModel(statusRes.value.modelName);
        }
        setServerHasKey(Boolean(statusRes.value.hasApiKey));
      }
      if (
        historyRes.status === 'fulfilled' &&
        Array.isArray(historyRes.value) &&
        historyRes.value.length > 0
      ) {
        const mapped: ChatMessage[] = historyRes.value.map((m) => ({
          id: m.id,
          role: m.role === 'user' ? 'user' : 'assistant',
          text: m.content,
          timestamp: formatIsoTime(m.createdAt),
          engineUsed: m.engineUsed,
          toolsInvoked: m.toolsInvoked,
          extractedOrder: m.extractedOrder ?? null,
        }));
        setMessages([createWelcomeMessage(), ...mapped.slice(-MAX_STORED_MESSAGES)]);
      }
    });

    return () => {
      alive = false;
    };
  }, [storageKey, currentUser, guestSessionId]);

  // Persist history continuously (to localStorage when optimization accepted, or tab sessionStorage otherwise)
  useEffect(() => {
    try {
      const trimmed = messages.slice(-MAX_STORED_MESSAGES);
      const serialized = JSON.stringify(trimmed);
      if (isOptimizationCookieAllowed()) {
        window.localStorage.setItem(storageKey, serialized);
        window.sessionStorage.removeItem(storageKey);
      } else {
        window.sessionStorage.setItem(storageKey, serialized);
        window.localStorage.removeItem(storageKey);
      }
    } catch {
      // Ignore quota errors cleanly
    }
  }, [messages, storageKey]);

  // Scroll cleanly to latest message when opened or updated
  useEffect(() => {
    if (open && typeof bottomRef.current?.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AiChatInputValues>({
    resolver: zodResolver(aiChatInputSchema),
    mode: 'onSubmit',
    defaultValues: { message: '' },
  });

  const messageValue = watch('message');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const { ref: registerMsgRef, ...messageFieldProps } = register('message');

  // Auto-grow chat textarea vertically up to 120px as text wraps or spans multiple lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(38, Math.min(el.scrollHeight, 120))}px`;
  }, [messageValue, open]);

  const handleSaveDynamicKey = async () => {
    if (!canManageAiKey) return;
    const clean = keyDraft.trim();
    setDynamicKey(clean);
    try {
      if (clean) {
        window.localStorage.setItem(DYNAMIC_KEY_STORAGE, clean);
      } else {
        window.localStorage.removeItem(DYNAMIC_KEY_STORAGE);
      }
    } catch {
      // ignore
    }
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (mode !== 'test' && clean) {
      try {
        await backendApi.updateAdminAiConfig({
          modelName: activeModel,
          apiKey: clean,
          clearApiKey: false,
          chatbotEnabled: true,
          mcpEnabled: true,
        });
        setServerHasKey(true);
        setKeyNotice('Admin đã lưu & mã hóa Gemini API Key cho toàn hệ thống.');
        return;
      } catch {
        // fallback notice below
      }
    }
    setKeyNotice(
      clean
        ? 'Admin đã cập nhật Gemini API Key.'
        : 'Đã xóa API Key khỏi bộ nhớ tạm.',
    );
  };

  const handleClearDynamicKey = async () => {
    if (!canManageAiKey) return;
    setKeyDraft('');
    setDynamicKey('');
    try {
      window.localStorage.removeItem(DYNAMIC_KEY_STORAGE);
    } catch {
      // ignore
    }
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (mode !== 'test') {
      try {
        await backendApi.updateAdminAiConfig({
          modelName: activeModel,
          apiKey: '',
          clearApiKey: true,
          chatbotEnabled: true,
          mcpEnabled: true,
        });
        setServerHasKey(false);
      } catch {
        // ignore offline
      }
    }
    setKeyNotice('Đã gỡ Gemini API Key — chuyển về chế độ Smart NLP.');
  };

  const handleClearConversation = async () => {
    const fresh = [createWelcomeMessage()];
    setMessages(fresh);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
    if (mode !== 'test') {
      try {
        await backendApi.clearAiHistory(currentUser ? undefined : guestSessionId);
      } catch {
        // Offline safe
      }
    }
  };

  const sendMessageText = async (rawText: string) => {
    const clean = rawText.trim();
    if (clean.length < 2) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: formatNowTime(),
    };
    const priorTurns = messages
      .filter((m) => m.id !== 'welcome-1')
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    reset({ message: '' });

    try {
      const mode = (import.meta as unknown as { env?: { MODE?: string } }).env?.MODE;
      if (mode === 'test') {
        throw new Error('offline-test-mode');
      }
      const res = await backendApi.chatWithAi({
        message: clean,
        history: priorTurns,
        sessionId: currentUser ? undefined : guestSessionId,
        apiKey: canManageAiKey ? dynamicKey || undefined : undefined,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          timestamp: formatNowTime(),
          engineUsed: res.engineUsed,
          toolsInvoked: res.toolsInvoked,
          extractedOrder: res.extractedOrder ?? null,
        },
      ]);
    } catch {
      const local = runOfflineAiChatFallback(clean, {
        provinces: state.provinces,
        hubs: state.hubs,
        orders: state.orders,
        newsArticles: state.newsArticles,
        history: priorTurns.map((t) => ({
          role: t.role === 'user' ? 'user' : 'assistant',
          content: t.content,
        })),
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: local.reply,
          timestamp: formatNowTime(),
          engineUsed: 'SMART_NLP_OFFLINE',
          toolsInvoked: local.toolsInvoked,
          extractedOrder: local.extractedOrder,
        },
      ]);
    }
  };

  const handleOpenCreateFromParsed = (parsed: Record<string, unknown>) => {
    const params = new URLSearchParams();
    if (parsed.originProvinceId) params.set('origin', String(parsed.originProvinceId));
    if (parsed.destProvinceId) params.set('dest', String(parsed.destProvinceId));
    if (parsed.actualWeightKg) params.set('weight', String(parsed.actualWeightKg));
    if (parsed.serviceSpeed) params.set('speed', String(parsed.serviceSpeed));
    if (parsed.vehicleType) params.set('vehicle', String(parsed.vehicleType));
    if (
      parsed.receiverName &&
      parsed.hasReceiverName !== false &&
      String(parsed.receiverName) !== 'Khách nhận hàng'
    ) {
      params.set('receiverName', String(parsed.receiverName));
    }
    if (
      parsed.receiverPhone &&
      parsed.hasPhone !== false &&
      String(parsed.receiverPhone) !== '0987654321'
    ) {
      params.set('receiverPhone', String(parsed.receiverPhone));
    }
    if (parsed.receiverAddress) params.set('receiverAddress', String(parsed.receiverAddress));
    if (parsed.cargoType) params.set('cargoType', String(parsed.cargoType));
    if (parsed.codAmount) params.set('codAmount', String(parsed.codAmount));
    setOpen(false);
    navigate(`/portal/orders/create?${params.toString()}`);
  };

  const userMsgCount = messages.filter((m) => m.id !== 'welcome-1').length;

  return (
    <div className="fixed right-5 bottom-5 z-40">
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở Trợ lý AI Chatbot Super Fast Delivery"
          title="Trợ lý AI Super Fast"
          className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#0F4C81] p-0 shadow-xl ring-2 ring-[#F97316] transition-transform duration-200 hover:scale-105"
        >
          <img
            src="/images/ai-chatbot-avatar.jpg"
            alt="Trợ lý AI Super Fast"
            className="h-full w-full rounded-full object-cover"
          />
          {userMsgCount > 0 && (
            <span className="absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#F97316] px-1 text-[10px] font-extrabold text-white ring-2 ring-white dark:ring-[#0B1120]">
              {userMsgCount}
            </span>
          )}
        </button>
      )}

      {open && (
        <div className="flex h-[560px] w-[400px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl dark:border-slate-700 dark:bg-[#111827]">
          {/* Header */}
          <div className="flex items-center justify-between bg-gradient-to-r from-[#0F4C81] to-[#0B3A63] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <img
                src="/images/ai-chatbot-avatar.jpg"
                alt="Super Fast AI Bot"
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-2 ring-white/30"
              />
              <div>
                <div className="text-xs font-extrabold">
                  Trợ lý AI Super Fast
                </div>
                <div className="text-[10px] text-slate-200">
                  Tư vấn Logistics thông minh • Lưu lịch sử
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {canManageAiKey && (
                <button
                  type="button"
                  onClick={() => {
                    setShowKeyPanel((v) => !v);
                    setKeyNotice(null);
                  }}
                  aria-label="Cài đặt API Key Chatbot"
                  title="Chỉ Admin: Thêm hoặc sửa Gemini API Key"
                  className={`rounded-lg p-1.5 transition ${
                    dynamicKey || serverHasKey
                      ? 'bg-emerald-500/30 text-emerald-100 hover:bg-emerald-500/40'
                      : 'bg-white/15 text-white hover:bg-white/25'
                  }`}
                >
                  <KeyRound className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleClearConversation()}
                aria-label="Xóa lịch sử trò chuyện"
                title="Bắt đầu cuộc trò chuyện mới (Xóa lịch sử)"
                className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
              {canManageAiKey && (
                <Link
                  to="/admin/ai-settings"
                  onClick={() => setOpen(false)}
                  title="Cấu hình Gemini API Key hệ thống"
                  className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
                >
                  <Settings className="h-4 w-4" />
                </Link>
              )}
              <button
                type="button"
                aria-label="Đóng Trợ lý AI"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Admin-Only API Key Panel */}
          {canManageAiKey && showKeyPanel && (
            <div className="border-b border-[#E2E8F0] bg-[#EFF6FF] p-3 text-xs dark:border-slate-700 dark:bg-sky-950/40">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#0F4C81] dark:text-sky-300">
                  API Key hệ thống (Chỉ Admin)
                </span>
                <span className="shrink-0 text-[10px] text-[#475569] dark:text-slate-400">
                  Mã hóa AES-256
                </span>
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <div className="relative flex-1">
                  <input
                    type={revealKey ? 'text' : 'password'}
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    placeholder="Dán AIza... của hệ thống"
                    className="h-8 w-full rounded-lg border border-[#CBD5E1] bg-white pr-8 pl-2.5 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    aria-label="Hiện/ẩn key"
                    onClick={() => setRevealKey((v) => !v)}
                    className="absolute top-2 right-2 text-[#64748B]"
                  >
                    {revealKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => void handleSaveDynamicKey()}
                  className="h-8 rounded-lg bg-[#0F4C81] px-2.5 text-[11px] font-bold text-white hover:bg-[#0B3A63]"
                >
                  Lưu Key
                </button>
                {(dynamicKey || serverHasKey) && (
                  <button
                    type="button"
                    aria-label="Xóa key Chatbot"
                    onClick={() => void handleClearDynamicKey()}
                    className="inline-flex h-8 items-center rounded-lg border border-red-200 bg-white px-2 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              {keyNotice && (
                <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
                  {keyNotice}
                </p>
              )}
            </div>
          )}

          {/* Messages */}
          <div className="thin-scroll flex-1 space-y-3 overflow-y-auto bg-[#F8FAFC] p-3.5 text-xs dark:bg-[#0B1120]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`flex max-w-[92%] items-end gap-2 ${
                    m.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  {m.role === 'assistant' && (
                    <img
                      src="/images/ai-chatbot-avatar.jpg"
                      alt=""
                      aria-hidden="true"
                      className="mb-0.5 h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-[#CBD5E1] dark:ring-slate-600"
                    />
                  )}
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line shadow-2xs ${
                      m.role === 'user'
                        ? 'bg-[#0F4C81] text-white'
                        : 'border border-[#E2E8F0] bg-white text-[#0F172A] dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-100'
                    }`}
                  >
                    {m.text}
                  </div>
                </div>

                {m.role === 'assistant' && m.extractedOrder && (
                  <button
                    type="button"
                    onClick={() => handleOpenCreateFromParsed(m.extractedOrder!)}
                    className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-[#F97316] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#EA580C]"
                  >
                    Điền vào form Tạo đơn ngay
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}

                <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-[#64748B] dark:text-slate-400">
                  {m.timestamp && <span>{m.timestamp}</span>}
                  {m.role === 'assistant' &&
                    m.toolsInvoked?.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      >
                        {t}
                      </span>
                    ))}
                </div>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          {/* Quick Prompt Chips */}
          <div className="thin-scroll flex gap-1.5 overflow-x-auto border-t border-[#E2E8F0] bg-white px-3 py-2 dark:border-slate-700 dark:bg-[#111827]">
            {DEFAULT_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessageText(q)}
                className="shrink-0 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[10px] font-semibold text-[#0F4C81] transition-colors hover:border-[#0F4C81] hover:bg-[#EFF6FF] dark:border-slate-700 dark:bg-slate-800 dark:text-sky-300 dark:hover:border-sky-500 dark:hover:bg-slate-700"
              >
                {q.length > 34 ? `${q.slice(0, 34)}...` : q}
              </button>
            ))}
          </div>

          {/* Input Form (noValidate + RHF + Zod, multiline auto-grow upward) */}
          <div className="border-t border-[#E2E8F0] bg-white p-3 dark:border-slate-700 dark:bg-[#111827]">
            <form
              noValidate
              onSubmit={handleSubmit((v) => sendMessageText(v.message))}
              className="flex items-end gap-2"
            >
              <textarea
                rows={1}
                placeholder="Hỏi mã đơn, cước, kho hoặc dán tin tạo đơn..."
                {...messageFieldProps}
                ref={(el) => {
                  registerMsgRef(el);
                  textareaRef.current = el;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmit((v) => sendMessageText(v.message))();
                  }
                }}
                className={`thin-scroll min-h-[38px] max-h-[120px] flex-1 resize-none overflow-y-auto rounded-xl border px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words focus:outline-hidden ${errorInputClass(Boolean(errors.message))}`}
              />
              <button
                type="submit"
                disabled={isSubmitting}
                aria-label="Gửi tin nhắn AI"
                className="inline-flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl bg-[#F97316] text-white hover:bg-[#EA580C] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
            <FieldError message={errors.message?.message} />
          </div>
        </div>
      )}
    </div>
  );
}
