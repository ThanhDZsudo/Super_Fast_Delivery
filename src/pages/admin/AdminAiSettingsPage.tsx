import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Bot,
  CheckCircle2,
  Cpu,
  Database,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { FieldError } from '../../components/ui/FieldError';
import { KpiCard } from '../../components/ui/KpiCard';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { PageLoadingScreen } from '../../components/ui/PageLoadingScreen';
import {
  backendApi,
  getAuthToken,
  type AiConfigStatusDto,
  type CacheTelemetryDto,
} from '../../services/apiClient';
import {
  aiConfigFormSchema,
  errorInputClass,
  type AiConfigFormValues,
} from '../../validation/schemas';

const GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Nhanh & Tối ưu — Mặc định)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Siêu nhẹ & Tiết kiệm)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Đa nhiệm tốc độ cao)' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Suy luận phức tạp & Tối ưu tuyến)' },
];

export function AdminAiSettingsPage() {
  const { currentUser } = useOmniLogiXStore();
  const [showKey, setShowKey] = useState(false);
  const [config, setConfig] = useState<AiConfigStatusDto>({
    provider: 'GEMINI',
    modelName: 'gemini-3.8-flash',
    hasApiKey: false,
    maskedApiKey: null,
    chatbotEnabled: true,
    mcpEnabled: true,
    updatedBy: 'Mặc định hệ thống',
  });
  const [telemetry, setTelemetry] = useState<CacheTelemetryDto | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [isLoadingConfig, setIsLoadingConfig] = useState(() => Boolean(getAuthToken()));

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AiConfigFormValues>({
    resolver: zodResolver(aiConfigFormSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    defaultValues: {
      modelName: 'gemini-3.8-flash',
      apiKey: '',
      chatbotEnabled: true,
      mcpEnabled: true,
    },
  });

  const loadConfig = useCallback(async () => {
    if (!getAuthToken()) {
      setIsLoadingConfig(false);
      return;
    }
    setIsLoadingConfig(true);
    try {
      const data = await backendApi.getAdminAiConfig();
      setConfig(data.config);
      setTelemetry(data.cacheTelemetry);
      setValue('modelName', data.config.modelName);
      setValue('chatbotEnabled', data.config.chatbotEnabled);
      setValue('mcpEnabled', data.config.mcpEnabled);
    } catch {
      // Offline mode fallback telemetry preview
    } finally {
      setIsLoadingConfig(false);
    }
  }, [setValue]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const onSave = async (values: AiConfigFormValues) => {
    setNotice(null);
    setErrorMsg(null);
    setTestResult(null);
    try {
      const updated = await backendApi.updateAdminAiConfig({
        modelName: values.modelName,
        apiKey: values.apiKey?.trim() || undefined,
        clearApiKey: false,
        chatbotEnabled: values.chatbotEnabled,
        mcpEnabled: values.mcpEnabled,
      });
      setConfig(updated);
      setValue('apiKey', '');
      setNotice(
        updated.hasApiKey
          ? `Đã mã hóa AES-256 và lưu Gemini API Key (${updated.maskedApiKey}) thành công.`
          : 'Đã lưu cấu hình AI Chatbot & MCP Server.',
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Cần đăng nhập Admin tổng kết nối Backend để lưu API Key.',
      );
    }
  };

  const handleClearKey = async () => {
    setNotice(null);
    setErrorMsg(null);
    try {
      const updated = await backendApi.updateAdminAiConfig({
        modelName: config.modelName,
        apiKey: '',
        clearApiKey: true,
        chatbotEnabled: config.chatbotEnabled,
        mcpEnabled: config.mcpEnabled,
      });
      setConfig(updated);
      setNotice('Đã xóa API Key đã lưu. Hệ thống tự chuyển về Smart NLP nội bộ.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa API Key.');
    }
  };

  const handleTestConnection = async () => {
    setTestResult(null);
    try {
      const typedKey = watch('apiKey')?.trim();
      const selectedModel = watch('modelName')?.trim();
      const res = await backendApi.testAdminAiConnection({
        apiKey: typedKey || undefined,
        modelName: selectedModel || undefined,
      });
      setTestResult({ ok: res.ok, message: res.message });
    } catch (err) {
      setTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Lỗi kiểm tra kết nối Gemini.',
      });
    }
  };

  const handleFlushCaches = async () => {
    setNotice(null);
    try {
      const res = await backendApi.clearAdminCaches();
      setTelemetry(res.cacheTelemetry);
      setNotice(res.message);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể làm mới cache.');
    }
  };

  const mcpSnippet = JSON.stringify(
    {
      mcpServers: {
        'super-fast-delivery': {
          url: 'http://localhost:8080/api/mcp',
          transport: 'streamable-http',
          headers: {
            Authorization: 'Bearer <YOUR_JWT_TOKEN>',
          },
        },
      },
    },
    null,
    2,
  );

  return (
    <AdminLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-extrabold text-[#0F172A]">
                Cấu hình Trợ lý AI Chatbot, MCP Server &amp; Cache 2 tầng (RAM + Redis)
              </h1>
              <ToneBadge tone="navy">Chỉ Admin Tổng</ToneBadge>
            </div>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Admin tổng ({currentUser?.email}) tự dán API Key Gemini (mã hóa AES-256 trên máy chủ) và theo dõi bộ nhớ RAM / Redis tăng tốc tải trang.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFlushCaches}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#0F4C81] bg-[#EFF6FF] px-4 text-xs font-bold text-[#0F4C81] hover:bg-[#DBEAFE]"
          >
            <RefreshCw className="h-4 w-4" />
            Làm mới toàn bộ Cache RAM &amp; Redis
          </button>
        </header>

        {isLoadingConfig && (
          <PageLoadingScreen
            variant="inline"
            label="Đang tải cấu hình AI & bộ nhớ Cache RAM/Redis..."
          />
        )}

        {/* Cache KPI Cards */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <KpiCard
            title="L1 Cache trên RAM (Caffeine)"
            value={`${telemetry?.l1Ram.totalEntries ?? 5} nhóm`}
            subtitle={`34 Tỉnh/TP, Kho thực tế, Bảng giá • Hits: ${telemetry?.l1Ram.hits ?? 0}`}
            accent="navy"
            icon={<Cpu className="h-4 w-4 text-[#0F4C81]" />}
          />
          <KpiCard
            title="L2 Cache Động (Redis)"
            value={telemetry?.l2Redis.redisConnected ? 'Redis Online' : 'In-Memory TTL'}
            subtitle={`Tracking, Đơn KH, Admin • Hits: ${telemetry?.l2Redis.hits ?? 0}`}
            accent="orange"
            icon={<Database className="h-4 w-4 text-[#F97316]" />}
          />
          <KpiCard
            title="Trạng thái Gemini API Key"
            value={config.hasApiKey ? 'Đã cấu hình' : 'Chưa dán Key'}
            subtitle={config.maskedApiKey || 'Đang dùng Smart NLP nội bộ'}
            accent="green"
            icon={<KeyRound className="h-4 w-4 text-emerald-700" />}
          />
          <KpiCard
            title="MCP Server (/api/mcp)"
            value={config.mcpEnabled ? 'Đang bật (8 Skills)' : 'Đang tắt'}
            subtitle="JSON-RPC 2.0 • Tra cứu / Giá / Xe / CS / Tin tức"
            accent="navy"
            icon={<Bot className="h-4 w-4 text-[#0F4C81]" />}
          />
        </div>

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-[#DC2626]"
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT: Super Admin API Key Vault Form */}
          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xs lg:col-span-6">
            <div className="flex items-center gap-2 border-b border-[#E2E8F0] pb-3">
              <Sparkles className="h-5 w-5 text-[#F97316]" />
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Cấu hình API Key Chatbot (Google Gemini)
              </h2>
            </div>

            <form
              noValidate
              onSubmit={handleSubmit(onSave)}
              className="mt-4 space-y-4 text-xs"
            >
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-[#0F4C81]">
                <strong>Không dùng key cố định:</strong> Hệ thống không gắn cứng key trong mã nguồn hay biến môi trường. Key bạn dán tại đây được mã hóa{' '}
                <code>AES-256-GCM</code> trên Backend (người dùng cũng có thể tự dán key động riêng ngay trên khung chat); khi chưa có key, Chatbot chạy bằng Smart NLP nội bộ.
              </div>

              <div>
                <label className="mb-1 block font-semibold text-[#0F172A]">
                  Model Gemini sử dụng
                </label>
                <select
                  {...register('modelName')}
                  className={`h-10 w-full rounded-lg border bg-white px-3 text-xs font-semibold focus:outline-hidden ${errorInputClass(Boolean(errors.modelName))}`}
                >
                  {GEMINI_MODELS.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <FieldError message={errors.modelName?.message} />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="admin-gemini-key" className="font-semibold text-[#0F172A]">
                    Dán Gemini API Key mới (để trống nếu giữ nguyên key cũ)
                  </label>
                  {config.hasApiKey && (
                    <span className="font-mono text-[11px] font-bold text-emerald-700">
                      Hiện tại: {config.maskedApiKey}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="admin-gemini-key"
                    type={showKey ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="Dán AIza... vào đây"
                    {...register('apiKey')}
                    className={`h-10 w-full rounded-lg border pr-10 pl-3 font-mono text-xs focus:outline-hidden ${errorInputClass(Boolean(errors.apiKey))}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((v) => !v)}
                    aria-label="Hiện/ẩn API Key"
                    className="absolute top-2.5 right-3 text-[#64748B]"
                  >
                    {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <FieldError message={errors.apiKey?.message} />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] p-3 font-semibold text-[#0F172A]">
                  <input type="checkbox" {...register('chatbotEnabled')} />
                  Bật Chatbot AI trên Web
                </label>
                <label className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] p-3 font-semibold text-[#0F172A]">
                  <input type="checkbox" {...register('mcpEnabled')} />
                  Bật MCP Server (/api/mcp)
                </label>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-10 flex-1 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C] disabled:opacity-60"
                >
                  {isSubmitting ? 'Đang mã hóa & lưu...' : 'Lưu cấu hình & API Key'}
                </button>
                <button
                  type="button"
                  onClick={handleTestConnection}
                  className="h-10 rounded-xl border border-[#0F4C81] bg-white px-4 text-xs font-bold text-[#0F4C81] hover:bg-[#EFF6FF]"
                >
                  Kiểm tra kết nối Gemini
                </button>
                {config.hasApiKey && (
                  <button
                    type="button"
                    onClick={handleClearKey}
                    title="Xóa API key đã lưu"
                    className="inline-flex h-10 items-center gap-1 rounded-xl border border-red-200 px-3 text-xs font-bold text-[#DC2626] hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Xóa Key
                  </button>
                )}
              </div>

              {testResult && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 font-semibold ${
                    testResult.ok
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {testResult.message}
                </div>
              )}
            </form>
          </section>

          {/* RIGHT: RAM vs Redis Architecture + MCP Client Config */}
          <section className="space-y-5 lg:col-span-6">
            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A]">
                <HardDrive className="h-5 w-5 text-[#0F4C81]" />
                Phân tầng Cache RAM (Ít đổi) vs Redis (Thay đổi nhanh)
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                <div className="rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/60 p-4">
                  <div className="font-extrabold text-[#0F4C81]">
                    L1 Cache trên RAM (Caffeine)
                  </div>
                  <p className="mt-1 text-[#475569]">
                    Truy xuất &lt; 1ms trực tiếp từ JVM RAM:
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-[#334155]">
                    <li>34 Mốc Tỉnh/Thành phố (`provinces_ram` — 9 TP TW, 25 Tỉnh)</li>
                    <li>192+ Kho &amp; Bưu cục thực tế (`hubs_ram`)</li>
                    <li>Bảng giá 3 chiến lược (`pricing_rules_ram`)</li>
                    <li>Cấu hình phụ phí (`surcharges_ram`)</li>
                    <li>Cấu hình AI &amp; Model (`ai_config_ram`)</li>
                  </ul>
                </div>

                <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4">
                  <div className="font-extrabold text-[#C2410C]">
                    L2 Cache Động (Redis + TTL)
                  </div>
                  <p className="mt-1 text-[#475569]">
                    Tự động xóa cache ngay khi dữ liệu thay đổi:
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-[#334155]">
                    <li>Tra cứu vận đơn (`tracking:*`, 120s)</li>
                    <li>Đơn hàng theo khách (`orders:cust:*`, 90s)</li>
                    <li>Danh sách Khách hàng Admin (`admin:customers`, 60s)</li>
                    <li>Báo cáo vận hành (`ops:summary`, 45s)</li>
                    <li>Giới hạn spam Rate-Limit (5 đơn/phút, 2 import/phút)</li>
                  </ul>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                Kết nối MCP Server chuẩn JSON-RPC 2.0 (Claude / Cursor / Antigravity)
              </h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Dán cấu hình dưới đây vào MCP client ngoài để gọi trực tiếp 8 kỹ năng{' '}
                <code>track_waybill</code>, <code>estimate_shipping_fee</code>,{' '}
                <code>search_hubs</code>, <code>parse_order_from_text</code>,{' '}
                <code>compare_vehicles_and_packaging</code>, <code>get_platform_policies_and_guides</code>,{' '}
                <code>search_logistics_news</code>, <code>get_operations_summary</code>:
              </p>
              <pre className="mt-3 overflow-x-auto rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] text-emerald-300">
                {mcpSnippet}
              </pre>
            </div>
          </section>
        </div>
      </div>
    </AdminLayout>
  );
}
