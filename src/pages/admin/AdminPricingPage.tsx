import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import type {
  PricingModel,
  RoadVehicleType,
  ZoneType,
} from '../../types/domain';
import {
  validatePricingRuleOverlap,
  VEHICLE_LABELS,
  ZONE_LABELS,
} from '../../domain/pricing';
import { formatVnd } from '../../utils/format';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { Modal } from '../../components/ui/Modal';
import { FieldError } from '../../components/ui/FieldError';
import { MoneyInput } from '../../components/ui/MoneyInput';
import { errorInputClass } from '../../validation/schemas';

export function AdminPricingPage() {
  const { state, upsertPricingRule, updateSurchargeConfig } =
    useOmniLogiXStore();

  const [tab, setTab] = useState<PricingModel | 'SURCHARGE'>('ZONE_WEIGHT');
  const [auditCat, setAuditCat] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const [ruleCode, setRuleCode] = useState('PR-NEW');
  const [ruleModel, setRuleModel] = useState<PricingModel>('ZONE_WEIGHT');
  const [ruleZone, setRuleZone] = useState<ZoneType>('INTER_REGION');
  const [ruleVehicle, setRuleVehicle] = useState<RoadVehicleType>('TRUCK_2T');
  const [minUnit, setMinUnit] = useState('5');
  const [maxUnit, setMaxUnit] = useState('20');
  const [basePrice, setBasePrice] = useState('85000');
  const [stepUnit, setStepUnit] = useState('1');
  const [stepPrice, setStepPrice] = useState('9000');
  const [formError, setFormError] = useState<string | null>(null);
  const [ruleFieldErrors, setRuleFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);

  const rulesForTab = useMemo(() => {
    if (tab === 'SURCHARGE') return [];
    return state.pricingRules.filter((r) => r.pricingModel === tab);
  }, [state.pricingRules, tab]);

  const liveOverlap = useMemo(() => {
    return validatePricingRuleOverlap(
      {
        id: 'candidate-preview',
        code: ruleCode,
        pricingModel: ruleModel,
        zoneType: ruleZone,
        vehicleType: ruleVehicle,
        minUnit: Number(minUnit) || 0,
        maxUnit: Number(maxUnit) || 0,
        basePrice: Number(basePrice) || 0,
        stepUnit: Number(stepUnit) || 1,
        stepPrice: Number(stepPrice) || 0,
        volumetricDivisor: 4000,
        active: true,
      },
      state.pricingRules,
    );
  }, [
    ruleCode,
    ruleModel,
    ruleZone,
    ruleVehicle,
    minUnit,
    maxUnit,
    basePrice,
    stepUnit,
    stepPrice,
    state.pricingRules,
  ]);

  const filteredAudits = useMemo(() => {
    if (auditCat === 'ALL') return state.auditLogs;
    return state.auditLogs.filter((a) => a.category === auditCat);
  }, [state.auditLogs, auditCat]);

  const handleOpenAdd = () => {
    setFormError(null);
    setRuleFieldErrors({});
    if (tab !== 'SURCHARGE') {
      setRuleModel(tab);
    }
    setModalOpen(true);
  };

  const handleSaveRule = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setNotice(null);
    const errs: Record<string, string> = {};
    if (ruleCode.trim().length < 3) errs.code = 'Mã quy tắc tối thiểu 3 ký tự';
    const minN = Number(minUnit);
    const maxN = Number(maxUnit);
    const baseN = Number(basePrice);
    if (!Number.isFinite(minN) || minN < 0) errs.minUnit = 'Giá trị min phải >= 0';
    if (!Number.isFinite(maxN) || maxN <= minN) errs.maxUnit = 'Giá trị max phải lớn hơn min';
    if (!Number.isFinite(baseN) || baseN < 1000) errs.basePrice = 'Giá nền tối thiểu 1.000 VNĐ';
    setRuleFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const first = Object.keys(errs)[0];
      document.getElementById(`rule-${first === 'code' ? 'code' : first === 'minUnit' ? 'min' : first === 'maxUnit' ? 'max' : 'base'}`)?.focus();
      return;
    }
    const res = upsertPricingRule({
      code: ruleCode.trim(),
      pricingModel: ruleModel,
      zoneType: ruleZone,
      vehicleType: ruleVehicle,
      minUnit: minN,
      maxUnit: maxN,
      basePrice: baseN,
      stepUnit: Number(stepUnit) || 1,
      stepPrice: Number(stepPrice) || 0,
      volumetricDivisor: 4000,
      active: true,
    });
    if (!res.ok) {
      setFormError(res.error || 'Khoảng quy tắc bị chồng lấn.');
      return;
    }
    setModalOpen(false);
    setNotice(`Đã lưu quy tắc ${res.data!.code} và ghi nhật ký Audit Log.`);
  };

  const handleExportAudit = () => {
    const ws = XLSX.utils.json_to_sheet(state.auditLogs);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'AuditLogs');
    XLSX.writeFile(wb, 'SuperFast_Audit_Logs.csv');
  };

  return (
    <AdminLayout>
      <div className="space-y-5 p-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white px-6 py-4 shadow-xs">
          <div>
            <h1 className="text-xl font-extrabold text-[#0F172A]">
              Ma trận Bảng giá 3 Chiến lược Đường bộ, Phụ phí &amp; Nhật ký Audit
            </h1>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Quản trị ZONE_WEIGHT, DISTANCE_TIER, TRUCK_CHARTER với kiểm tra chống chồng lấn khoảng tải/km tự động.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenAdd}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C]"
          >
            <Plus className="h-4 w-4" />
            + Thêm quy tắc giá
          </button>
        </header>

        {/* P_final Formula Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-5 py-3 text-xs font-semibold text-[#0F4C81]">
          <span>
            Công thức tổng: <code>P_final = (Base + Speed + Cargo + Fuel) × (1 − Discount) + Insurance + COD Fee</code>
          </span>
          <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
            <ShieldCheck className="h-4 w-4" />
            Kiểm tra không chồng lấn đang hoạt động
          </span>
        </div>

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Strategy Tabs */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
            {(
              [
                ['ZONE_WEIGHT', '1. Theo Vùng Tỉnh & Nấc kg (ZONE_WEIGHT)'],
                ['DISTANCE_TIER', '2. Theo Quãng đường chuẩn (DISTANCE_TIER)'],
                ['TRUCK_CHARTER', '3. Thuê nguyên chuyến Xe tải (TRUCK_CHARTER)'],
                ['SURCHARGE', '4. Phụ phí & Chiết khấu (%)'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`rounded-full px-4 py-1.5 text-xs font-bold ${
                  tab === k
                    ? 'bg-[#0B3A63] text-white'
                    : 'bg-slate-100 text-[#475569] hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab !== 'SURCHARGE' ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 pl-3 pr-2">Mã QT</th>
                    <th className="px-2 py-2.5">Vùng Tỉnh</th>
                    <th className="px-2 py-2.5">Phương tiện</th>
                    <th className="px-2 py-2.5">Khoảng đơn vị (kg/km)</th>
                    <th className="px-2 py-2.5 text-right">Giá nền Base</th>
                    <th className="px-2 py-2.5 text-right">Bước nhảy</th>
                    <th className="px-2 py-2.5 text-right">Giá bước</th>
                    <th className="px-2 py-2.5 text-center">Hệ số QĐ</th>
                    <th className="py-2.5 pr-3 text-right">Trạng thái</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {rulesForTab.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50">
                      <td className="py-3 pl-3 pr-2 font-mono font-bold text-[#0F4C81]">
                        {r.code}
                      </td>
                      <td className="px-2 py-3 font-semibold text-[#0F172A]">
                        {ZONE_LABELS[r.zoneType]}
                      </td>
                      <td className="px-2 py-3">
                        <ToneBadge tone="navy">
                          {VEHICLE_LABELS[r.vehicleType]}
                        </ToneBadge>
                      </td>
                      <td className="px-2 py-3 font-mono tabular-nums">
                        {r.minUnit} – {r.maxUnit}{' '}
                        {tab === 'ZONE_WEIGHT' ? 'kg' : 'km'}
                      </td>
                      <td className="px-2 py-3 text-right font-bold text-[#0F4C81] tabular-nums">
                        {formatVnd(r.basePrice)}
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        {r.stepUnit} {tab === 'ZONE_WEIGHT' ? 'kg' : 'km'}
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        {formatVnd(r.stepPrice)}
                      </td>
                      <td className="px-2 py-3 text-center font-mono">
                        /{r.volumetricDivisor}
                      </td>
                      <td className="py-3 pr-3 text-right">
                        <ToneBadge tone="green">Hiệu lực</ToneBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {state.surchargeConfigs.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4"
                >
                  <label
                    htmlFor={`sc-${sc.id}`}
                    className="block text-xs font-bold text-[#0F172A]"
                  >
                    {sc.label}
                  </label>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      id={`sc-${sc.id}`}
                      type="number"
                      step={sc.unit === 'MULTIPLIER' ? '0.1' : '0.5'}
                      value={sc.value}
                      onChange={(e) =>
                        updateSurchargeConfig(sc.id, Number(e.target.value) || 0)
                      }
                      className="h-9 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-bold text-[#0F4C81]"
                    />
                    <span className="rounded-md bg-white px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#475569] border border-[#E2E8F0]">
                      {sc.unit}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Bottom Immutable Audit Log */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <h2 className="text-sm font-bold text-[#0F172A]">
              Nhật ký thay đổi cấu hình Hệ thống (Immutable Audit Logs)
            </h2>
            <div className="flex items-center gap-2">
              {['ALL', 'PRICING', 'SURCHARGE', 'FLEET', 'COD'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setAuditCat(cat)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                    auditCat === cat
                      ? 'bg-[#0F4C81] text-white'
                      : 'bg-slate-100 text-[#64748B]'
                  }`}
                >
                  {cat}
                </button>
              ))}
              <button
                type="button"
                onClick={handleExportAudit}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#CBD5E1] px-3 text-[11px] font-semibold text-[#334155]"
              >
                <Download className="h-3.5 w-3.5" />
                Xuất Audit Log CSV
              </button>
            </div>
          </div>

          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2E8F0] text-[#64748B]">
                <tr>
                  <th className="py-2 pr-2">Thời gian</th>
                  <th className="px-2 py-2">Người thực hiện</th>
                  <th className="px-2 py-2">Hành động</th>
                  <th className="px-2 py-2">Đối tượng</th>
                  <th className="pl-2 py-2">Chi tiết thay đổi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredAudits.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-2 font-mono text-[11px] text-[#64748B]">
                      {log.createdAt}
                    </td>
                    <td className="px-2 py-2.5 font-semibold text-[#0F172A]">
                      {log.actorName} ({log.actorRole})
                    </td>
                    <td className="px-2 py-2.5">
                      <ToneBadge tone="navy">{log.action}</ToneBadge>
                    </td>
                    <td className="px-2 py-2.5 font-mono text-[11px]">
                      {log.entity}
                    </td>
                    <td className="pl-2 py-2.5 text-[#334155]">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Add Pricing Rule Modal */}
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Thêm Quy tắc Bảng giá Đường bộ"
          subtitle="Hệ thống tự động kiểm tra chống chồng lấn khoảng [minUnit, maxUnit]."
        >
          <form noValidate onSubmit={handleSaveRule} className="space-y-4 text-xs">
            {(formError || !liveOverlap.valid) && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 font-semibold text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{formError || liveOverlap.message}</span>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="rule-code" className="mb-1 block font-semibold">
                  Mã quy tắc
                </label>
                <input
                  id="rule-code"
                  value={ruleCode}
                  onChange={(e) => setRuleCode(e.target.value)}
                  className={`h-9 w-full rounded-lg border px-3 font-mono font-bold focus:outline-hidden ${errorInputClass(Boolean(ruleFieldErrors.code))}`}
                />
                <FieldError message={ruleFieldErrors.code} />
              </div>
              <div>
                <label htmlFor="rule-model" className="mb-1 block font-semibold">
                  Mô hình giá
                </label>
                <select
                  id="rule-model"
                  value={ruleModel}
                  onChange={(e) => setRuleModel(e.target.value as PricingModel)}
                  className="h-9 w-full rounded-lg border border-[#CBD5E1] px-2"
                >
                  <option value="ZONE_WEIGHT">ZONE_WEIGHT</option>
                  <option value="DISTANCE_TIER">DISTANCE_TIER</option>
                  <option value="TRUCK_CHARTER">TRUCK_CHARTER</option>
                </select>
              </div>
              <div>
                <label htmlFor="rule-zone" className="mb-1 block font-semibold">
                  Vùng Tỉnh
                </label>
                <select
                  id="rule-zone"
                  value={ruleZone}
                  onChange={(e) => setRuleZone(e.target.value as ZoneType)}
                  className="h-9 w-full rounded-lg border border-[#CBD5E1] px-2"
                >
                  {Object.entries(ZONE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {k} — {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="rule-vehicle"
                  className="mb-1 block font-semibold"
                >
                  Phương tiện
                </label>
                <select
                  id="rule-vehicle"
                  value={ruleVehicle}
                  onChange={(e) =>
                    setRuleVehicle(e.target.value as RoadVehicleType)
                  }
                  className="h-9 w-full rounded-lg border border-[#CBD5E1] px-2"
                >
                  {Object.entries(VEHICLE_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {k} — {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="rule-min" className="mb-1 block font-semibold">
                  Từ đơn vị (min)
                </label>
                <input
                  id="rule-min"
                  type="number"
                  value={minUnit}
                  onChange={(e) => setMinUnit(e.target.value)}
                  className={`h-9 w-full rounded-lg border px-3 focus:outline-hidden ${errorInputClass(Boolean(ruleFieldErrors.minUnit))}`}
                />
                <FieldError message={ruleFieldErrors.minUnit} />
              </div>
              <div>
                <label htmlFor="rule-max" className="mb-1 block font-semibold">
                  Đến đơn vị (max)
                </label>
                <input
                  id="rule-max"
                  type="number"
                  value={maxUnit}
                  onChange={(e) => setMaxUnit(e.target.value)}
                  className={`h-9 w-full rounded-lg border px-3 focus:outline-hidden ${errorInputClass(Boolean(ruleFieldErrors.maxUnit))}`}
                />
                <FieldError message={ruleFieldErrors.maxUnit} />
              </div>
              <div>
                <label htmlFor="rule-base" className="mb-1 block font-semibold">
                  Giá nền (Base VNĐ)
                </label>
                <MoneyInput
                  id="rule-base"
                  value={Number(basePrice) || 0}
                  onValueChange={(v) => setBasePrice(String(v))}
                  className={`h-9 w-full rounded-lg border px-3 tabular-nums focus:outline-hidden ${errorInputClass(Boolean(ruleFieldErrors.basePrice))}`}
                />
                <FieldError message={ruleFieldErrors.basePrice} />
              </div>
              <div>
                <label htmlFor="rule-step" className="mb-1 block font-semibold">
                  Bước nhảy / Giá bước (VNĐ)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    id="rule-step"
                    type="number"
                    step="0.5"
                    value={stepUnit}
                    onChange={(e) => setStepUnit(e.target.value)}
                    className="h-9 rounded-lg border border-[#CBD5E1] px-2"
                  />
                  <MoneyInput
                    aria-label="Giá bước (VNĐ)"
                    value={Number(stepPrice) || 0}
                    onValueChange={(v) => setStepPrice(String(v))}
                    className="h-9 w-full rounded-lg border border-[#CBD5E1] px-2 tabular-nums focus:outline-hidden"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="h-9 rounded-lg border border-[#CBD5E1] px-4 font-semibold"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-[#0F4C81] px-5 font-bold text-white"
              >
                Lưu quy tắc giá
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </AdminLayout>
  );
}
