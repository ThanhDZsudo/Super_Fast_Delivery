import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  ShieldCheck,
  Truck,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import type { CustomerTier, RoadVehicleType } from '../../types/domain';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { BrandLogo } from '../../components/ui/BrandLogo';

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
  const { state, registerCustomer, registerDriver } = useOmniLogiXStore();
  const navigate = useNavigate();

  const [roleTab, setRoleTab] = useState<'CUSTOMER' | 'DRIVER'>('DRIVER');
  const [customerTier, setCustomerTier] = useState<CustomerTier>('SHOP');

  const [fullName, setFullName] = useState('Nguyễn Văn Hùng');
  const [phone, setPhone] = useState('0912345678');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('123456');
  const [confirmPwd, setConfirmPwd] = useState('123456');

  // Customer fields
  const [companyName, setCompanyName] = useState('');
  const [taxCode, setTaxCode] = useState('');

  // Driver fields
  const [homeProvinceId, setHomeProvinceId] = useState('prov-hn');
  const [vehicleType, setVehicleType] = useState<RoadVehicleType>('TRUCK_5T');
  const [plateNumber, setPlateNumber] = useState('29H-884.99');
  const [licenseNumber, setLicenseNumber] = useState('010198004512');
  const [gplxFile, setGplxFile] = useState('gplx_hang_c.jpg');
  const [vehicleFile, setVehicleFile] = useState('');
  const [agreed, setAgreed] = useState(true);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);

  const selectedVehicleMeta =
    VEHICLE_PRESETS.find((v) => v.type === vehicleType) ?? VEHICLE_PRESETS[3];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setPendingNotice(null);

    if (!agreed) {
      setErrorMsg('Vui lòng đồng ý với Điều khoản vận hành OmniLogiX.');
      return;
    }
    if (password !== confirmPwd) {
      setErrorMsg('Mật khẩu xác nhận không khớp.');
      return;
    }

    if (roleTab === 'CUSTOMER') {
      const res = registerCustomer({
        fullName,
        email: email || `shop.${Date.now()}@omnilogix.vn`,
        phone,
        password,
        tier: customerTier,
        companyName: companyName || fullName,
        taxCode,
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Không thể đăng ký tài khoản.');
        return;
      }
      navigate('/portal/dashboard');
    } else {
      const res = registerDriver({
        fullName,
        email: email || `driver.${Date.now()}@omnilogix.vn`,
        phone,
        password,
        homeProvinceId,
        vehicleType,
        plateNumber,
        licenseNumber,
        maxWeightKg: selectedVehicleMeta.maxKg,
        maxVolumeCbm: selectedVehicleMeta.maxCbm,
        gplxDocName: gplxFile || 'gplx_upload.jpg',
        vehicleDocName: vehicleFile || 'cavet_upload.jpg',
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Không thể gửi hồ sơ.');
        return;
      }
      setPendingNotice(
        `Đã tiếp nhận hồ sơ tài xế ${fullName} (${plateNumber}) ở trạng thái Chờ Admin duyệt (PENDING_APPROVAL). Bạn có thể đăng nhập Admin để duyệt hồ sơ tại /admin/fleet-drivers.`,
      );
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <header className="flex h-16 items-center justify-between border-b border-[#E2E8F0] bg-white px-6 lg:px-12">
        <Link to="/">
          <BrandLogo />
        </Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-[#475569]">Đã có tài khoản?</span>
          <Link
            to="/login"
            className="rounded-lg border border-[#0F4C81] px-4 py-1.5 font-semibold text-[#0F4C81] hover:bg-[#EFF6FF]"
          >
            Đăng nhập
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1160px] grid-cols-1 gap-6 px-6 py-8 lg:grid-cols-12">
        {/* Left 34% Benefits Card */}
        <div className="space-y-4 lg:col-span-4">
          <div className="rounded-2xl bg-[#0F4C81] p-7 text-white shadow-sm">
            <h1 className="text-xl font-bold leading-snug">
              Tham gia mạng lưới vận tải đường bộ OmniLogiX
            </h1>
            <ul className="mt-5 space-y-3.5 text-xs leading-relaxed">
              {[
                {
                  title: 'Khách lẻ B2C',
                  desc: 'Tạo đơn nhanh, tra cứu bản đồ thời gian thực',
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
              Hồ sơ Tài xế được Quản trị viên thẩm định trong 24 giờ.
            </div>
          </div>

          <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
            <h3 className="text-xs font-bold text-[#0F4C81]">
              Phân hạng khi đăng ký Tab Khách hàng (3 Hạng)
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
                    setRoleTab('CUSTOMER');
                    setCustomerTier(t.tier);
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
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#F1F5F9] p-1">
            <button
              type="button"
              onClick={() => setRoleTab('CUSTOMER')}
              className={`flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition ${
                roleTab === 'CUSTOMER'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              Đăng ký Khách hàng (B2C / Shop / B2B)
            </button>
            <button
              type="button"
              onClick={() => setRoleTab('DRIVER')}
              className={`flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition ${
                roleTab === 'DRIVER'
                  ? 'bg-[#0F4C81] text-white shadow-xs'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              <Truck className="h-4 w-4" />
              Đăng ký Tài xế Đường bộ
            </button>
          </div>

          {roleTab === 'DRIVER' && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
              Tài khoản tài xế sau khi đăng ký sẽ ở trạng thái Chờ Admin duyệt (
              <strong>PENDING_APPROVAL</strong>) trước khi nhận chuyến.
            </div>
          )}

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          {pendingNotice && (
            <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
              <div className="font-bold">{pendingNotice}</div>
              <Link
                to="/login"
                className="mt-2 inline-block font-bold text-[#0F4C81] underline"
              >
                Chuyển đến Đăng nhập Admin để duyệt hồ sơ →
              </Link>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-5">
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
                  </label>
                  <input
                    id="reg-fullname"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-phone"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Số điện thoại
                  </label>
                  <input
                    id="reg-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-email"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="hung.driver@omnilogix.vn"
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                    required
                  />
                </div>
                {roleTab === 'DRIVER' ? (
                  <div>
                    <label
                      htmlFor="reg-province"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Mốc Tỉnh/Thành phố hoạt động chính
                    </label>
                    <select
                      id="reg-province"
                      value={homeProvinceId}
                      onChange={(e) => setHomeProvinceId(e.target.value)}
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm"
                    >
                      {state.provinces.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="reg-tier"
                      className="mb-1 block text-xs font-medium text-[#475569]"
                    >
                      Phân hạng Khách hàng
                    </label>
                    <select
                      id="reg-tier"
                      value={customerTier}
                      onChange={(e) => setCustomerTier(e.target.value as CustomerTier)}
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] bg-white px-3 text-sm"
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
                    Mật khẩu
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                    required
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-confirm"
                    className="mb-1 block text-xs font-medium text-[#475569]"
                  >
                    Xác nhận mật khẩu
                  </label>
                  <input
                    id="reg-confirm"
                    type="password"
                    value={confirmPwd}
                    onChange={(e) => setConfirmPwd(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                    required
                  />
                </div>
              </div>
            </div>

            {roleTab === 'CUSTOMER' && customerTier !== 'INDIVIDUAL' && (
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#475569]">
                    Tên Shop / Doanh nghiệp
                  </label>
                  <input
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="VD: Shop Minh Anh hoặc Công ty Việt Đức"
                    className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                  />
                </div>
                {customerTier === 'ENTERPRISE' && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#475569]">
                      Mã số thuế doanh nghiệp
                    </label>
                    <input
                      value={taxCode}
                      onChange={(e) => setTaxCode(e.target.value)}
                      placeholder="0108844221"
                      className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                    />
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
                          onClick={() => setVehicleType(v.type)}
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
                      </label>
                      <input
                        id="reg-plate"
                        value={plateNumber}
                        onChange={(e) => setPlateNumber(e.target.value)}
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="reg-gplx"
                        className="mb-1 block text-xs font-medium text-[#475569]"
                      >
                        Số Giấy phép lái xe (GPLX)
                      </label>
                      <input
                        id="reg-gplx"
                        value={licenseNumber}
                        onChange={(e) => setLicenseNumber(e.target.value)}
                        className="h-10 w-full rounded-lg border border-[#CBD5E1] px-3 text-sm"
                        required
                      />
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

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E2E8F0] pt-4">
              <label className="inline-flex items-center gap-2 text-xs text-[#475569]">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="rounded border-[#CBD5E1]"
                />
                Tôi đồng ý với Điều khoản vận hành &amp; Chính sách bảo mật OmniLogiX
              </label>
              <button
                type="submit"
                className="h-11 rounded-xl bg-[#F97316] px-6 text-sm font-bold text-white shadow-xs hover:bg-[#EA580C]"
              >
                {roleTab === 'DRIVER'
                  ? 'Gửi hồ sơ đăng ký tài xế'
                  : 'Tạo tài khoản Khách hàng'}
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
