import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  ShieldCheck,
  Truck,
  UploadCloud,
  UserCheck,
  Warehouse,
} from 'lucide-react';
import type { CustomerTier, RoadVehicleType } from '../../types/domain';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { BrandLogo } from '../../components/ui/BrandLogo';
import { FieldError } from '../../components/ui/FieldError';
import { RequiredMark } from '../../components/ui/FormLabel';
import { ThemeToggle } from '../../components/ui/ThemeToggle';
import {
  errorInputClass,
  registerSchema,
  type RegisterFormValues,
} from '../../validation/schemas';

const VEHICLE_PRESETS: {
  type: RoadVehicleType;
  label: string;
  limit: string;
  maxKg: number;
  maxCbm: number;
}[] = [
  { type: 'MOTORBIKE', label: 'Xe máy', limit: '≤50kg', maxKg: 50, maxCbm: 0.25 },
  { type: 'VAN', label: 'Xe van', limit: '≤800kg', maxKg: 800, maxCbm: 5 },
  { type: 'TRUCK_2T', label: 'Xe tải 2T', limit: '≤2.000kg', maxKg: 2000, maxCbm: 10 },
  { type: 'TRUCK_5T', label: 'Xe tải 5–10T', limit: '5–10 tấn', maxKg: 5000, maxCbm: 22 },
  { type: 'TRUCK_CONTAINER', label: 'Container', limit: '≤30.000kg', maxKg: 28000, maxCbm: 65 },
];

export function RegisterPage() {
  const { state, registerAccountAsync } = useOmniLogiXStore();
  const navigate = useNavigate();

  const [showPwd, setShowPwd] = useState(false);
  const [gplxFile, setGplxFile] = useState('gplx_upload.jpg');
  const [vehicleFile, setVehicleFile] = useState('');
  const [agreed, setAgreed] = useState(true);
  const [agreementError, setAgreementError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    clearErrors,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    reValidateMode: 'onChange',
    shouldFocusError: true,
    defaultValues: {
      role: 'CUSTOMER',
      tier: 'SHOP',
      fullName: '',
      phone: '',
      email: '',
      password: '',
      confirmPassword: '',
      companyName: '',
      taxCode: '',
      homeProvinceId: 'prov-hn',
      assignedHubId: state.hubs[0]?.id ?? 'hub-hn-01',
      vehicleType: 'TRUCK_5T',
      plateNumber: '',
      licenseNumber: '',
    },
  });

  const roleTab = watch('role');
  const customerTier = watch('tier') ?? 'SHOP';
  const vehicleType = watch('vehicleType') ?? 'TRUCK_5T';

  const selectedVehicleMeta =
    VEHICLE_PRESETS.find((v) => v.type === vehicleType) ?? VEHICLE_PRESETS[3];

  const handleTabSwitch = (tab: 'CUSTOMER' | 'DRIVER' | 'OPERATIONS_STAFF') => {
    setValue('role', tab, { shouldValidate: false });
    clearErrors();
    setServerError(null);
    setPendingNotice(null);
    setAgreementError(null);
  };

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    setPendingNotice(null);
    setAgreementError(null);

    if (!agreed) {
      setAgreementError('Vui lòng đồng ý với Điều khoản vận hành Super Fast Delivery.');
      return;
    }

    const res = await registerAccountAsync({
      role: values.role,
      fullName: values.fullName,
      email: values.email,
      phone: values.phone,
      password: values.password,
      tier: values.tier as CustomerTier | undefined,
      companyName: values.companyName || values.fullName,
      taxCode: values.taxCode,
      homeProvinceId: values.homeProvinceId,
      assignedHubId: values.assignedHubId,
      vehicleType: values.vehicleType,
      plateNumber: values.plateNumber,
      licenseNumber: values.licenseNumber,
      maxWeightKg: selectedVehicleMeta.maxKg,
      maxVolumeCbm: selectedVehicleMeta.maxCbm,
    });

    if (!res.ok) {
      if (res.fieldErrors) {
        for (const [k, msg] of Object.entries(res.fieldErrors)) {
          setError(k as keyof RegisterFormValues, { type: 'server', message: msg });
        }
      }
      setServerError(res.error ?? 'Không thể đăng ký tài khoản.');
      return;
    }

    if (values.role === 'CUSTOMER') {
      navigate('/portal/dashboard');
    } else {
      const roleLabel =
        values.role === 'DRIVER'
          ? `Tài xế (${values.plateNumber})`
          : 'Nhân viên Kho (OPERATIONS_STAFF)';
      setPendingNotice(
        `Đã tiếp nhận đăng ký ${roleLabel} cho ${values.fullName} ở trạng thái PENDING_APPROVAL. Tài khoản chỉ có thể đăng nhập sau khi được Admin tổng hoặc Admin phụ thẩm định và kích hoạt.`,
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B1120]">
      <header className="flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-6 lg:px-12 dark:border-slate-800 dark:bg-[#0F172A]">
        <Link to="/">
          <BrandLogo />
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <ThemeToggle />
          <span className="hidden text-[#475569] sm:inline dark:text-slate-300">Đã có tài khoản?</span>
          <Link
            to="/login"
            className="rounded-lg border border-[#0F4C81] px-4 py-1.5 font-semibold text-[#0F4C81] hover:bg-[#EFF6FF] dark:border-sky-400/50 dark:text-sky-400 dark:hover:bg-sky-950/50"
          >
            Đăng nhập
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1160px] grid-cols-1 gap-6 px-6 py-8 lg:grid-cols-12">
        {/* Left 34% Benefits Card */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl bg-[#0F4C81] p-7 text-white shadow-sm">
            <h1 className="text-xl leading-snug font-bold">
              Tham gia mạng lưới vận tải đường bộ Super Fast Delivery
            </h1>
            <ul className="mt-5 space-y-3.5 text-xs leading-relaxed">
              {[
                {
                  title: 'Khách lẻ B2C',
                  desc: 'Tạo đơn nhanh, kích hoạt tài khoản ngay lập tức',
                },
                {
                  title: 'Chủ Shop TMĐT',
                  desc: 'Chiết khấu 5%–10%, Import Excel 500 đơn, Đối soát COD tự động',
                },
                {
                  title: 'Doanh nghiệp B2B',
                  desc: 'Chiết khấu 10%–20%, Thuê nguyên xe FTL & Công nợ cuối tháng',
                },
                {
                  title: 'Tài xế Đường bộ',
                  desc: 'Tự chủ chọn tuyến trên Google Maps, nhận chuyến theo Tỉnh & tải trọng',
                },
                {
                  title: 'Nhân viên Kho (Hub Staff)',
                  desc: 'Quét mã vạch nhập/xuất kho, đóng bảng kê chuyến xe liên tỉnh',
                },
              ].map((b) => (
                <li key={b.title} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#F97316]" />
                  <div>
                    <div className="font-bold text-white">{b.title}</div>
                    <div className="text-slate-200">{b.desc}</div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 p-3 text-xs text-slate-100">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#F97316]" />
              Tài xế &amp; Nhân viên Kho được Admin thẩm định trước khi cấp quyền.
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <h3 className="text-xs font-bold text-[#0F4C81]">
              Phân hạng khi đăng ký Khách hàng (3 Hạng)
            </h3>
            <div className="mt-2.5 space-y-2 text-xs">
              {(
                [
                  { tier: 'INDIVIDUAL', label: 'Cá nhân (B2C • 0%)' },
                  { tier: 'SHOP', label: 'Chủ Shop (TMĐT • 5–10%)' },
                  { tier: 'ENTERPRISE', label: 'Doanh nghiệp (B2B • Tên công ty & MST)' },
                ] as const
              ).map((t) => (
                <button
                  key={t.tier}
                  type="button"
                  onClick={() => {
                    handleTabSwitch('CUSTOMER');
                    setValue('tier', t.tier, { shouldValidate: false });
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-left font-medium transition ${
                    roleTab === 'CUSTOMER' && customerTier === t.tier
                      ? 'border-[#F97316] bg-[#FFF7ED] text-[#C2410C]'
                      : 'border-[#E2E8F0] text-[#334155] hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right 66% Tabbed Form */}
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-7 shadow-xs lg:col-span-8">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F1F5F9] p-1">
            <button
              type="button"
              onClick={() => handleTabSwitch('CUSTOMER')}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition ${
                roleTab === 'CUSTOMER'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>Khách hàng (Dùng ngay)</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabSwitch('DRIVER')}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition ${
                roleTab === 'DRIVER'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Truck className="h-4 w-4 shrink-0" />
              <span>Tài xế Đường bộ</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabSwitch('OPERATIONS_STAFF')}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition ${
                roleTab === 'OPERATIONS_STAFF'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Warehouse className="h-4 w-4 shrink-0" />
              <span>Nhân viên Kho</span>
            </button>
          </div>

          {(roleTab === 'DRIVER' || roleTab === 'OPERATIONS_STAFF') && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              Tài khoản {roleTab === 'DRIVER' ? 'Tài xế' : 'Nhân viên Kho'} sau khi đăng ký sẽ ở trạng thái{' '}
              <strong>PENDING_APPROVAL</strong> chờ Admin tổng hoặc Admin phụ xét duyệt trước khi đăng nhập.
            </div>
          )}

          {serverError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-[#DC2626]"
            >
              {serverError}
            </div>
          )}

          {pendingNotice && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <div className="font-bold">{pendingNotice}</div>
              <Link
                to="/login"
                className="mt-2 inline-block font-bold text-[#0F4C81] underline"
              >
                Quay lại trang Đăng nhập →
              </Link>
            </div>
          )}

          <form noValidate onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-5">
            <div>
              <h2 className="text-sm font-bold text-[#0F172A]">
                Thông tin cá nhân &amp; Tài khoản
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-fullname"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Họ và tên
                    <RequiredMark />
                  </label>
                  <input
                    id="reg-fullname"
                    placeholder="Nguyễn Văn A"
                    {...register('fullName')}
                    className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.fullName))}`}
                  />
                  <FieldError message={errors.fullName?.message} />
                </div>

                <div>
                  <label
                    htmlFor="reg-phone"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Số điện thoại
                    <RequiredMark />
                  </label>
                  <input
                    id="reg-phone"
                    placeholder="0912345678"
                    {...register('phone')}
                    className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.phone))}`}
                  />
                  <FieldError message={errors.phone?.message} />
                </div>

                <div>
                  <label
                    htmlFor="reg-email"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Email
                    <RequiredMark />
                  </label>
                  <input
                    id="reg-email"
                    type="text"
                    placeholder="email@superfast.vn"
                    {...register('email')}
                    className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.email))}`}
                  />
                  <FieldError message={errors.email?.message} />
                </div>

                {roleTab === 'DRIVER' ? (
                  <div>
                    <label
                      htmlFor="reg-province"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Mốc Tỉnh/Thành phố hoạt động chính
                      <RequiredMark />
                    </label>
                    <select
                      id="reg-province"
                      {...register('homeProvinceId')}
                      className={`h-10 w-full rounded-lg border bg-white px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.homeProvinceId))}`}
                    >
                      {state.provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.homeProvinceId?.message} />
                  </div>
                ) : roleTab === 'OPERATIONS_STAFF' ? (
                  <div>
                    <label
                      htmlFor="reg-hub"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Bưu cục / Kho làm việc đăng ký
                      <RequiredMark />
                    </label>
                    <select
                      id="reg-hub"
                      {...register('assignedHubId')}
                      className={`h-10 w-full rounded-lg border bg-white px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.assignedHubId))}`}
                    >
                      {state.hubs.map((h) => (
                        <option key={h.id} value={h.id}>
                          {h.hubCode} — {h.name}
                        </option>
                      ))}
                    </select>
                    <FieldError message={errors.assignedHubId?.message} />
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="reg-tier"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Phân hạng Khách hàng
                      <RequiredMark />
                    </label>
                    <select
                      id="reg-tier"
                      {...register('tier')}
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm focus:border-[#0F4C81] focus:outline-hidden"
                    >
                      <option value="INDIVIDUAL">Cá nhân B2C (0%)</option>
                      <option value="SHOP">Chủ Shop TMĐT (Chiết khấu 8%)</option>
                      <option value="ENTERPRISE">Doanh nghiệp B2B (15% + Công nợ)</option>
                    </select>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="reg-password"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Mật khẩu mạnh
                    <RequiredMark />
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPwd ? 'text' : 'password'}
                      placeholder="VD: SuperFast@2026"
                      {...register('password')}
                      className={`h-10 w-full rounded-lg border px-3 pr-9 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.password))}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd((v) => !v)}
                      aria-label="Hiện/ẩn mật khẩu"
                      className="absolute top-2.5 right-2.5 text-[#64748B]"
                    >
                      {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <FieldError message={errors.password?.message} />
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Xác nhận mật khẩu
                    <RequiredMark />
                  </label>
                  <input
                    id="reg-confirm"
                    type={showPwd ? 'text' : 'password'}
                    placeholder="Nhập lại mật khẩu"
                    {...register('confirmPassword')}
                    className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.confirmPassword))}`}
                  />
                  <FieldError message={errors.confirmPassword?.message} />
                </div>
              </div>
            </div>

            {roleTab === 'CUSTOMER' && customerTier !== 'INDIVIDUAL' && (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-company"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Tên Shop / Doanh nghiệp
                    {customerTier === 'ENTERPRISE' && <RequiredMark />}
                  </label>
                  <input
                    id="reg-company"
                    placeholder="VD: Shop Minh Anh hoặc Công ty Việt Đức"
                    {...register('companyName')}
                    className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.companyName))}`}
                  />
                  <FieldError message={errors.companyName?.message} />
                </div>
                {customerTier === 'ENTERPRISE' && (
                  <div>
                    <label
                      htmlFor="reg-tax"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Mã số thuế doanh nghiệp
                      <RequiredMark />
                    </label>
                    <input
                      id="reg-tax"
                      placeholder="0108844221"
                      {...register('taxCode')}
                      className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.taxCode))}`}
                    />
                    <FieldError message={errors.taxCode?.message} />
                  </div>
                )}
              </div>
            )}

            {roleTab === 'DRIVER' && (
              <>
                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Thông tin Phương tiện Đường bộ &amp; Giấy phép lái xe
                  </h2>
                  <div className="mt-2.5 grid grid-cols-5 gap-2.5">
                    {VEHICLE_PRESETS.map((v) => {
                      const active = v.type === vehicleType;
                      return (
                        <button
                          key={v.type}
                          type="button"
                          onClick={() =>
                            setValue('vehicleType', v.type, { shouldValidate: true })
                          }
                          className={`relative rounded-xl border p-2.5 text-center transition ${
                            active
                              ? 'border-[#F97316] bg-[#FFF7ED] text-[#C2410C]'
                              : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-xs font-bold">{v.label}</div>
                          <div className="mt-0.5 text-[11px] opacity-80">{v.limit}</div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-3.5 md:grid-cols-3">
                    <div>
                      <label
                        htmlFor="reg-plate"
                        className="mb-1 block text-xs font-medium text-[#475569]"
                      >
                        Biển số xe (Unique)
                        <RequiredMark />
                      </label>
                      <input
                        id="reg-plate"
                        placeholder="29H-884.99"
                        {...register('plateNumber')}
                        className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.plateNumber))}`}
                      />
                      <FieldError message={errors.plateNumber?.message} />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-gplx"
                        className="mb-1 block text-xs font-medium text-[#475569]"
                      >
                        Số Giấy phép lái xe (GPLX)
                        <RequiredMark />
                      </label>
                      <input
                        id="reg-gplx"
                        placeholder="010198004512"
                        {...register('licenseNumber')}
                        className={`h-10 w-full rounded-lg border px-3 text-sm focus:outline-hidden ${errorInputClass(Boolean(errors.licenseNumber))}`}
                      />
                      <FieldError message={errors.licenseNumber?.message} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569]">
                        Tải trọng (kg) / Thể tích (m³)
                      </label>
                      <div className="flex h-10 items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm font-semibold text-[#0F172A]">
                        {selectedVehicleMeta.maxKg.toLocaleString('vi-VN')} kg •{' '}
                        {selectedVehicleMeta.maxCbm} m³
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Tải lên hồ sơ xác minh (Chờ Admin duyệt)
                  </h2>
                  <div className="mt-2.5 grid grid-cols-1 gap-3.5 md:grid-cols-2">
                    <label className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 text-center hover:border-[#0F4C81]">
                      <span className="text-xs font-semibold text-[#0F172A]">
                        Ảnh chụp Bằng lái xe (Mặt trước &amp; sau)
                      </span>
                      <span className="mt-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        {gplxFile} ✓
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          setGplxFile(e.target.files?.[0]?.name || 'gplx_hang_c.jpg')
                        }
                      />
                    </label>
                    <label className="flex h-24 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-3 text-center hover:border-[#0F4C81]">
                      <UploadCloud className="h-5 w-5 text-[#64748B]" />
                      <span className="mt-1 text-xs font-semibold text-[#0F172A]">
                        Ảnh Đăng ký xe / Cà vẹt &amp; Ảnh xe
                      </span>
                      <span className="mt-0.5 text-[11px] text-[#64748B]">
                        {vehicleFile ? `${vehicleFile} ✓` : 'Kéo thả hoặc bấm tải ảnh (.JPG, .PNG)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) =>
                          setVehicleFile(e.target.files?.[0]?.name || 'cavet_xe.jpg')
                        }
                      />
                    </label>
                  </div>
                </div>
              </>
            )}

            <div className="space-y-2 border-t border-[#E2E8F0] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-[#475569]">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      if (e.target.checked) setAgreementError(null);
                    }}
                    className="rounded border-[#CBD5E1]"
                  />
                  Tôi đồng ý với Điều khoản vận hành &amp; Chính sách bảo mật Super Fast Delivery
                </label>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-11 rounded-xl bg-[#F97316] px-6 text-sm font-bold text-white shadow-xs hover:bg-[#EA580C] disabled:opacity-60"
                >
                  {isSubmitting
                    ? 'Đang xử lý...'
                    : roleTab === 'DRIVER'
                      ? 'Gửi hồ sơ đăng ký tài xế'
                      : roleTab === 'OPERATIONS_STAFF'
                        ? 'Gửi đăng ký Nhân viên Kho'
                        : 'Tạo tài khoản Khách hàng'}
                </button>
              </div>
              {agreementError && <FieldError message={agreementError} />}
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
