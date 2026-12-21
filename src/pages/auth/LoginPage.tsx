import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Store,
  Truck,
  Warehouse,
} from 'lucide-react';
import type { UserRole } from '../../types/domain';
import { useOmniLogiXStore } from '../../store/OmniLogiXContext';
import { BrandLogo } from '../../components/ui/BrandLogo';

const ROLE_HOME: Record<UserRole, string> = {
  CUSTOMER: '/portal/dashboard',
  OPERATIONS_STAFF: '/ops/hub-scan',
  DRIVER: '/driver/tasks',
  ADMIN: '/admin/dashboard',
};

export function LoginPage() {
  const { loginWithCredentials, loginDemoRole } = useOmniLogiXStore();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [identifier, setIdentifier] = useState('shop.minhanh@omnilogix.vn');
  const [password, setPassword] = useState('demo123');
  const [showPwd, setShowPwd] = useState(false);
  const [remember, setRemember] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = loginWithCredentials(identifier, password);
    if (!res.ok || !res.data) {
      setErrorMsg(res.error ?? 'Đăng nhập thất bại.');
      return;
    }
    const redirect = searchParams.get('redirect');
    navigate(redirect || ROLE_HOME[res.data.role]);
  };

  const handleDemoSwitch = (role: UserRole) => {
    loginDemoRole(role);
    navigate(ROLE_HOME[role]);
  };

  return (
    <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
      {/* Left 52% Deep Navy Showcase matching Stitch P0-A */}
      <div className="flex flex-col justify-between bg-gradient-to-br from-[#0F4C81] to-[#0B3A63] p-10 text-white lg:col-span-6 lg:p-14">
        <div className="flex items-center justify-between gap-4">
          <BrandLogo variant="dark" />
          <span className="rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs font-semibold text-white">
            ● Nền tảng Vận tải Đường bộ Toàn quốc
          </span>
        </div>

        <div className="my-10 space-y-6">
          <div>
            <h1 className="text-3xl leading-tight font-extrabold tracking-tight lg:text-4xl">
              Kết nối 63 Tỉnh/Thành phố — Tối ưu từng chuyến xe đường bộ
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#CBD5E1]">
              Quản trị vận đơn xuyên suốt từ kho tỉnh, tài xế tự chủ chọn tuyến Google Maps đến đối soát COD tự động.
            </p>
          </div>

          {/* Stylized Vietnam Road Freight Corridor Card */}
          <div className="rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-xs">
            <div className="flex items-center justify-between text-[11px] font-bold tracking-wider text-slate-300 uppercase">
              <span>TRỤC VẬN TẢI BẮC – TRUNG – NAM (QL1A &amp; CAO TỐC)</span>
              <span className="text-[#F97316]">● Hoạt động 24/7</span>
            </div>
            <svg viewBox="0 0 560 110" className="mt-3 h-24 w-full">
              <path
                d="M 48 64 Q 140 24 210 56 T 365 44 T 512 64"
                fill="none"
                stroke="#F97316"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              {[
                { x: 48, y: 64, city: 'Hà Nội', hub: 'HUB-HN-01', dist: '764 km', dx: 128 },
                { x: 210, y: 56, city: 'Đà Nẵng', hub: 'HUB-DN-01', dist: '958 km', dx: 290 },
                { x: 365, y: 44, city: 'TP. Hồ Chí Minh', hub: 'HUB-HCM-01', dist: '169 km', dx: 438 },
                { x: 512, y: 64, city: 'Cần Thơ', hub: 'HUB-CT-01', dist: '', dx: 0 },
              ].map((node) => (
                <g key={node.hub}>
                  {node.dist && (
                    <g>
                      <rect
                        x={node.dx - 24}
                        y={22}
                        width={48}
                        height={18}
                        rx={9}
                        fill="#0B3A63"
                        stroke="#FFFFFF33"
                      />
                      <text
                        x={node.dx}
                        y={34}
                        textAnchor="middle"
                        fill="#CBD5E1"
                        fontSize="9.5"
                        fontWeight="600"
                      >
                        {node.dist}
                      </text>
                    </g>
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={6.5}
                    fill="#F97316"
                    stroke="#FFFFFF"
                    strokeWidth="2.2"
                  />
                  <text
                    x={node.x}
                    y={node.y + 20}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="11"
                    fontWeight="700"
                  >
                    {node.city}
                  </text>
                  <text
                    x={node.x}
                    y={node.y + 32}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize="9"
                  >
                    {node.hub}
                  </text>
                </g>
              ))}
            </svg>
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { big: '63 Tỉnh/TP', sub: 'Mốc định tuyến chuẩn' },
              { big: '5 loại xe', sub: 'Xe máy đến Container' },
              { big: '99,5% SLA', sub: 'Minh bạch e-POD & COD' },
            ].map((item) => (
              <div
                key={item.big}
                className="rounded-xl border border-white/15 bg-white/10 p-3.5"
              >
                <div className="text-base font-extrabold text-white">{item.big}</div>
                <div className="mt-0.5 text-xs text-[#CBD5E1]">{item.sub}</div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-[#94A3B8]">
          © 2026 OmniLogiX Logistics Platform • Chuẩn bảo mật JWT &amp; RBAC
        </p>
      </div>

      {/* Right 48% Pure White Form */}
      <div className="flex flex-col justify-center bg-white p-8 lg:col-span-6 lg:px-20">
        <div className="mx-auto w-full max-w-[440px] space-y-5">
          <div className="flex justify-end">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F4C81]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Quay lại Trang chủ
            </Link>
          </div>

          <div>
            <h2 className="text-2xl font-extrabold text-[#0F172A]">
              Đăng nhập hệ thống
            </h2>
            <p className="mt-1 text-sm text-[#475569]">
              Nhập thông tin tài khoản để truy cập không gian làm việc theo vai trò của bạn.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="login-identifier"
                className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
              >
                Email hoặc Số điện thoại
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="login-identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="VD: shop.minhanh@omnilogix.vn hoặc 0987654321"
                  className="h-11 w-full rounded-lg border border-[#CBD5E1] bg-white pr-3 pl-10 text-sm text-[#0F172A] focus:border-[#0F4C81] focus:outline-hidden"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-semibold text-[#0F172A]"
              >
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-[#64748B]" />
                <input
                  id="login-password"
                  type={showPwd ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-lg border border-[#CBD5E1] bg-white pr-10 pl-10 text-sm text-[#0F172A] focus:border-[#0F4C81] focus:outline-hidden"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label="Hiện/ẩn mật khẩu"
                  className="absolute top-3 right-3 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showPwd ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex items-center gap-2 text-[#475569]">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="rounded border-[#CBD5E1] text-[#0F4C81]"
                />
                Ghi nhớ đăng nhập
              </label>
              <span className="font-semibold text-[#0F4C81]">Quên mật khẩu?</span>
            </div>

            <button
              type="submit"
              className="h-12 w-full rounded-xl bg-[#F97316] text-sm font-bold text-white shadow-xs transition hover:bg-[#EA580C]"
            >
              Đăng nhập
            </button>
          </form>

          {/* 4-Role Quick Demo Switcher */}
          <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4">
            <div className="text-[11px] font-bold tracking-wide text-[#475569] uppercase">
              CHUYỂN NHANH TÀI KHOẢN THỬ NGHIỆM (4 VAI TRÒ)
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => handleDemoSwitch('CUSTOMER')}
                className="flex h-10 items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F4C81] hover:border-[#0F4C81] hover:bg-[#EFF6FF]"
              >
                <Store className="h-3.5 w-3.5" />
                Khách hàng (Shop)
              </button>
              <button
                type="button"
                onClick={() => handleDemoSwitch('OPERATIONS_STAFF')}
                className="flex h-10 items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F4C81] hover:border-[#0F4C81] hover:bg-[#EFF6FF]"
              >
                <Warehouse className="h-3.5 w-3.5" />
                Điều phối / NV Kho
              </button>
              <button
                type="button"
                onClick={() => handleDemoSwitch('DRIVER')}
                className="flex h-10 items-center justify-center gap-2 rounded-lg border border-[#FDBA74] bg-[#FFF7ED] px-3 text-xs font-semibold text-[#C2410C] hover:border-[#F97316]"
              >
                <Truck className="h-3.5 w-3.5" />
                Tài xế Đường bộ
              </button>
              <button
                type="button"
                onClick={() => handleDemoSwitch('ADMIN')}
                className="flex h-10 items-center justify-center gap-2 rounded-lg border border-[#CBD5E1] bg-white px-3 text-xs font-semibold text-[#0F4C81] hover:border-[#0F4C81] hover:bg-[#EFF6FF]"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Quản trị viên (Admin)
              </button>
            </div>
          </div>

          <p className="text-center text-xs text-[#475569]">
            Chưa có tài khoản OmniLogiX?{' '}
            <Link to="/register" className="font-bold text-[#C2410C] hover:underline">
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
