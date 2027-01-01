import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Printer,
  Sparkles,
} from 'lucide-react';
import type {
  CargoType,
  DeliveryModel,
  FeePayer,
  Order,
  PricingModel,
  RoadVehicleType,
  ServiceSpeed,
} from '../../types/domain';
import { CustomerLayout } from '../../layouts/CustomerLayout';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { createOrderSchema, errorInputClass } from '../../validation/schemas';
import {
  calculatePricingQuote,
  CARGO_LABELS,
  isSpeedAllowedForVehicle,
  MOTORBIKE_MAX_DISTANCE_KM,
  SPEED_LABELS,
  ZONE_LABELS,
} from '../../domain/pricing';
import { formatVnd } from '../../utils/format';
import {
  recommendDestHubCandidates,
  recommendNearestOriginHub,
} from '../../domain/b2b2c';
import { VietnamCorridorMap } from '../../components/maps/VietnamCorridorMap';
import { Modal } from '../../components/ui/Modal';
import { MoneyInput } from '../../components/ui/MoneyInput';
import { WaybillLabelCard } from '../../components/portal/WaybillLabelCard';
import { ToneBadge } from '../../components/ui/StatusBadge';
import { backendApi } from '../../services/apiClient';
import { parseOrderFromTextLocal } from '../../utils/aiLocalParser';
import { ProvinceWardSlashInput } from '../../components/shared/ProvinceWardSlashInput';

const RECEIVER_PLACES_HINTS = [
  { label: '123 Lê Duẩn, Phường Hải Châu, Đà Nẵng', provinceId: 'prov-dn', lat: 16.0714, lng: 108.2194 },
  { label: '120 Lê Lợi, Phường Bến Thành, TP. Hồ Chí Minh', provinceId: 'prov-hcm', lat: 10.7729, lng: 106.6989 },
  { label: '88 Lạch Tray, Phường Gia Viên, Hải Phòng', provinceId: 'prov-hp', lat: 20.8484, lng: 106.6929 },
  { label: '15 Hòa Bình, Phường Ninh Kiều, Cần Thơ', provinceId: 'prov-ct', lat: 10.0342, lng: 105.7864 },
];

export function CreateOrderPage() {
  const {
    state,
    currentUser,
    currentCustomerProfile,
    createOrder,
  } = useOmniLogiXStore();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const savedForUser = currentUser?.id
    ? state.savedAddresses.filter((a) => a.customerId === currentUser.id)
    : [];
  const defaultAddr = savedForUser.find((a) => a.isDefault) ?? savedForUser[0];

  const [selectedAddrId, setSelectedAddrId] = useState(defaultAddr?.id ?? '');
  const [originProvinceId, setOriginProvinceId] = useState(
    searchParams.get('origin') || defaultAddr?.provinceId || 'prov-hn',
  );
  const [senderAddress, setSenderAddress] = useState(
    defaultAddr?.streetAddress || '',
  );

  const [receiverName, setReceiverName] = useState(
    searchParams.get('receiverName') || '',
  );
  const [receiverPhone, setReceiverPhone] = useState(
    searchParams.get('receiverPhone') || '',
  );
  const [destProvinceId, setDestProvinceId] = useState(
    searchParams.get('dest') || 'prov-dn',
  );
  const [receiverAddress, setReceiverAddress] = useState(
    searchParams.get('receiverAddress') || '',
  );
  const [senderLocationQuery, setSenderLocationQuery] = useState('');
  const [receiverLocationQuery, setReceiverLocationQuery] = useState('');
  const [showPlaceDropdown, setShowPlaceDropdown] = useState(false);

  const [lengthCm, setLengthCm] = useState(20);
  const [widthCm, setWidthCm] = useState(15);
  const [heightCm, setHeightCm] = useState(10);
  const [actualWeightKg, setActualWeightKg] = useState(
    Number(searchParams.get('weight')) || 1,
  );
  const [cargoType, setCargoType] = useState<CargoType>(
    (searchParams.get('cargoType') as CargoType) || 'NORMAL',
  );
  const [declaredValue, setDeclaredValue] = useState(0);
  const [codAmount, setCodAmount] = useState(
    Number(searchParams.get('codAmount')) || 0,
  );

  const [deliveryModel, setDeliveryModel] = useState<DeliveryModel>('DOOR_TO_DOOR');
  const [serviceSpeed, setServiceSpeed] = useState<ServiceSpeed>(
    (searchParams.get('speed') as ServiceSpeed) || 'STANDARD',
  );
  const [feePayer, setFeePayer] = useState<FeePayer>('SENDER');
  const [vehicleType, setVehicleType] = useState<RoadVehicleType>(
    (searchParams.get('vehicle') as RoadVehicleType) || 'TRUCK_2T',
  );
  const [pricingModel, setPricingModel] = useState<PricingModel>('ZONE_WEIGHT');
  const [deliveryDistanceKm, setDeliveryDistanceKm] = useState<number>(12);
  const isSameProvince = originProvinceId === destProvinceId;

  // Re-sync form values if AI Chatbot button navigates to /portal/orders/create while already mounted
  useEffect(() => {
    const o = searchParams.get('origin');
    const d = searchParams.get('dest');
    const w = searchParams.get('weight');
    const sp = searchParams.get('speed') as ServiceSpeed | null;
    const vh = searchParams.get('vehicle') as RoadVehicleType | null;
    const rn = searchParams.get('receiverName');
    const rp = searchParams.get('receiverPhone');
    const ra = searchParams.get('receiverAddress');
    const ct = searchParams.get('cargoType') as CargoType | null;
    const cod = searchParams.get('codAmount');
    if (o) setOriginProvinceId(o);
    if (d) setDestProvinceId(d);
    if (w && Number(w) > 0) setActualWeightKg(Number(w));
    if (sp) setServiceSpeed(sp);
    if (vh) setVehicleType(vh);
    if (rn) setReceiverName(rn);
    if (rp) setReceiverPhone(rp);
    if (ra) setReceiverAddress(ra);
    if (ct) setCargoType(ct);
    if (cod !== null && Number(cod) >= 0) setCodAmount(Number(cod));
  }, [searchParams]);

  const [aiRawText, setAiRawText] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);

  const customerTier = currentCustomerProfile?.tier ?? 'SHOP';
  const canMonthlyDebt = customerTier === 'ENTERPRISE';

  const quote = useMemo(
    () =>
      calculatePricingQuote(
        {
          originProvinceId,
          destProvinceId,
          lengthCm,
          widthCm,
          heightCm,
          actualWeightKg,
          cargoType,
          serviceSpeed,
          vehicleType,
          pricingModel,
          customerTier,
          declaredValue,
          codAmount,
          deliveryDistanceKm: isSameProvince ? deliveryDistanceKm : undefined,
        },
        state.provinces,
        state.pricingRules,
        state.surchargeConfigs,
      ),
    [
      originProvinceId,
      destProvinceId,
      lengthCm,
      widthCm,
      heightCm,
      actualWeightKg,
      cargoType,
      serviceSpeed,
      vehicleType,
      pricingModel,
      customerTier,
      declaredValue,
      codAmount,
      isSameProvince,
      deliveryDistanceKm,
      state.provinces,
      state.pricingRules,
      state.surchargeConfigs,
    ],
  );

  const originProv =
    state.provinces.find((p) => p.id === originProvinceId) ?? state.provinces[0];
  const destProv =
    state.provinces.find((p) => p.id === destProvinceId) ?? state.provinces[1];

  const nearestOriginHubMatch = useMemo(
    () =>
      recommendNearestOriginHub(
        originProvinceId,
        state.hubs,
        state.provinces,
      ),
    [originProvinceId, state.hubs, state.provinces],
  );
  const suggestedDestHubMatch = useMemo(
    () =>
      recommendDestHubCandidates(
        destProvinceId,
        state.hubs,
        state.provinces,
        destProv.centerLat,
        destProv.centerLng,
        1,
      )[0] ?? null,
    [destProvinceId, state.hubs, state.provinces, destProv.centerLat, destProv.centerLng],
  );

  const validateOrderForm = (overrides?: Partial<Record<string, unknown>>) => {
    const payload = {
      originProvinceId,
      destProvinceId,
      senderName: (currentUser?.fullName ?? 'Shop Thời Trang Minh Anh').trim(),
      senderPhone: (currentUser?.phone ?? '0912345678').trim(),
      senderAddress: senderAddress.trim(),
      receiverName: receiverName.trim(),
      receiverPhone: receiverPhone.trim(),
      receiverAddress: receiverAddress.trim(),
      lengthCm,
      widthCm,
      heightCm,
      actualWeightKg,
      cargoType,
      serviceSpeed,
      deliveryModel: deliveryModel === 'DROP_OFF_TO_DOOR' ? 'HUB_DROPOFF' : deliveryModel,
      feePayer: feePayer === 'MONTHLY_DEBT' ? 'SENDER' : feePayer,
      vehicleType,
      pricingModel,
      declaredValue,
      codAmount,
      ...overrides,
    };
    const parsed = createOrderSchema.safeParse(payload);
    const errs: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!errs[key]) errs[key] = issue.message;
      }
    }
    if (cargoType === 'HIGH_VALUE' && declaredValue <= 0) {
      errs.declaredValue = 'Hàng giá trị cao bắt buộc nhập giá trị khai báo > 0';
    }
    return errs;
  };

  const handleFieldBlur = (field: string) => {
    const errs = validateOrderForm();
    setFieldErrors((prev) => ({ ...prev, [field]: errs[field] ?? '' }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setHasSubmitted(true);
    const errs = validateOrderForm();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      const firstKey = Object.keys(errs)[0];
      document.getElementById(`order-${firstKey}`)?.focus();
      setErrorMsg('Vui lòng kiểm tra lại các trường đánh dấu đỏ.');
      return;
    }
    const res = createOrder({
      originProvinceId,
      destProvinceId,
      senderName: (currentUser?.fullName ?? 'Shop Thời Trang Minh Anh').trim(),
      senderPhone: (currentUser?.phone ?? '0912345678').trim(),
      senderAddress: senderAddress.trim(),
      receiverName: receiverName.trim(),
      receiverPhone: receiverPhone.trim(),
      receiverAddress: receiverAddress.trim(),
      lengthCm,
      widthCm,
      heightCm,
      actualWeightKg,
      cargoType,
      serviceSpeed,
      deliveryModel,
      feePayer,
      vehicleType,
      pricingModel,
      declaredValue,
      codAmount,
      deliveryDistanceKm: isSameProvince ? deliveryDistanceKm : undefined,
    });
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Lỗi tạo vận đơn.');
      return;
    }
    setCreatedOrder(res.data);
  };

  const handleAiQuickFill = async () => {
    const clean = aiRawText.trim();
    if (clean.length < 5) {
      setAiNote('Vui lòng dán nội dung tin nhắn khách hàng (tối thiểu 5 ký tự).');
      return;
    }
    setAiBusy(true);
    setAiNote(null);
    try {
      let parsed: Record<string, unknown>;
      try {
        parsed = await backendApi.parseOrderWithAi(clean);
      } catch {
        parsed = parseOrderFromTextLocal(clean, state.provinces) as unknown as Record<string, unknown>;
      }
      if (parsed.originProvinceId) setOriginProvinceId(String(parsed.originProvinceId));
      if (parsed.destProvinceId) setDestProvinceId(String(parsed.destProvinceId));
      if (parsed.receiverName) setReceiverName(String(parsed.receiverName));
      if (parsed.receiverPhone) setReceiverPhone(String(parsed.receiverPhone));
      if (parsed.receiverAddress) setReceiverAddress(String(parsed.receiverAddress));
      if (typeof parsed.actualWeightKg === 'number') setActualWeightKg(parsed.actualWeightKg);
      if (parsed.cargoType) setCargoType(String(parsed.cargoType) as CargoType);
      if (parsed.serviceSpeed) setServiceSpeed(String(parsed.serviceSpeed) as ServiceSpeed);
      if (parsed.vehicleType) setVehicleType(String(parsed.vehicleType) as RoadVehicleType);
      if (typeof parsed.codAmount === 'number') setCodAmount(parsed.codAmount);
      setAiNote('AI đã tự động bóc tách và điền vào form bên dưới!');
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <CustomerLayout>
      <div className="space-y-5 p-6">
        <header className="flex h-16 items-center justify-between rounded-2xl border border-[#E2E8F0] bg-white px-6">
          <div className="text-sm font-bold text-[#0F172A]">
            <span className="text-[#64748B]">Vận đơn /</span> Tạo vận đơn đường bộ mới
          </div>
          <Link
            to="/portal/orders/import"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#CBD5E1] px-3.5 text-xs font-semibold text-[#0F4C81] hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Nhập từ Excel
          </Link>
        </header>

        {/* AI Smart Order Copilot Bar */}
        <section className="rounded-2xl border border-orange-200 bg-gradient-to-r from-[#EFF6FF] to-[#FFF7ED] p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#0F4C81]">
              <Sparkles className="h-4 w-4 text-[#F97316]" />
              AI Điền đơn nhanh từ tin nhắn Zalo / Facebook
            </div>
            <span className="text-[11px] text-[#64748B]">
              VD: &quot;Giao gấp 4kg hàng dễ vỡ từ Hà Nội vào 123 Lê Duẩn Đà Nẵng cho anh Nam 0987654321 COD 1tr2&quot;
            </span>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <input
              type="text"
              value={aiRawText}
              onChange={(e) => setAiRawText(e.target.value)}
              placeholder="Dán tin nhắn đặt hàng của khách vào đây..."
              className="h-10 flex-1 min-w-[260px] rounded-xl border border-[#CBD5E1] bg-white px-3 text-xs focus:border-[#0F4C81] focus:outline-hidden"
            />
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => void handleAiQuickFill()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0F4C81] px-4 text-xs font-bold text-white hover:bg-[#0B3A63] disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#F97316]" />
              {aiBusy ? 'Đang phân tích...' : 'AI Tự động điền form'}
            </button>
          </div>
          {aiNote && (
            <p className="mt-1.5 text-[11px] font-semibold text-emerald-700">
              {aiNote}
            </p>
          )}
        </section>

        {errorMsg && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-semibold text-red-700">
            {errorMsg}
          </div>
        )}

        <form noValidate onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* LEFT 65% (8 cols) */}
          <div className="space-y-4 lg:col-span-8">
            {/* Card 1: Province Milestones & Address */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-[#0F172A]">
                1. Mốc Tỉnh đi – Tỉnh đến &amp; Địa chỉ giao nhận
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-3">
                  <div className="text-xs font-bold text-[#0F4C81]">Người gửi</div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      Kho lấy hàng đã lưu
                    </label>
                    <select
                      value={selectedAddrId}
                      onChange={(e) => {
                        const a = savedForUser.find((x) => x.id === e.target.value);
                        setSelectedAddrId(e.target.value);
                        if (a) {
                          setOriginProvinceId(a.provinceId);
                          setSenderAddress(a.streetAddress);
                        }
                      }}
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
                    >
                      {savedForUser.length === 0 && (
                        <option value="">-- Chưa có kho lưu sẵn (nhập bên dưới) --</option>
                      )}
                      {savedForUser.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      Tìm nhanh Tỉnh/TP / Phường/Xã gửi
                    </label>
                    <ProvinceWardSlashInput
                      provinces={state.provinces}
                      hubs={state.hubs}
                      value={senderLocationQuery}
                      onChange={setSenderLocationQuery}
                      onSelectSuggestion={(sug) => {
                        setOriginProvinceId(sug.provinceId);
                        if (sug.ward && !senderAddress.trim()) {
                          setSenderAddress(`${sug.ward}, ${sug.provinceName}`);
                        }
                      }}
                      placeholder="Gõ Tỉnh/TP / Phường/Xã (VD: Hà Nội / Gia Thụy)..."
                      ariaLabel="Tìm nhanh Tỉnh/TP và Phường/Xã điểm gửi"
                      inputClassName="h-9"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      Mốc Tỉnh/TP đi
                      <RequiredMark />
                    </label>
                    <select
                      value={originProvinceId}
                      onChange={(e) => setOriginProvinceId(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
                    >
                      {state.provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      Địa chỉ chi tiết (Google Places)
                      <RequiredMark />
                    </label>
                    <input
                      id="order-senderAddress"
                      value={senderAddress}
                      placeholder="VD: 144 Xuân Thủy, Cầu Giấy, Hà Nội"
                      onBlur={() => handleFieldBlur('senderAddress')}
                      onChange={(e) => {
                        setSenderAddress(e.target.value);
                        if (hasSubmitted) setFieldErrors(validateOrderForm({ senderAddress: e.target.value }));
                      }}
                      className={`h-10 w-full rounded-lg border px-2.5 text-xs focus:outline-hidden ${errorInputClass(Boolean(fieldErrors.senderAddress))}`}
                    />
                    <FieldError message={fieldErrors.senderAddress || undefined} />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-bold text-[#C2410C]">Người nhận</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                        Tên người nhận
                        <RequiredMark />
                      </label>
                      <input
                        id="order-receiverName"
                        value={receiverName}
                        placeholder="Nhập họ tên người nhận"
                        onBlur={() => handleFieldBlur('receiverName')}
                        onChange={(e) => {
                          setReceiverName(e.target.value);
                          if (hasSubmitted) setFieldErrors(validateOrderForm({ receiverName: e.target.value }));
                        }}
                        className={`h-10 w-full rounded-lg border px-2.5 text-xs focus:outline-hidden ${errorInputClass(Boolean(fieldErrors.receiverName))}`}
                      />
                      <FieldError message={fieldErrors.receiverName || undefined} />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                        Số điện thoại
                        <RequiredMark />
                      </label>
                      <input
                        id="order-receiverPhone"
                        value={receiverPhone}
                        placeholder="VD: 0912345678"
                        onBlur={() => handleFieldBlur('receiverPhone')}
                        onChange={(e) => {
                          setReceiverPhone(e.target.value);
                          if (hasSubmitted) setFieldErrors(validateOrderForm({ receiverPhone: e.target.value }));
                        }}
                        className={`h-10 w-full rounded-lg border px-2.5 text-xs focus:outline-hidden ${errorInputClass(Boolean(fieldErrors.receiverPhone))}`}
                      />
                      <FieldError message={fieldErrors.receiverPhone || undefined} />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      Tìm nhanh Tỉnh/TP / Phường/Xã nhận
                    </label>
                    <ProvinceWardSlashInput
                      provinces={state.provinces}
                      hubs={state.hubs}
                      value={receiverLocationQuery}
                      onChange={setReceiverLocationQuery}
                      onSelectSuggestion={(sug) => {
                        setDestProvinceId(sug.provinceId);
                        if (sug.ward && !receiverAddress.trim()) {
                          setReceiverAddress(`${sug.ward}, ${sug.provinceName}`);
                        }
                      }}
                      placeholder="Gõ Tỉnh/TP / Phường/Xã (VD: Lâm Đồng / Phan Thiết)..."
                      ariaLabel="Tìm nhanh Tỉnh/TP và Phường/Xã điểm nhận"
                      inputClassName="h-9"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      Mốc Tỉnh/TP đến
                      <RequiredMark />
                    </label>
                    <select
                      value={destProvinceId}
                      onChange={(e) => setDestProvinceId(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium"
                    >
                      {state.provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="relative">
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#475569]">
                        Địa chỉ chi tiết (Google Places)
                        <RequiredMark />
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        Đã xác thực GPS
                      </span>
                    </div>
                    <input
                      id="order-receiverAddress"
                      value={receiverAddress}
                      onFocus={() => setShowPlaceDropdown(true)}
                      onBlur={() => {
                        setTimeout(() => setShowPlaceDropdown(false), 180);
                        handleFieldBlur('receiverAddress');
                      }}
                      onChange={(e) => {
                        setReceiverAddress(e.target.value);
                        if (hasSubmitted) setFieldErrors(validateOrderForm({ receiverAddress: e.target.value }));
                      }}
                      className={`h-10 w-full rounded-lg border px-2.5 text-xs focus:outline-hidden ${errorInputClass(Boolean(fieldErrors.receiverAddress))}`}
                    />
                    <FieldError message={fieldErrors.receiverAddress || undefined} />
                    {showPlaceDropdown && (
                      <div className="absolute z-20 mt-1 w-full rounded-xl border border-[#CBD5E1] bg-white py-1 shadow-lg">
                        {RECEIVER_PLACES_HINTS.map((h) => (
                          <button
                            key={h.label}
                            type="button"
                            onMouseDown={() => {
                              setReceiverAddress(h.label);
                              setDestProvinceId(h.provinceId);
                              setShowPlaceDropdown(false);
                            }}
                            className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-[#EFF6FF]"
                          >
                            <span>{h.label}</span>
                            <span className="text-[10px] text-[#64748B]">Google Places</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {nearestOriginHubMatch && suggestedDestHubMatch && (
                <div className="mt-4 grid grid-cols-1 gap-2 rounded-xl border border-[#DBEAFE] bg-[#EFF6FF]/70 p-3 text-xs sm:grid-cols-2 dark:border-slate-700 dark:bg-slate-800/70">
                  <div>
                    <span className="font-semibold text-[#0F4C81] dark:text-sky-400">
                      Kho gốc gần Shop (Hệ thống tự chọn):
                    </span>{' '}
                    <strong className="text-[#0F172A] dark:text-slate-100">
                      {nearestOriginHubMatch.hub.name} ({nearestOriginHubMatch.hub.hubCode})
                    </strong>
                  </div>
                  <div>
                    <span className="font-semibold text-[#C2410C] dark:text-orange-400">
                      Kho đích gợi ý gần Khách:
                    </span>{' '}
                    <strong className="text-[#0F172A] dark:text-slate-100">
                      {suggestedDestHubMatch.hub.name} ({suggestedDestHubMatch.hub.hubCode}) •{' '}
                      {suggestedDestHubMatch.distanceKm} km
                    </strong>
                  </div>
                </div>
              )}
            </section>

            {/* Card 2: Package Specs & COD */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  2. Thông số kiện hàng &amp; Thu hộ COD
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {quote.parcelTierLabel && (
                    <ToneBadge tone={quote.parcelTier === 'LIGHT' ? 'green' : 'orange'}>
                      {quote.parcelTierLabel}
                    </ToneBadge>
                  )}
                  <span className="rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1 text-[11px] font-semibold text-[#0F4C81]">
                    Khối lượng quy đổi: {quote.volumetricWeightKg} kg (D×R×C / {quote.volumetricDivisor ?? 5000})
                  </span>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-3">
                {[
                  { label: 'Dài (cm)', v: lengthCm, s: setLengthCm },
                  { label: 'Rộng (cm)', v: widthCm, s: setWidthCm },
                  { label: 'Cao (cm)', v: heightCm, s: setHeightCm },
                  { label: 'KL thực (kg)', v: actualWeightKg, s: setActualWeightKg },
                ].map((x) => (
                  <div key={x.label}>
                    <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                      {x.label}
                      <RequiredMark />
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      value={x.v}
                      onChange={(e) => x.s(Number(e.target.value) || 1)}
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums"
                    />
                  </div>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Loại hàng hóa
                    <RequiredMark />
                  </label>
                  <select
                    value={cargoType}
                    onChange={(e) => setCargoType(e.target.value as CargoType)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-2 text-xs font-medium"
                  >
                    {(Object.keys(CARGO_LABELS) as CargoType[]).map((c) => (
                      <option key={c} value={c}>
                        {CARGO_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Giá trị khai báo (VNĐ)
                    {cargoType === 'HIGH_VALUE' && <RequiredMark />}
                  </label>
                  <MoneyInput
                    aria-label="Giá trị khai báo (VNĐ)"
                    value={declaredValue}
                    onValueChange={setDeclaredValue}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-2.5 text-sm font-semibold tabular-nums focus:outline-hidden"
                  />
                  <span className="text-[10px] text-[#0F4C81]">
                    Miễn phí ≤ 1.000.000 ₫ • Bắt buộc bảo hiểm khi &gt; 1.000.000 ₫
                  </span>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#475569]">
                    Tiền thu hộ COD (VNĐ)
                  </label>
                  <MoneyInput
                    id="order-codAmount"
                    aria-label="Tiền thu hộ COD (VNĐ)"
                    value={codAmount}
                    onBlur={() => handleFieldBlur('codAmount')}
                    onValueChange={(nextVal) => {
                      setCodAmount(nextVal);
                      if (hasSubmitted) setFieldErrors(validateOrderForm({ codAmount: nextVal }));
                    }}
                    className={`h-10 w-full rounded-lg border px-2.5 text-sm font-semibold tabular-nums focus:outline-hidden ${errorInputClass(Boolean(fieldErrors.codAmount))}`}
                  />
                  <FieldError message={fieldErrors.codAmount || undefined} />
                </div>
              </div>
            </section>

            {/* Card 3: Delivery Model & Speed */}
            <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <h2 className="text-sm font-bold text-[#0F172A]">
                3. Hình thức giao nhận &amp; Gói tốc độ Đường bộ
              </h2>

              <div className="mt-3 flex flex-wrap gap-2">
                {[
                  { id: 'DOOR_TO_DOOR', label: 'Lấy & giao tận nơi (Door-to-Door)' },
                  { id: 'DROP_OFF_TO_DOOR', label: 'Gửi tại bưu cục (Drop-off)' },
                  { id: 'HUB_TO_HUB', label: 'Gửi & nhận tại kho (Hub-to-Hub)' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDeliveryModel(m.id as DeliveryModel)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
                      deliveryModel === m.id
                        ? 'border-[#0F4C81] bg-[#0F4C81] text-white'
                        : 'border-[#CBD5E1] bg-white text-[#334155]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="mt-3 grid grid-cols-4 gap-2.5">
                {(['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY'] as ServiceSpeed[]).map(
                  (sp) => {
                    const spCheck = isSpeedAllowedForVehicle(vehicleType, sp);
                    const active = serviceSpeed === sp && spCheck.allowed;
                    return (
                      <button
                        key={sp}
                        type="button"
                        disabled={!spCheck.allowed}
                        title={spCheck.reason}
                        onClick={() => setServiceSpeed(sp)}
                        className={`rounded-xl border p-3 text-left ${
                          !spCheck.allowed
                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-60'
                            : active
                              ? 'border-[#F97316] bg-[#FFF7ED]'
                              : 'border-[#E2E8F0] bg-white'
                        }`}
                      >
                        <div className="text-xs font-bold text-[#0F172A]">
                          {SPEED_LABELS[sp].split(' ')[0]}
                        </div>
                        <div className="mt-0.5 text-[11px] text-[#64748B]">
                          {!spCheck.allowed
                            ? 'Không hỗ trợ xe máy'
                            : sp === 'EXPRESS'
                              ? '18–24h'
                              : sp === 'FAST'
                                ? '24–36h'
                                : sp === 'STANDARD'
                                  ? '2–3 ngày'
                                  : '3–4 ngày'}
                        </div>
                      </button>
                    );
                  },
                )}
              </div>

              <div className="mt-3">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-[#475569]">
                  <span>Phương tiện vận chuyển (5 loại xe đường bộ)</span>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        ['ZONE_WEIGHT', 'Bưu kiện / Ghép'],
                        ['DISTANCE_TIER', 'Theo km (≤300km)'],
                        ['TRUCK_CHARTER', 'Nguyên chuyến cố định'],
                      ] as const
                    ).map(([m, lbl]) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => {
                          setPricingModel(m);
                          if (m === 'TRUCK_CHARTER' && vehicleType === 'MOTORBIKE') {
                            setVehicleType('TRUCK_2T');
                          }
                        }}
                        className={`rounded-md px-2 py-0.5 text-[10px] font-bold ${
                          pricingModel === m
                            ? 'bg-[#0F4C81] text-white'
                            : 'bg-slate-100 text-[#475569]'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {(
                    [
                      { type: 'MOTORBIKE', label: `Xe máy (≤50kg • ≤${MOTORBIKE_MAX_DISTANCE_KM}km)` },
                      { type: 'VAN', label: 'Xe Van (≤800kg)' },
                      { type: 'TRUCK_2T', label: 'Xe tải 2T' },
                      { type: 'TRUCK_5T', label: 'Xe tải 5T' },
                      { type: 'TRUCK_CONTAINER', label: 'Container 28T' },
                    ] as { type: RoadVehicleType; label: string }[]
                  ).map((v) => {
                    const lockedByCharter =
                      v.type === 'MOTORBIKE' && pricingModel === 'TRUCK_CHARTER';
                    const active = vehicleType === v.type && !lockedByCharter;
                    return (
                      <button
                        key={v.type}
                        type="button"
                        disabled={lockedByCharter}
                        title={
                          lockedByCharter
                            ? 'Xe máy không hỗ trợ gói thuê xe tải nguyên chuyến (TRUCK_CHARTER)'
                            : undefined
                        }
                        onClick={() => {
                          setVehicleType(v.type);
                          if (v.type === 'MOTORBIKE' && serviceSpeed === 'ECONOMY') {
                            setServiceSpeed('STANDARD');
                          }
                        }}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] font-semibold transition ${
                          lockedByCharter
                            ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400'
                            : active
                              ? 'border-[#0F4C81] bg-[#EFF6FF] text-[#0F4C81]'
                              : 'border-[#CBD5E1] bg-white text-[#334155] hover:bg-slate-50'
                        }`}
                      >
                        {v.label}
                        {lockedByCharter && (
                          <span className="mt-0.5 flex items-center justify-center gap-0.5 text-[10px] font-bold text-red-600">
                            <Lock className="h-2.5 w-2.5" />
                            Chặn
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {isSameProvince && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-orange-200 bg-[#FFF7ED] px-3 py-2 text-[11px]">
                    <label htmlFor="order-delivery-distance" className="font-semibold text-[#9A3412]">
                      Khoảng cách lấy → giao / bưu cục nội tỉnh (km) — Xe máy áp dụng ≤ {MOTORBIKE_MAX_DISTANCE_KM} km:
                    </label>
                    <input
                      id="order-delivery-distance"
                      type="number"
                      min="1"
                      max="100"
                      step="0.5"
                      value={deliveryDistanceKm}
                      onChange={(e) =>
                        setDeliveryDistanceKm(Math.max(1, Number(e.target.value) || 1))
                      }
                      className="h-8 w-20 rounded-md border border-orange-300 bg-white px-2 text-xs font-bold tabular-nums"
                    />
                  </div>
                )}
                {!quote.vehicleCheck.allowed && (
                  <FieldError message={quote.vehicleCheck.reason} />
                )}
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-4 border-t border-[#F1F5F9] pt-3 text-xs">
                <label className="inline-flex items-center gap-1.5 font-medium">
                  <input
                    type="radio"
                    name="feePayer"
                    checked={feePayer === 'SENDER'}
                    onChange={() => setFeePayer('SENDER')}
                  />
                  Người gửi trả cước
                </label>
                <label className="inline-flex items-center gap-1.5 font-medium">
                  <input
                    type="radio"
                    name="feePayer"
                    checked={feePayer === 'RECEIVER'}
                    onChange={() => setFeePayer('RECEIVER')}
                  />
                  Người nhận trả cước
                </label>
                <label
                  className={`inline-flex items-center gap-1.5 font-medium ${
                    !canMonthlyDebt ? 'text-slate-400' : 'text-[#0F172A]'
                  }`}
                >
                  <input
                    type="radio"
                    name="feePayer"
                    disabled={!canMonthlyDebt}
                    checked={feePayer === 'MONTHLY_DEBT'}
                    onChange={() => setFeePayer('MONTHLY_DEBT')}
                  />
                  Công nợ cuối tháng B2B
                  {!canMonthlyDebt && (
                    <span className="inline-flex items-center gap-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px]">
                      <Lock className="h-2.5 w-2.5" /> Enterprise
                    </span>
                  )}
                </label>
              </div>
            </section>
          </div>

          {/* RIGHT 35% (4 cols) Sticky Summary */}
          <div className="lg:col-span-4">
            <div className="sticky top-6 space-y-3 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Tóm tắt cước Đường bộ
                </h2>
                <ToneBadge tone="navy">
                  {ZONE_LABELS[quote.zoneType]} • {quote.standardDistanceKm} km
                </ToneBadge>
              </div>

              <VietnamCorridorMap
                originName={originProv.name}
                destName={destProv.name}
                originPoint={[originProv.centerLng, originProv.centerLat]}
                destPoint={[destProv.centerLng, destProv.centerLat]}
                heightClass="h-40"
              />
              <p className="text-center text-[11px] text-[#64748B]">
                {pricingModel === 'TRUCK_CHARTER'
                  ? 'Cước cố định tuyến liên tỉnh — Tài xế tự chọn đường đi'
                  : 'Cước khóa cố định theo cặp Tỉnh • Tài xế tự chọn tuyến phù hợp'}
              </p>

              <dl className="space-y-1.5 border-t border-[#F1F5F9] pt-3 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[#475569]">Cước cơ bản ({quote.chargeableWeightKg}kg):</dt>
                  <dd className="font-semibold tabular-nums">{formatVnd(quote.baseFreightFee)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#475569]">Điều chỉnh tốc độ (×{quote.speedMultiplier}):</dt>
                  <dd className="font-semibold tabular-nums">{formatVnd(quote.speedSurcharge)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#475569]">Phụ phí hàng hóa:</dt>
                  <dd className="font-semibold tabular-nums">{formatVnd(quote.cargoSurcharge)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#475569]">Phụ phí xăng dầu (5%):</dt>
                  <dd className="font-semibold tabular-nums">{formatVnd(quote.fuelSurcharge)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-emerald-700">Chiết khấu Hạng {customerTier} (-{quote.discountRate}%):</dt>
                  <dd className="font-semibold text-emerald-700 tabular-nums">
                    -{formatVnd(quote.discountAmount)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#475569]">Phí bảo hiểm khai giá:</dt>
                  <dd className="font-semibold tabular-nums">{formatVnd(quote.insuranceFee)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#475569]">Phí thu hộ COD:</dt>
                  <dd className="font-semibold tabular-nums">{formatVnd(quote.codFee)}</dd>
                </div>
              </dl>

              <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3">
                <span className="text-sm font-bold text-[#0F172A]">Tổng cước dự kiến</span>
                <span className="text-xl font-extrabold text-[#EA580C] tabular-nums">
                  {formatVnd(quote.totalShippingFee)}
                </span>
              </div>

              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-[#F97316] text-sm font-bold text-white shadow-xs hover:bg-[#EA580C]"
              >
                Xác nhận tạo vận đơn
              </button>
              <Link
                to="/portal/orders"
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[#0F4C81] text-xs font-bold text-[#0F4C81] hover:bg-[#EFF6FF]"
              >
                <Printer className="h-4 w-4" />
                Quản lý &amp; In nhãn PDF / QR
              </Link>
            </div>
          </div>
        </form>
      </div>

      <Modal
        open={Boolean(createdOrder)}
        onClose={() => {
          setCreatedOrder(null);
          navigate('/portal/orders');
        }}
        title={
          createdOrder
            ? `Đã tạo vận đơn #${createdOrder.waybillCode}`
            : ''
        }
        subtitle="Đơn hàng đã phân rã chặng đường bộ & sẵn sàng in nhãn nhiệt A5/A6."
        maxWidthClass="max-w-lg"
      >
        {createdOrder && (
          <WaybillLabelCard
            order={createdOrder}
            originProvince={originProv}
            destProvince={destProv}
            onPrint={() => window.print()}
          />
        )}
      </Modal>
    </CustomerLayout>
  );
}
