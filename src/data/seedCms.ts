import type { HeroBanner, NewsArticle } from '../types/domain';
import curatedNewsRaw from './curatedNews.json';

const CURATED_NEWS = curatedNewsRaw as NewsArticle[];

export const INITIAL_HERO_BANNERS: HeroBanner[] = [
  {
    id: 'bnr-seed-01',
    title: 'Vận tải Đường bộ Toàn quốc — Siêu Tốc & Minh Bạch',
    subtitle:
      'Kết nối 34 Tỉnh/Thành phố (25 Tỉnh, 9 TP trực thuộc TW) bằng mạng lưới cao tốc Bắc – Nam, cước phí tự động theo mốc Tỉnh và theo dõi thời gian thực từng chặng.',
    imageUrl: '/banners/banner-highway-express.jpg',
    occasionTag: 'Mặc định',
    ctaLabel: 'Tạo đơn ngay',
    ctaLink: '/portal/orders/create',
    secondaryCtaLabel: 'Ước tính cước',
    secondaryCtaLink: '/uoc-tinh-cuoc',
    displayOrder: 1,
    active: true,
    updatedBy: 'Hệ thống Super Fast Delivery',
  },
  {
    id: 'bnr-seed-02',
    title: 'Hệ Thống Trung Chuyển & Hơn 1.000 Bưu Cục Phủ Sóng Toàn Quốc',
    subtitle:
      'Quét mã phân luồng tự động trong vài giây, tối ưu tải trọng 5 dòng xe đường bộ từ Xe máy đến Container FTL.',
    imageUrl: '/banners/banner-smart-warehouse.jpg',
    occasionTag: 'Vận hành 24/7',
    ctaLabel: 'Tìm bưu cục gần bạn',
    ctaLink: '/mang-luoi-buu-cuc',
    secondaryCtaLabel: 'Tra cứu vận đơn',
    secondaryCtaLink: '/tra-cuu',
    displayOrder: 2,
    active: true,
    updatedBy: 'Hệ thống Super Fast Delivery',
  },
  {
    id: 'bnr-seed-03',
    title: 'Đối Soát COD Minh Bạch — Chiết Khấu Tới 15% Cho Shop & B2B',
    subtitle:
      'Chốt phiên chuyển khoản nhanh hàng ngày, hỗ trợ nhập file Excel 500 đơn chỉ 1 chạm và AI bóc tách tin nhắn khách.',
    imageUrl: '/banners/banner-cod-network.jpg',
    occasionTag: 'Ưu đãi Shop TMĐT',
    ctaLabel: 'Đăng ký Shop ngay',
    ctaLink: '/register',
    secondaryCtaLabel: 'Xem tin ưu đãi',
    secondaryCtaLink: '/tin-tuc',
    displayOrder: 3,
    active: true,
    updatedBy: 'Hệ thống Super Fast Delivery',
  },
  {
    id: 'bnr-seed-tet-01',
    title: 'Chiến Dịch Giao Hàng Xuyên Tết 2027 — Không Nghỉ Lễ',
    subtitle:
      'Banner mẫu lưu kho theo dịp Lễ/Tết để Admin kích hoạt lại chỉ với 1 bấm khi vào mùa cao điểm cuối năm.',
    imageUrl: '/banners/banner-tet-campaign.jpg',
    occasionTag: 'Tết Nguyên Đán',
    ctaLabel: 'Xem lịch vận hành Tết',
    ctaLink: '/tin-tuc/super-fast-delivery-thong-bao-lich-van-hanh-tet-duong-lich-2027',
    secondaryCtaLabel: 'Tạo đơn ngay',
    secondaryCtaLink: '/portal/orders/create',
    displayOrder: 4,
    active: false,
    updatedBy: 'Hệ thống Super Fast Delivery',
  },
];

export const INTERNAL_SEED_NEWS: NewsArticle[] = [
  {
    id: 'news-seed-01',
    slug: 'super-fast-delivery-thong-bao-lich-van-hanh-tet-duong-lich-2027',
    title:
      'SUPER FAST DELIVERY THÔNG BÁO LỊCH HOẠT ĐỘNG TẾT DƯƠNG LỊCH 2027',
    summary:
      'Nhằm giúp Quý Khách an tâm gửi hàng, duy trì hoạt động kinh doanh thuận lợi dịp Tết Dương lịch 2027, Super Fast Delivery duy trì tiếp nhận & luân chuyển xuyên lễ.',
    content: `Kính gửi Quý Khách hàng, Chủ Shop TMĐT và Đối tác B2B,

Nhằm bảo đảm chuỗi cung ứng và lưu thông hàng hóa xuyên suốt dịp Tết Dương lịch 2027, Super Fast Delivery trân trọng thông báo kế hoạch vận hành đường bộ toàn quốc 34 Tỉnh/Thành phố (25 Tỉnh, 9 TP trực thuộc TW):

1. Thời gian lấy hàng và nhận gửi tại Bưu cục:
Các bưu cục trung tâm tại Hà Nội, Đà Nẵng, TP. Hồ Chí Minh và Cần Thơ vẫn mở cửa tiếp nhận đơn hàng từ 08:00 đến 18:00 hằng ngày trong kỳ nghỉ lễ.

2. Tuyến trung chuyển cao tốc Bắc – Nam (CT01):
Các chuyến xe tải 2T, 5T và Container liên miền chạy tăng cường 2 ca/ngày để hạn chế tồn kho đầu năm mới.

3. Lịch đối soát & chuyển khoản COD:
Các phiên COD phát thành công ngày 31/12/2026 và 01/01/2027 sẽ được tự động tổng hợp và giải ngân ngay trong ngày làm việc kế tiếp qua chuyển khoản ngân hàng.

Mọi yêu cầu hỗ trợ khẩn cấp vui lòng liên hệ Hotline 0368318206 hoặc Email cskhsfdk6@gmail.com.`,
    thumbnailUrl: '/banners/banner-tet-campaign.jpg',
    category: 'Lịch vận hành',
    publishedDate: '18/12/2026',
    featured: true,
    active: true,
  },
  {
    id: 'news-seed-02',
    slug: 'uu-dai-cuoc-den-15-phan-tram-cho-shop-tmdt-va-doanh-nghiep',
    title:
      'Ưu đãi chiết khấu đến 15% & đối soát COD hằng ngày cho Shop TMĐT',
    summary:
      'Đăng ký tài khoản Hạng SHOP hoặc ENTERPRISE ngay hôm nay để nhận chiết khấu cước đường bộ tự động và công cụ AI điền đơn nhanh từ tin nhắn.',
    content: `Super Fast Delivery triển khai gói ưu đãi đồng hành cùng Shop online và Doanh nghiệp phân phối:

- Hạng Shop TMĐT: Chiết khấu trực tiếp 8% trên bảng giá chuẩn, hỗ trợ import file Excel tới 500 đơn/lượt.
- Hạng Doanh nghiệp B2B: Chiết khấu 15%, cấp hạn mức công nợ cuối tháng minh bạch và ưu tiên điều xe tải 5T–Container.
- Tích hợp Trợ lý AI điền đơn nhanh từ đoạn chat Zalo/Facebook chỉ trong 1 giây.`,
    thumbnailUrl: '/banners/banner-cod-network.jpg',
    category: 'Ưu đãi',
    publishedDate: '12/12/2026',
    featured: false,
    active: true,
  },
  {
    id: 'news-seed-03',
    slug: 'rut-ngan-thoi-gian-tuyen-duong-bo-bac-nam-xuong-24h',
    title:
      'SUPER FAST DELIVERY MỞ RỘNG TUYẾN CAO TỐC BẮC – NAM RÚT NGẮN CÒN 24–36H',
    summary:
      'Kết nối trục Diễn Châu – Bãi Vọt – Cam Lộ – Quy Nhơn cùng luồng điều phối 3 chặng minh bạch giúp đơn liên miền giao nhanh vượt trội.',
    content: `Đội xe đường dài Super Fast Delivery chính thức đưa vào vận hành luồng chạy thẳng trên tuyến Cao tốc Bắc – Nam (CT01), tối ưu điểm trung chuyển Nghệ An và Đà Nẵng.

Khách hàng theo dõi trực tiếp vị trí xe tải, lộ trình tài xế chọn và chứng từ e-POD ngay trên trang Tra cứu vận đơn toàn quốc.`,
    thumbnailUrl: '/banners/banner-highway-express.jpg',
    category: 'Vận tải đường bộ',
    publishedDate: '05/12/2026',
    featured: false,
    active: true,
  },
  {
    id: 'news-seed-04',
    slug: 'kinh-nghiem-dong-goi-hang-de-vo-an-toan-khi-van-chuyen',
    title:
      'QUY CHUẨN ĐÓNG GÓI HÀNG DỄ VỠ & HÀNG CỒNG KỀNH ĐƯỜNG BỘ 2026',
    summary:
      'Hướng dẫn chèn xốp nổ 3 lớp, dán tem cảnh báo và chọn đúng xe Van/Tải 2T giúp giảm tối đa tỷ lệ hư hại khi vận chuyển liên tỉnh.',
    content: `Với các mặt hàng thủy tinh, gốm sứ, thiết bị điện tử (FRAGILE) hoặc hàng cồng kềnh (BULKY), Super Fast Delivery khuyến nghị:

1. Bọc chống sốc ít nhất 2 lớp quanh sản phẩm và chèn kín khoảng trống thùng carton 5 lớp.
2. Khai báo đúng phân loại FRAGILE / BULKY để hệ thống tự động chặn ghép xe máy nhỏ không phù hợp, đảm bảo phân bổ cho xe Van hoặc Xe tải 2T–5T an toàn.
3. Với kiện hàng có giá trị khai báo trên 3 triệu đồng, hệ thống kích hoạt bảo hiểm vận tải đường bộ tự động.`,
    thumbnailUrl: '/banners/banner-smart-warehouse.jpg',
    category: 'Kiến thức logistics',
    publishedDate: '28/11/2026',
    featured: false,
    active: true,
  },
];

export const INITIAL_NEWS_ARTICLES: NewsArticle[] = [
  INTERNAL_SEED_NEWS[0],
  ...CURATED_NEWS.slice(0, 2),
  INTERNAL_SEED_NEWS[1],
  ...CURATED_NEWS.slice(2),
  INTERNAL_SEED_NEWS[2],
  INTERNAL_SEED_NEWS[3],
];
