import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowRight,
  Bot,
  Send,
  Settings,
  Sparkles,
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

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  engineUsed?: string;
  toolsInvoked?: string[];
  extractedOrder?: Record<string, unknown> | null;
}

const DEFAULT_PROMPTS = [
  'Tra đơn SFD-2612-80005',
  'Ước tính cước Hà Nội đi Đà Nẵng 5kg dễ vỡ',
  'Giao gấp 3kg dễ vỡ từ Hà Nội vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2',
];

export function AiChatbotWidget() {
  const { state, currentUser } = useOmniLogiXStore();
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome-1',
      role: 'assistant',
      text: 'Xin chào! Mình là Trợ lý AI Super Fast Delivery. Mình có thể tra cứu vận đơn từ Redis Cache, ước tính cước từ bảng giá RAM, tìm bưu cục 63 Tỉnh và bóc tách tin nhắn tạo đơn nhanh.',
      engineUsed: 'AI_GROUNDED',
      toolsInvoked: ['RAM 63 Tỉnh', 'Redis L2'],
    },
  ]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<AiChatInputValues>({
    resolver: zodResolver(aiChatInputSchema),
    mode: 'onSubmit',
    defaultValues: { message: '' },
  });

  const sendMessageText = async (rawText: string) => {
    const clean = rawText.trim();
    if (clean.length < 2) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    reset({ message: '' });

    try {
      const res = await backendApi.chatWithAi(clean);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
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
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: local.reply,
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
    if (parsed.receiverName) params.set('receiverName', String(parsed.receiverName));
    if (parsed.receiverPhone) params.set('receiverPhone', String(parsed.receiverPhone));
    if (parsed.receiverAddress) params.set('receiverAddress', String(parsed.receiverAddress));
    if (parsed.cargoType) params.set('cargoType', String(parsed.cargoType));
    if (parsed.codAmount) params.set('codAmount', String(parsed.codAmount));
    setOpen(false);
    navigate(`/portal/orders/create?${params.toString()}`);
  };

  return (
    <div className="fixed right-5 bottom-5 z-40">
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Mở Trợ lý AI Chatbot Super Fast Delivery"
          className="inline-flex h-12 items-center gap-2 rounded-full bg-gradient-to-r from-[#0F4C81] to-[#0B3A63] px-4 text-xs font-bold text-white shadow-xl ring-2 ring-[#F97316]/60 transition hover:scale-[1.02]"
        >
          <Sparkles className="h-4 w-4 text-[#F97316]" />
          <span>Trợ lý AI Super Fast</span>
        </button>
      )}

      {open && (
        <div className="flex h-[540px] w-[390px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between bg-gradient-to-r from-[#0F4C81] to-[#0B3A63] px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15">
                <Bot className="h-4 w-4 text-[#F97316]" />
              </div>
              <div>
                <div className="text-xs font-extrabold">
                  AI Copilot &amp; MCP Tools
                </div>
                <div className="text-[10px] text-slate-200">
                  RAM Caffeine + Redis L2 + Gemini Ready
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {currentUser?.isSuperAdmin && (
                <Link
                  to="/admin/ai-settings"
                  onClick={() => setOpen(false)}
                  title="Cấu hình Gemini API Key"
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

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-[#F8FAFC] p-3.5 text-xs">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 leading-relaxed whitespace-pre-line shadow-2xs ${
                    m.role === 'user'
                      ? 'bg-[#0F4C81] text-white'
                      : 'border border-[#E2E8F0] bg-white text-[#0F172A]'
                  }`}
                >
                  {m.text}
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

                {m.role === 'assistant' && (m.engineUsed || m.toolsInvoked?.length) && (
                  <div className="mt-1 flex flex-wrap gap-1 text-[10px] text-[#64748B]">
                    {m.engineUsed && (
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono font-semibold text-[#0F4C81]">
                        {m.engineUsed}
                      </span>
                    )}
                    {m.toolsInvoked?.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Quick Prompt Chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#E2E8F0] bg-white px-3 py-2">
            {DEFAULT_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessageText(q)}
                className="shrink-0 rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-2.5 py-1 text-[10px] font-semibold text-[#0F4C81] hover:border-[#0F4C81] hover:bg-[#EFF6FF]"
              >
                {q.length > 34 ? `${q.slice(0, 34)}...` : q}
              </button>
            ))}
          </div>

          {/* Input Form (noValidate + RHF + Zod) */}
          <div className="border-t border-[#E2E8F0] bg-white p-3">
            <form
              noValidate
              onSubmit={handleSubmit((v) => sendMessageText(v.message))}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                placeholder="Hỏi mã đơn, cước, kho hoặc dán tin tạo đơn..."
                {...register('message')}
                className={`h-9 flex-1 rounded-xl border px-3 text-xs focus:outline-hidden ${errorInputClass(Boolean(errors.message))}`}
              />
              <button
                type="submit"
                disabled={isSubmitting}
                aria-label="Gửi tin nhắn AI"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F97316] text-white hover:bg-[#EA580C] disabled:opacity-60"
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
