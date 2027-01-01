import { Link } from 'react-router-dom';
import { Cookie, Facebook, Mail, MapPin, Phone, Youtube } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { useCookieConsent } from '../../store/CookieConsentContext';

export function SiteFooter() {
  const { openPreferencesModal } = useCookieConsent();
  return (
    <footer className="border-t border-[#E2E8F0] bg-[#F1F5F9] text-[#334155]">
      <div className="mx-auto max-w-[1320px] px-6 py-12">
        {/* Row 1: 4 Navigation Columns */}
        <div className="grid grid-cols-2 gap-8 border-b border-[#E2E8F0] pb-10 md:grid-cols-4">
          <div>
            <h3 className="text-xs font-extrabold tracking-wider text-[#0F172A] uppercase">
              Về Super Fast Delivery
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link to="/" className="hover:text-[#0F4C81] hover:underline">
                  Giới thiệu hệ thống
                </Link>
              </li>
              <li>
                <Link
                  to="/mang-luoi-buu-cuc"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Hệ thống bưu cục 34 Tỉnh/TP
                </Link>
              </li>
              <li>
                <Link
                  to="/tra-cuu"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Công nghệ theo dõi hành trình
                </Link>
              </li>
              <li>
                <Link
                  to="/register"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Hợp tác Tài xế &amp; Nhân viên Kho
                </Link>
              </li>
              <li>
                <a
                  href="mailto:cskhsfdk6@gmail.com"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Liên hệ hỗ trợ
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold tracking-wider text-[#0F172A] uppercase">
              Dịch vụ Đường bộ
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link
                  to="/uoc-tinh-cuoc"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Bảng giá &amp; Ước tính cước
                </Link>
              </li>
              <li>
                <Link
                  to="/portal/orders/create"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Giao nhận bưu kiện 34 Tỉnh/TP
                </Link>
              </li>
              <li>
                <Link
                  to="/portal/orders/import"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Tạo đơn hàng loạt Excel 500 dòng
                </Link>
              </li>
              <li>
                <Link
                  to="/uoc-tinh-cuoc"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Thuê nguyên xe Tải / Container FTL
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold tracking-wider text-[#0F172A] uppercase">
              Chính sách &amp; Hỗ trợ
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link
                  to="/tra-cuu"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Tra cứu vận đơn trực tuyến
                </Link>
              </li>
              <li>
                <Link
                  to="/tin-tuc/kinh-nghiem-dong-goi-hang-de-vo-an-toan-khi-van-chuyen"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Quy chuẩn đóng gói &amp; Hàng dễ vỡ
                </Link>
              </li>
              <li>
                <Link
                  to="/tin-tuc/uu-dai-cuoc-den-15-phan-tram-cho-shop-tmdt-va-doanh-nghiep"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Chính sách chiết khấu Shop &amp; B2B
                </Link>
              </li>
              <li>
                <Link
                  to="/register"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Đăng ký mở tài khoản ngay
                </Link>
              </li>
              <li>
                <Link
                  to="/chinh-sach-cookie"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Chính sách Cookie &amp; Quyền riêng tư
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openPreferencesModal}
                  className="inline-flex items-center gap-1 font-semibold text-[#0F4C81] hover:underline dark:text-sky-400"
                >
                  <Cookie className="h-3.5 w-3.5" />
                  Cài đặt Cookie
                </button>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold tracking-wider text-[#0F172A] uppercase">
              Tin tức &amp; Ưu đãi
            </h3>
            <ul className="mt-4 space-y-2.5 text-xs">
              <li>
                <Link
                  to="/tin-tuc"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Tất cả tin tức Super Fast Delivery
                </Link>
              </li>
              <li>
                <Link
                  to="/tin-tuc/super-fast-delivery-thong-bao-lich-van-hanh-tet-duong-lich-2027"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Lịch vận hành Lễ / Tết
                </Link>
              </li>
              <li>
                <Link
                  to="/tin-tuc/rut-ngan-thoi-gian-tuyen-duong-bo-bac-nam-xuong-24h"
                  className="hover:text-[#0F4C81] hover:underline"
                >
                  Mạng lưới Cao tốc Bắc – Nam
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Row 2: Contact Info, Quick Links & Super Fast Delivery Mission (no App, no LinkedIn, no BCT, no Headquarters) */}
        <div className="grid grid-cols-1 gap-8 pt-9 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-4">
            <h4 className="text-sm font-extrabold tracking-wide text-[#0F172A] uppercase">
              Công ty Cổ phần Vận tải Đường bộ
              <br />
              Super Fast Delivery
            </h4>
            <div className="space-y-2.5 pt-1 text-xs">
              <a
                href="tel:0368318206"
                className="flex items-center gap-2.5 font-semibold text-[#0F172A] hover:text-[#F97316]"
              >
                <Phone className="h-4 w-4 text-[#0F4C81]" />
                <span>Hotline: 0368318206</span>
              </a>
              <a
                href="mailto:cskhsfdk6@gmail.com"
                className="flex items-center gap-2.5 font-semibold text-[#0F172A] hover:text-[#F97316]"
              >
                <Mail className="h-4 w-4 text-[#0F4C81]" />
                <span>Email: cskhsfdk6@gmail.com</span>
              </a>
            </div>
          </div>

          <div className="space-y-5 lg:col-span-3">
            <div>
              <div className="mb-2 text-xs font-bold text-[#0F172A]">
                Hệ thống bưu cục
              </div>
              <Link
                to="/mang-luoi-buu-cuc"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#0F4C81] px-4 text-xs font-bold text-white shadow-xs transition hover:bg-[#0B3A63]"
              >
                <MapPin className="h-4 w-4 text-[#FDBA74]" />
                Tìm bưu cục gần bạn
              </Link>
            </div>

            <div>
              <div className="mb-2.5 text-xs font-bold text-[#0F172A]">
                Kết nối với chúng tôi
              </div>
              <div className="flex items-center gap-3">
                <a
                  href="https://www.facebook.com/thanhankeo.2906"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="Facebook Super Fast Delivery"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#1877F2] text-white shadow-xs transition hover:opacity-90"
                >
                  <Facebook className="h-4 w-4" />
                </a>
                <a
                  href="https://www.youtube.com/@thanhbithongminh"
                  target="_blank"
                  rel="noreferrer"
                  aria-label="YouTube Super Fast Delivery"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#FF0000] text-white shadow-xs transition hover:opacity-90"
                >
                  <Youtube className="h-4 w-4" />
                </a>
              </div>
            </div>

            <div className="pt-1">
              <div className="mb-1.5 text-[11px] font-semibold text-[#64748B]">
                Nền tảng vận hành chính thức:
              </div>
              <BrandLogo />
            </div>
          </div>

          <div className="space-y-3 text-xs leading-relaxed text-[#475569] lg:col-span-5">
            <p>
              <strong>Super Fast Delivery</strong> là nền tảng giao nhận và vận tải
              đường bộ toàn quốc được phát triển với sứ mệnh phục vụ nhu cầu vận
              chuyển chuyên nghiệp, tốc độ cao và minh bạch từng chặng tuyến cho
              cá nhân, các Shop Thương mại điện tử và đối tác Doanh nghiệp trên 34
              đơn vị Tỉnh/Thành phố (25 Tỉnh, 9 Thành phố trực thuộc Trung ương).
            </p>
            <p>
              Hệ thống tích hợp đồng bộ 3 chiến lược tính cước đường bộ, mạng lưới
              gần 1.000 bưu cục – kho trung chuyển, điều phối đội xe 5 phân khúc từ
              Xe máy đến Container FTL cùng quy trình đối soát COD tự động bảo đảm
              an toàn hàng hóa và dòng tiền.
            </p>
            <p>
              Mọi thông tin hỗ trợ khách hàng, tra cứu vận đơn, hợp tác vận tải
              và tiếp nhận khiếu nại dịch vụ được giải đáp chính thức qua Hotline{' '}
              <a
                href="tel:0368318206"
                className="font-bold text-[#0F4C81] hover:underline"
              >
                0368318206
              </a>{' '}
              và Email{' '}
              <a
                href="mailto:cskhsfdk6@gmail.com"
                className="font-bold text-[#0F4C81] hover:underline"
              >
                cskhsfdk6@gmail.com
              </a>
              .
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
