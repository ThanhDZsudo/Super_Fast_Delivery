import { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Pencil,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import type {
  PricingModel,
  PricingRule,
  RoadVehicleType,
  ZoneType,
} from '../../types/domain';
import {
  GHN_PARCEL_TARIFF,
  GHN_SOURCE_URL,
  LUU_LE_LONG_CORRIDOR_TARIFF,
  LUU_LE_SHORT_DISTANCE_TARIFF,
  LUU_LE_SOURCE_URL,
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
import { getAuthToken } from '../../services/apiClient';

export function AdminPricingPage() {
  const {
    state,
    currentUser,
    hasPermission,
    syncAdminPricingFromBackend,
    upsertPricingRule,
    updateSurchargeConfig,
  } = useOmniLogiXStore();

  const canManagePricing =
    currentUser?.role === 'ADMIN' &&
    (Boolean(currentUser.isSuperAdmin) || hasPermission('MANAGE_PRICING'));

  const [tab, setTab] = useState<PricingModel | 'SURCHARGE' | 'LUU_LE_REF'>('ZONE_WEIGHT');
  const [auditCat, setAuditCat] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);

  const [ruleCode, setRuleCode] = useState('PR-NEW');
  const [ruleModel, setRuleModel] = useState<PricingModel>('ZONE_WEIGHT');
  const [ruleZone, setRuleZone] = useState<ZoneType>('INTER_REGION');
  const [ruleVehicle, setRuleVehicle] = useState<RoadVehicleType>('TRUCK_2T');
  const [minUnit, setMinUnit] = useState('5');
  const [maxUnit, setMaxUnit] = useState('20');
  const [basePrice, setBasePrice] = useState('85000');
  const [stepUnit, setStepUnit] = useState('1');
  const [stepPrice, setStepPrice] = useState('9000');
  const [volumetricDivisor, setVolumetricDivisor] = useState('5000');
  const [formError, setFormError] = useState<string | null>(null);
  const [ruleFieldErrors, setRuleFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [surchargeDrafts, setSurchargeDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!currentUser?.id || !canManagePricing || !getAuthToken()) return;
    let alive = true;
    void syncAdminPricingFromBackend().then((res) => {
      if (!alive) return;
      if (!res.ok && res.error) {
        setSyncError(res.error);
      }
    });
    return () => {
      alive = false;
    };
  }, [currentUser?.id, canManagePricing, syncAdminPricingFromBackend]);

  const rulesForTab = useMemo(() => {
    if (tab === 'SURCHARGE' || tab === 'LUU_LE_REF') return [];
    return state.pricingRules.filter((r) => r.pricingModel === tab);
  }, [state.pricingRules, tab]);

  const liveOverlap = useMemo(() => {
    return validatePricingRuleOverlap(
      {
        id: editingRuleId ?? 'candidate-preview',
        code: ruleCode,
        pricingModel: ruleModel,
        zoneType: ruleZone,
        vehicleType: ruleVehicle,
        minUnit: Number(minUnit) || 0,
        maxUnit: Number(maxUnit) || 0,
        basePrice: Number(basePrice) || 0,
        stepUnit: Number(stepUnit) || 1,
        stepPrice: Number(stepPrice) || 0,
        volumetricDivisor: Math.min(10000, Math.max(1000, Number(volumetricDivisor) || 5000)),
        active: true,
      },
      state.pricingRules,
    );
  }, [
    editingRuleId,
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
    setEditingRuleId(null);
    setRuleCode('PR-NEW');
    setFormError(null);
    setRuleFieldErrors({});
    if (tab !== 'SURCHARGE' && tab !== 'LUU_LE_REF') {
      setRuleModel(tab);
      setVolumetricDivisor(tab === 'ZONE_WEIGHT' ? '5000' : '4000');
    } else {
      setVolumetricDivisor('5000');
    }
    setModalOpen(true);
  };

  const handleOpenEdit = (r: PricingRule) => {
    setEditingRuleId(r.id);
    setRuleCode(r.code);
    setRuleModel(r.pricingModel);
    setRuleZone(r.zoneType);
    setRuleVehicle(r.vehicleType);
    setMinUnit(String(r.minUnit));
    setMaxUnit(String(r.maxUnit));
    setBasePrice(String(r.basePrice));
    setStepUnit(String(r.stepUnit));
    setStepPrice(String(r.stepPrice));
    setVolumetricDivisor(String(r.volumetricDivisor || 5000));
    setFormError(null);
    setRuleFieldErrors({});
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
    const res = upsertPricingRule(
      {
        id: editingRuleId ?? undefined,
        code: ruleCode.trim(),
        pricingModel: ruleModel,
        zoneType: ruleZone,
        vehicleType: ruleVehicle,
        minUnit: minN,
        maxUnit: maxN,
        basePrice: baseN,
        stepUnit: Number(stepUnit) || 1,
        stepPrice: Number(stepPrice) || 0,
        volumetricDivisor: Math.min(10000, Math.max(1000, Number(volumetricDivisor) || 5000)),
        active: true,
      },
      (backendErr) => {
        if (backendErr) {
          setNotice(null);
          setSyncError(backendErr);
        } else {
          setSyncError(null);
        }
      },
    );
    if (!res.ok) {
      setFormError(res.error || 'Khoảng quy tắc bị chồng lấn.');
      return;
    }
    setModalOpen(false);
    setEditingRuleId(null);
    setNotice(
      `Đã ${editingRuleId ? 'cập nhật' : 'thêm mới'} quy tắc ${res.data!.code} (đồng bộ hệ thống & ghi nhật ký Audit Log).`,
    );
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
            disabled={!canManagePricing}
            onClick={handleOpenAdd}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#F97316] px-4 text-xs font-bold text-white shadow-xs hover:bg-[#EA580C] disabled:cursor-not-allowed disabled:opacity-50"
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
          <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
            <ShieldCheck className="h-4 w-4" />
            Chỉ Admin tổng &amp; Admin phụ (MANAGE_PRICING) được chỉnh sửa giá
          </span>
        </div>

        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {syncError && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{syncError}</span>
          </div>
        )}

        {/* Strategy Tabs */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
            {(
              [
                ['ZONE_WEIGHT', '1. Bưu kiện & Xe máy ≤20km (ZONE_WEIGHT)'],
                ['DISTANCE_TIER', '2. Xe tải cự ly ngắn (DISTANCE_TIER)'],
                ['TRUCK_CHARTER', '3. Cố định tuyến Liên tỉnh (TRUCK_CHARTER)'],
                ['SURCHARGE', '4. Phụ phí & Chiết khấu (%)'],
                ['LUU_LE_REF', '5. Bảng tham chiếu GHN & Vận Tải Lưu Lê'],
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

          {tab === 'LUU_LE_REF' ? (
            <div className="mt-4 space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <span className="font-semibold text-emerald-900">
                  Chuẩn GHN Hàng nhẹ (&lt; 20 kg từ 15.500 ₫) &amp; Hàng nặng (≥ 20 kg: 4.000 ₫/kg 20 kg đầu + 3.500 ₫/kg tiếp theo • quy đổi / 5.000 • miễn bảo hiểm ≤ 1tr) — chỉnh trực tiếp trong tab <strong>ZONE_WEIGHT</strong>.
                </span>
                <a
                  href={GHN_SOURCE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-[#0F4C81] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  ghn.vn
                </a>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] p-3">
                <h3 className="mb-2 text-xs font-bold text-emerald-700">
                  Tham chiếu GHN Hàng nhẹ (&lt; 20 kg) &amp; Hàng nặng (≥ 20 kg)
                </h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      <th className="py-2 pl-2">Mã quy tắc</th>
                      <th className="px-2 py-2">Phân loại / Tuyến</th>
                      <th className="px-2 py-2 text-right">Cước Hàng nhẹ (&lt;20kg)</th>
                      <th className="py-2 pr-2 text-right">Cước Hàng nặng (≥20kg)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {GHN_PARCEL_TARIFF.lightTiers.map((row) => (
                      <tr key={row.code}>
                        <td className="py-2 pl-2 font-mono font-bold text-[#0F4C81]">{row.code}</td>
                        <td className="px-2 py-2 font-semibold">{row.zoneLabel}</td>
                        <td className="px-2 py-2 text-right font-bold text-[#EA580C] tabular-nums">
                          {formatVnd(row.basePrice)}
                        </td>
                        <td className="py-2 pr-2 text-right tabular-nums text-[#334155]">
                          {row.code === 'PR-08'
                            ? '95.000 ₫ (20kg đầu) + 4.000 ₫/kg'
                            : '80.000 ₫ (20kg đầu) + 3.500 ₫/kg'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-[#FFF7ED] px-4 py-3">
                <span className="font-semibold text-[#9A3412]">
                  Dữ liệu chuẩn hóa từ bảng giá xe tải chở hàng Vận Tải Lưu Lê — Admin có thể chỉnh trực tiếp đơn giá trong tab <strong>DISTANCE_TIER</strong> &amp; <strong>TRUCK_CHARTER</strong>.
                </span>
                <a
                  href={LUU_LE_SOURCE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-[#0F4C81] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  vantailuule.vn
                </a>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] p-3">
                  <h3 className="mb-2 text-xs font-bold text-[#0F4C81]">
                    Tuyến Bắc → Nam cố định nguyên chuyến &amp; hàng ghép
                  </h3>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                      <tr>
                        <th className="py-2 pl-2">Loại xe</th>
                        <th className="px-2 py-2 text-right">Nguyên chuyến</th>
                        <th className="px-2 py-2 text-right">Ghép nặng</th>
                        <th className="py-2 pr-2 text-right">Ghép nhẹ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {LUU_LE_LONG_CORRIDOR_TARIFF.northToSouth.map((r) => (
                        <tr key={r.vehicleType}>
                          <td className="py-2 pl-2 font-semibold">{r.vehicleLabel}</td>
                          <td className="px-2 py-2 text-right font-bold text-[#EA580C] tabular-nums">
                            {formatVnd(r.charterPrice)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            {formatVnd(r.consolidatedPerKg)}/kg
                          </td>
                          <td className="py-2 pr-2 text-right tabular-nums">
                            {formatVnd(r.consolidatedPerCbm)}/m³
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] p-3">
                  <h3 className="mb-2 text-xs font-bold text-[#0F4C81]">
                    Tuyến Nam → Bắc cố định nguyên chuyến &amp; hàng ghép
                  </h3>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                      <tr>
                        <th className="py-2 pl-2">Loại xe</th>
                        <th className="px-2 py-2 text-right">Nguyên chuyến</th>
                        <th className="px-2 py-2 text-right">Ghép nặng</th>
                        <th className="py-2 pr-2 text-right">Ghép nhẹ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {LUU_LE_LONG_CORRIDOR_TARIFF.southToNorth.map((r) => (
                        <tr key={r.vehicleType}>
                          <td className="py-2 pl-2 font-semibold">{r.vehicleLabel}</td>
                          <td className="px-2 py-2 text-right font-bold text-[#EA580C] tabular-nums">
                            {formatVnd(r.charterPrice)}
                          </td>
                          <td className="px-2 py-2 text-right tabular-nums">
                            {formatVnd(r.consolidatedPerKg)}/kg
                          </td>
                          <td className="py-2 pr-2 text-right tabular-nums">
                            {formatVnd(r.consolidatedPerCbm)}/m³
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] p-3">
                <h3 className="mb-2 text-xs font-bold text-[#0F4C81]">
                  Xe tải cự ly ngắn (≤ 300 km) — Phí mở cửa &amp; đơn giá theo km
                </h3>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                    <tr>
                      <th className="py-2 pl-2">Loại xe</th>
                      <th className="px-2 py-2 text-right">Phí mở cửa</th>
                      <th className="px-2 py-2 text-right">≤10km</th>
                      <th className="px-2 py-2 text-right">11–25km</th>
                      <th className="px-2 py-2 text-right">26–50km</th>
                      <th className="px-2 py-2 text-right">51–100km</th>
                      <th className="px-2 py-2 text-right">101–150km</th>
                      <th className="px-2 py-2 text-right">151–200km</th>
                      <th className="py-2 pr-2 text-right">201–300km</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {LUU_LE_SHORT_DISTANCE_TARIFF.map((row) => (
                      <tr key={row.vehicleType}>
                        <td className="py-2 pl-2 font-semibold">{row.vehicleLabel}</td>
                        <td className="px-2 py-2 text-right font-bold text-[#0F4C81] tabular-nums">
                          {formatVnd(row.openFee)}
                        </td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatVnd(row.under10Km)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatVnd(row.km11To25)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatVnd(row.km26To50)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatVnd(row.km51To100)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatVnd(row.km101To150)}</td>
                        <td className="px-2 py-2 text-right tabular-nums">{formatVnd(row.km151To200)}</td>
                        <td className="py-2 pr-2 text-right font-semibold text-[#EA580C] tabular-nums">
                          {formatVnd(row.km201To300)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : tab !== 'SURCHARGE' ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                  <tr>
                    <th className="py-2.5 pl-3 pr-2">Mã QT</th>
                    <th className="px-2 py-2.5">Vùng Tỉnh</th>
                    <th className="px-2 py-2.5">Phương tiện</th>
                    <th className="px-2 py-2.5">Khoảng đơn vị (kg/km)</th>
                    <th className="px-2 py-2.5 text-right">
                      {tab === 'TRUCK_CHARTER' ? 'Giá cố định (Bắc→Nam)' : 'Giá nền Base'}
                    </th>
                    <th className="px-2 py-2.5 text-right">Bước nhảy</th>
                    <th className="px-2 py-2.5 text-right">
                      {tab === 'TRUCK_CHARTER' ? 'Phụ trội chiều Nam→Bắc' : 'Giá bước'}
                    </th>
                    <th className="px-2 py-2.5 text-center">Hệ số QĐ</th>
                    <th className="px-2 py-2.5 text-right">Trạng thái</th>
                    <th className="py-2.5 pr-3 text-right">Thao tác</th>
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
                        {r.stepUnit} {tab === 'ZONE_WEIGHT' ? 'kg' : tab === 'TRUCK_CHARTER' ? 'chuyến' : 'km'}
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums">
                        {tab === 'TRUCK_CHARTER' && r.stepPrice > 0
                          ? `+${formatVnd(r.stepPrice)}`
                          : formatVnd(r.stepPrice)}
                      </td>
                      <td className="px-2 py-3 text-center font-mono">
                        /{r.volumetricDivisor}
                      </td>
                      <td className="px-2 py-3 text-right">
                        <ToneBadge tone="green">Hiệu lực</ToneBadge>
                      </td>
                      <td className="py-3 pr-3 text-right">
                        <button
                          type="button"
                          disabled={!canManagePricing}
                          onClick={() => handleOpenEdit(r)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-bold text-[#0F4C81] hover:bg-[#EFF6FF] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Pencil className="h-3 w-3" />
                          Sửa giá
                        </button>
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
                      disabled={!canManagePricing}
                      step={sc.unit === 'MULTIPLIER' ? '0.1' : '0.5'}
                      value={surchargeDrafts[sc.id] ?? String(sc.value)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setSurchargeDrafts((prev) => ({ ...prev, [sc.id]: raw }));
                        if (raw.trim() === '') return;
                        const parsed = Number(raw);
                        if (!Number.isFinite(parsed) || parsed < 0) return;
                        updateSurchargeConfig(sc.id, parsed, (backendErr) => {
                          if (backendErr) {
                            setSyncError(backendErr);
                          } else {
                            setSyncError(null);
                          }
                        });
                      }}
                      onBlur={() => {
                        setSurchargeDrafts((prev) => {
                          const next = { ...prev };
                          delete next[sc.id];
                          return next;
                        });
                      }}
                      className="h-9 flex-1 rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm font-bold text-[#0F4C81] disabled:cursor-not-allowed disabled:opacity-50"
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

        {/* Add / Edit Pricing Rule Modal */}
        <Modal
          open={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setEditingRuleId(null);
          }}
          title={
            editingRuleId
              ? `Chỉnh sửa Quy tắc Giá ${ruleCode}`
              : 'Thêm Quy tắc Bảng giá Đường bộ'
          }
          subtitle="Hệ thống tự động kiểm tra chống chồng lấn khoảng [minUnit, maxUnit] và đồng bộ trực tiếp máy chủ."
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
              <div className="col-span-2">
                <label htmlFor="rule-divisor" className="mb-1 block font-semibold">
                  Hệ số quy đổi thể tích (D×R×C / divisor — GHN 5000, Xe tải 4000)
                </label>
                <input
                  id="rule-divisor"
                  type="number"
                  min={1000}
                  max={10000}
                  step={500}
                  value={volumetricDivisor}
                  onChange={(e) => setVolumetricDivisor(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[#CBD5E1] px-3 font-mono font-semibold"
                />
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
