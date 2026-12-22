import type { Hub, Province } from '../types/domain';
import { PROVINCES_63 } from './provinces63';

const STANDARD_HOURS = '08:00 – 18:00 (Thứ Hai – Chủ Nhật)';

const DETAILED_BRANCHES: Hub[] = [
  // HÀ NỘI
  {
    id: 'hub-hn-01',
    hubCode: 'HUB-HN-01',
    name: 'Kho tổng Long Biên — Hà Nội',
    provinceId: 'prov-hn',
    provinceName: 'Hà Nội',
    district: 'Quận Long Biên',
    address: '548 Nguyễn Văn Cừ, Gia Thụy, Long Biên, Hà Nội',
    hubType: 'PROVINCIAL_HUB',
    lat: 21.0504,
    lng: 105.8872,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hn-cg',
    hubCode: 'BC-HN-CG01',
    name: 'Bưu cục Cầu Giấy — Hà Nội',
    provinceId: 'prov-hn',
    provinceName: 'Hà Nội',
    district: 'Quận Cầu Giấy',
    address: '144 Xuân Thủy, Dịch Vọng Hậu, Cầu Giấy, Hà Nội',
    hubType: 'POST_OFFICE',
    lat: 21.0368,
    lng: 105.7824,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hn-dd',
    hubCode: 'BC-HN-DD01',
    name: 'Bưu cục Đống Đa — Hà Nội',
    provinceId: 'prov-hn',
    provinceName: 'Hà Nội',
    district: 'Quận Đống Đa',
    address: '215 Tây Sơn, Ngã Tư Sở, Đống Đa, Hà Nội',
    hubType: 'POST_OFFICE',
    lat: 21.0056,
    lng: 105.8224,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hn-tx',
    hubCode: 'BC-HN-TX01',
    name: 'Bưu cục Thanh Xuân — Hà Nội',
    provinceId: 'prov-hn',
    provinceName: 'Hà Nội',
    district: 'Quận Thanh Xuân',
    address: '310 Nguyễn Trãi, Thanh Xuân Trung, Thanh Xuân, Hà Nội',
    hubType: 'POST_OFFICE',
    lat: 20.9942,
    lng: 105.8058,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hn-hk',
    hubCode: 'BC-HN-HK01',
    name: 'Bưu cục Hoàn Kiếm — Hà Nội',
    provinceId: 'prov-hn',
    provinceName: 'Hà Nội',
    district: 'Quận Hoàn Kiếm',
    address: '45 Hàng Bông, Hàng Bông, Hoàn Kiếm, Hà Nội',
    hubType: 'POST_OFFICE',
    lat: 21.0306,
    lng: 105.8479,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hn-hm',
    hubCode: 'BC-HN-HM01',
    name: 'Bưu cục Hoàng Mai — Hà Nội',
    provinceId: 'prov-hn',
    provinceName: 'Hà Nội',
    district: 'Quận Hoàng Mai',
    address: '785 Giải Phóng, Giáp Bát, Hoàng Mai, Hà Nội',
    hubType: 'POST_OFFICE',
    lat: 20.9808,
    lng: 105.8414,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hn-ntl',
    hubCode: 'BC-HN-NTL01',
    name: 'Bưu cục Mỹ Đình — Hà Nội',
    provinceId: 'prov-hn',
    provinceName: 'Hà Nội',
    district: 'Quận Nam Từ Liêm',
    address: '36 Lê Đức Thọ, Mỹ Đình 2, Nam Từ Liêm, Hà Nội',
    hubType: 'POST_OFFICE',
    lat: 21.0285,
    lng: 105.7689,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hn-hd',
    hubCode: 'BC-HN-HD01',
    name: 'Bưu cục Hà Đông — Hà Nội',
    provinceId: 'prov-hn',
    provinceName: 'Hà Nội',
    district: 'Quận Hà Đông',
    address: '112 Quang Trung, Yết Kiêu, Hà Đông, Hà Nội',
    hubType: 'POST_OFFICE',
    lat: 20.9718,
    lng: 105.7747,
    workingHours: STANDARD_HOURS,
    active: true,
  },

  // HẢI PHÒNG
  {
    id: 'hub-hp-01',
    hubCode: 'HUB-HP-01',
    name: 'Kho tổng Hải Phòng — Hồng Bàng',
    provinceId: 'prov-hp',
    provinceName: 'Hải Phòng',
    district: 'Quận Hồng Bàng',
    address: '18 Hùng Vương, Sở Dầu, Hồng Bàng, Hải Phòng',
    hubType: 'PROVINCIAL_HUB',
    lat: 20.8698,
    lng: 106.6625,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hp-lc',
    hubCode: 'BC-HP-LC01',
    name: 'Bưu cục Lê Chân — Hải Phòng',
    provinceId: 'prov-hp',
    provinceName: 'Hải Phòng',
    district: 'Quận Lê Chân',
    address: '204 Tô Hiệu, Trại Cau, Lê Chân, Hải Phòng',
    hubType: 'POST_OFFICE',
    lat: 20.8511,
    lng: 106.6789,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hp-nq',
    hubCode: 'BC-HP-NQ01',
    name: 'Bưu cục Ngô Quyền — Hải Phòng',
    provinceId: 'prov-hp',
    provinceName: 'Hải Phòng',
    district: 'Quận Ngô Quyền',
    address: '88 Lạch Tray, Lạch Tray, Ngô Quyền, Hải Phòng',
    hubType: 'POST_OFFICE',
    lat: 20.8484,
    lng: 106.6929,
    workingHours: STANDARD_HOURS,
    active: true,
  },

  // ĐÀ NẴNG
  {
    id: 'hub-dn-01',
    hubCode: 'HUB-DN-01',
    name: 'Kho tổng Đà Nẵng — Hải Châu',
    provinceId: 'prov-dn',
    provinceName: 'Đà Nẵng',
    district: 'Quận Hải Châu',
    address: '286 Đường 2 Tháng 9, Hòa Cường Bắc, Hải Châu, Đà Nẵng',
    hubType: 'PROVINCIAL_HUB',
    lat: 16.0402,
    lng: 108.2226,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-dn-hc',
    hubCode: 'BC-DN-HC01',
    name: 'Bưu cục Hải Châu — Đà Nẵng',
    provinceId: 'prov-dn',
    provinceName: 'Đà Nẵng',
    district: 'Quận Hải Châu',
    address: '123 Lê Duẩn, Hải Châu 1, Hải Châu, Đà Nẵng',
    hubType: 'POST_OFFICE',
    lat: 16.0714,
    lng: 108.2194,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-dn-st',
    hubCode: 'BC-DN-ST01',
    name: 'Bưu cục Sơn Trà — Đà Nẵng',
    provinceId: 'prov-dn',
    provinceName: 'Đà Nẵng',
    district: 'Quận Sơn Trà',
    address: '412 Ngô Quyền, An Hải Bắc, Sơn Trà, Đà Nẵng',
    hubType: 'POST_OFFICE',
    lat: 16.0821,
    lng: 108.2345,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-dn-tk',
    hubCode: 'BC-DN-TK01',
    name: 'Bưu cục Thanh Khê — Đà Nẵng',
    provinceId: 'prov-dn',
    provinceName: 'Đà Nẵng',
    district: 'Quận Thanh Khê',
    address: '198 Điện Biên Phủ, Chính Gián, Thanh Khê, Đà Nẵng',
    hubType: 'POST_OFFICE',
    lat: 16.0659,
    lng: 108.1924,
    workingHours: STANDARD_HOURS,
    active: true,
  },

  // TP. HỒ CHÍ MINH
  {
    id: 'hub-hcm-01',
    hubCode: 'HUB-HCM-01',
    name: 'Kho tổng Tân Bình — TP. Hồ Chí Minh',
    provinceId: 'prov-hcm',
    provinceName: 'TP. Hồ Chí Minh',
    district: 'Quận Tân Bình',
    address: '19 Cộng Hòa, Phường 12, Tân Bình, TP. Hồ Chí Minh',
    hubType: 'PROVINCIAL_HUB',
    lat: 10.8016,
    lng: 106.6476,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'hub-hcm-02',
    hubCode: 'HUB-HCM-02',
    name: 'Kho tổng Thủ Đức — TP. Hồ Chí Minh',
    provinceId: 'prov-hcm',
    provinceName: 'TP. Hồ Chí Minh',
    district: 'TP. Thủ Đức',
    address: '68 Xa lộ Hà Nội, Phước Long A, Thủ Đức, TP. Hồ Chí Minh',
    hubType: 'PROVINCIAL_HUB',
    lat: 10.8295,
    lng: 106.7621,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hcm-q1',
    hubCode: 'BC-HCM-Q101',
    name: 'Bưu cục Quận 1 — TP. Hồ Chí Minh',
    provinceId: 'prov-hcm',
    provinceName: 'TP. Hồ Chí Minh',
    district: 'Quận 1',
    address: '120 Lê Lợi, Bến Thành, Quận 1, TP. Hồ Chí Minh',
    hubType: 'POST_OFFICE',
    lat: 10.7729,
    lng: 106.6989,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hcm-bt',
    hubCode: 'BC-HCM-BT01',
    name: 'Bưu cục Bình Thạnh — TP. Hồ Chí Minh',
    provinceId: 'prov-hcm',
    provinceName: 'TP. Hồ Chí Minh',
    district: 'Quận Bình Thạnh',
    address: '245 Xô Viết Nghệ Tĩnh, Phường 17, Bình Thạnh, TP. Hồ Chí Minh',
    hubType: 'POST_OFFICE',
    lat: 10.7991,
    lng: 106.7114,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hcm-gv',
    hubCode: 'BC-HCM-GV01',
    name: 'Bưu cục Gò Vấp — TP. Hồ Chí Minh',
    provinceId: 'prov-hcm',
    provinceName: 'TP. Hồ Chí Minh',
    district: 'Quận Gò Vấp',
    address: '512 Quang Trung, Phường 10, Gò Vấp, TP. Hồ Chí Minh',
    hubType: 'POST_OFFICE',
    lat: 10.8315,
    lng: 106.6664,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-hcm-q7',
    hubCode: 'BC-HCM-Q701',
    name: 'Bưu cục Quận 7 — TP. Hồ Chí Minh',
    provinceId: 'prov-hcm',
    provinceName: 'TP. Hồ Chí Minh',
    district: 'Quận 7',
    address: '420 Nguyễn Thị Thập, Tân Quy, Quận 7, TP. Hồ Chí Minh',
    hubType: 'POST_OFFICE',
    lat: 10.7397,
    lng: 106.7131,
    workingHours: STANDARD_HOURS,
    active: true,
  },

  // CẦN THƠ
  {
    id: 'hub-ct-01',
    hubCode: 'HUB-CT-01',
    name: 'Kho tổng Cần Thơ — Ninh Kiều',
    provinceId: 'prov-ct',
    provinceName: 'Cần Thơ',
    district: 'Quận Ninh Kiều',
    address: '152 Nguyễn Văn Cừ nối dài, An Khánh, Ninh Kiều, Cần Thơ',
    hubType: 'PROVINCIAL_HUB',
    lat: 10.0338,
    lng: 105.7554,
    workingHours: STANDARD_HOURS,
    active: true,
  },
  {
    id: 'bc-ct-nk',
    hubCode: 'BC-CT-NK01',
    name: 'Bưu cục Trung tâm Ninh Kiều — Cần Thơ',
    provinceId: 'prov-ct',
    provinceName: 'Cần Thơ',
    district: 'Quận Ninh Kiều',
    address: '15 Hòa Bình, Tân An, Ninh Kiều, Cần Thơ',
    hubType: 'POST_OFFICE',
    lat: 10.0342,
    lng: 105.7864,
    workingHours: STANDARD_HOURS,
    active: true,
  },
];

interface DistrictPinSpec {
  district: string;
  street: string;
  lat: number;
  lng: number;
}

// Verified real coordinates across major metro districts & key towns
const REAL_DISTRICT_CATALOG: Record<string, DistrictPinSpec[]> = {
  HN: [
    { district: 'Quận Ba Đình', street: '118 Đội Cấn', lat: 21.0352, lng: 105.8231 },
    { district: 'Quận Hai Bà Trưng', street: '320 Bạch Mai', lat: 21.0012, lng: 105.8511 },
    { district: 'Quận Tây Hồ', street: '268 Lạc Long Quân', lat: 21.0694, lng: 105.8124 },
    { district: 'Quận Bắc Từ Liêm', street: '192 Phạm Văn Đồng', lat: 21.0658, lng: 105.7782 },
    { district: 'Huyện Đông Anh', street: '86 Cao Lỗ', lat: 21.1376, lng: 105.8471 },
    { district: 'Huyện Gia Lâm', street: '104 Ngô Xuân Quảng', lat: 21.0189, lng: 105.9362 },
    { district: 'Huyện Sóc Sơn', street: '45 Quốc lộ 3, Thị trấn Sóc Sơn', lat: 21.2586, lng: 105.8482 },
    { district: 'Huyện Hoài Đức', street: 'Km15 Quốc lộ 32, Trạm Trôi', lat: 21.0649, lng: 105.7082 },
    { district: 'Huyện Thanh Trì', street: '142 Ngọc Hồi, Văn Điển', lat: 20.9461, lng: 105.8465 },
    { district: 'Huyện Thường Tín', street: '88 Trần Lư, Thị trấn Thường Tín', lat: 20.8719, lng: 105.8576 },
    { district: 'Huyện Đan Phượng', street: '64 Tây Sơn, Phùng', lat: 21.0878, lng: 105.6675 },
    { district: 'Huyện Quốc Oai', street: '28 Hoàng Xá, Thị trấn Quốc Oai', lat: 20.9896, lng: 105.6431 },
    { district: 'Huyện Thạch Thất', street: '76 Liên Quan, Thạch Thất', lat: 21.0451, lng: 105.5731 },
    { district: 'Huyện Chương Mỹ', street: '122 Chúc Sơn', lat: 20.9221, lng: 105.7061 },
    { district: 'Thị xã Sơn Tây', street: '58 Quang Trung, Sơn Tây', lat: 21.1388, lng: 105.5055 },
    { district: 'Huyện Mê Linh', street: '109 Quang Minh, Mê Linh', lat: 21.1865, lng: 105.7248 },
    { district: 'Huyện Phú Xuyên', street: '36 Quốc lộ 1A, Phú Xuyên', lat: 20.7429, lng: 105.9102 },
    { district: 'Huyện Ứng Hòa', street: '72 Lê Lợi, Vân Đình', lat: 20.7311, lng: 105.7745 },
    { district: 'Huyện Thanh Oai', street: '54 Kim Bài, Thanh Oai', lat: 20.8588, lng: 105.7704 },
    { district: 'Huyện Ba Vì', street: '18 Quảng Oai, Tây Đằng', lat: 21.1982, lng: 105.4192 },
  ],
  HCM: [
    { district: 'Quận 3', street: '214 Võ Văn Tần', lat: 10.7769, lng: 106.6879 },
    { district: 'Quận 4', street: '158 Hoàng Diệu', lat: 10.7611, lng: 106.7016 },
    { district: 'Quận 5', street: '312 Trần Hưng Đạo', lat: 10.7544, lng: 106.6665 },
    { district: 'Quận 6', street: '188 Hậu Giang', lat: 10.7484, lng: 106.6358 },
    { district: 'Quận 8', street: '405 Tạ Quang Bửu', lat: 10.7376, lng: 106.6649 },
    { district: 'Quận 10', street: '266 Đường 3 Tháng 2', lat: 10.7708, lng: 106.6691 },
    { district: 'Quận 11', street: '142 Lạc Long Quân', lat: 10.7646, lng: 106.6476 },
    { district: 'Quận 12', street: '812 Nguyễn Ảnh Thủ, Hiệp Thành', lat: 10.8674, lng: 106.6416 },
    { district: 'Quận Tân Phú', street: '275 Lũy Bán Bích', lat: 10.7859, lng: 106.6311 },
    { district: 'Quận Phú Nhuận', street: '126 Phan Xích Long', lat: 10.7995, lng: 106.6897 },
    { district: 'Quận Bình Tân', street: '480 Kinh Dương Vương', lat: 10.7495, lng: 106.6095 },
    { district: 'Huyện Hóc Môn', street: '134 Lý Thường Kiệt, Hóc Môn', lat: 10.8851, lng: 106.5948 },
    { district: 'Huyện Củ Chi', street: '220 Tỉnh lộ 8, Thị trấn Củ Chi', lat: 10.9736, lng: 106.4932 },
    { district: 'Huyện Bình Chánh', street: '518 Nguyễn Văn Linh, Tân Túc', lat: 10.7068, lng: 106.5924 },
    { district: 'Huyện Nhà Bè', street: '86 Huỳnh Tấn Phát, Phú Xuân', lat: 10.6869, lng: 106.7421 },
    { district: 'TP. Thủ Đức', street: '185 Võ Văn Ngân, Linh Chiểu', lat: 10.8501, lng: 106.7629 },
  ],
  HP: [
    { district: 'Quận Hải An', street: '210 Lê Hồng Phong', lat: 20.8384, lng: 106.7165 },
    { district: 'Quận Kiến An', street: '148 Trần Thành Ngọ', lat: 20.8065, lng: 106.6279 },
    { district: 'Quận Dương Kinh', street: '88 Phạm Văn Đồng', lat: 20.7858, lng: 106.7095 },
    { district: 'Quận Đồ Sơn', street: '42 Lý Thánh Tông', lat: 20.7289, lng: 106.7745 },
    { district: 'Huyện Thủy Nguyên', street: '105 Đà Nẵng, Núi Đèo', lat: 20.9231, lng: 106.6665 },
    { district: 'Huyện An Dương', street: '76 Tôn Đức Thắng, An Dương', lat: 20.8615, lng: 106.6052 },
    { district: 'Huyện An Lão', street: '32 Nguyễn Văn Trỗi, An Lão', lat: 20.8169, lng: 106.5579 },
    { district: 'Huyện Vĩnh Bảo', street: '64 Quốc lộ 10, Vĩnh Bảo', lat: 20.6974, lng: 106.4735 },
    { district: 'Huyện Tiên Lãng', street: '58 Phạm Ngọc Đa, Tiên Lãng', lat: 20.7285, lng: 106.5498 },
  ],
  DN: [
    { district: 'Quận Cẩm Lệ', street: '248 Cách Mạng Tháng Tám', lat: 16.0175, lng: 108.2041 },
    { district: 'Quận Liên Chiểu', street: '310 Tôn Đức Thắng', lat: 16.0681, lng: 108.1528 },
    { district: 'Quận Ngũ Hành Sơn', street: '175 Lê Văn Hiến', lat: 16.0085, lng: 108.2412 },
    { district: 'Huyện Hòa Vang', street: '88 Quảng Xương, Túy Loan', lat: 15.9942, lng: 108.1246 },
  ],
  CT: [
    { district: 'Quận Bình Thủy', street: '220 Cách Mạng Tháng 8', lat: 10.0689, lng: 105.7478 },
    { district: 'Quận Cái Răng', street: '145 Phạm Hùng, Lê Bình', lat: 9.9985, lng: 105.7524 },
    { district: 'Quận Ô Môn', street: '86 Trần Hưng Đạo, Châu Văn Liêm', lat: 10.1129, lng: 105.6228 },
    { district: 'Quận Thốt Nốt', street: '112 Quốc lộ 91, Thốt Nốt', lat: 10.2708, lng: 105.5342 },
    { district: 'Huyện Phong Điền', street: '45 Phan Văn Trị, Phong Điền', lat: 9.9978, lng: 105.6625 },
    { district: 'Huyện Cờ Đỏ', street: '62 Hà Huy Giáp, Cờ Đỏ', lat: 10.0921, lng: 105.4312 },
    { district: 'Huyện Vĩnh Thạnh', street: '38 Quốc lộ 80, Vĩnh Thạnh', lat: 10.2196, lng: 105.3886 },
  ],
};

// Coastal & border safe vectors so no district hub ever falls outside mainland Vietnam
const COASTAL_INLAND_CODES = new Set([
  'QN', 'TB', 'ND', 'NB', 'TH', 'NA', 'HT', 'QB', 'QTR', 'TTH', 'QNM',
  'QNG', 'BDI', 'PY', 'KH', 'NT', 'BTH', 'BRVT', 'BTR', 'TV', 'ST', 'BL', 'CM',
]);

const WEST_BORDER_CODES = new Set([
  'DB', 'LCH', 'SL', 'LC', 'HG', 'CB', 'KT', 'GL', 'DL', 'DNO', 'BP', 'TNIN', 'LA', 'AG', 'KG',
]);

// Realistic administrative district/town names per remaining 58 provinces
const PROVINCE_DISTRICTS: Record<string, string[]> = {
  QN: ['TP. Hạ Long', 'TP. Cẩm Phả', 'TP. Uông Bí', 'TP. Móng Cái', 'TX. Đông Triều', 'TX. Quảng Yên', 'Huyện Tiên Yên', 'Huyện Hải Hà'],
  BN: ['TP. Bắc Ninh', 'TP. Từ Sơn', 'TX. Thuận Thành', 'TX. Quế Võ', 'Huyện Yên Phong', 'Huyện Tiên Du', 'Huyện Gia Bình', 'Huyện Lương Tài'],
  HD: ['TP. Hải Dương', 'TP. Chí Linh', 'TX. Kinh Môn', 'Huyện Cẩm Giàng', 'Huyện Bình Giang', 'Huyện Gia Lộc', 'Huyện Tứ Kỳ', 'Huyện Nam Sách'],
  HY: ['TP. Hưng Yên', 'TX. Mỹ Hào', 'Huyện Văn Lâm', 'Huyện Văn Giang', 'Huyện Yên Mỹ', 'Huyện Khoái Châu', 'Huyện Kim Động', 'Huyện Ân Thi'],
  TB: ['TP. Thái Bình', 'Huyện Đông Hưng', 'Huyện Hưng Hà', 'Huyện Quỳnh Phụ', 'Huyện Vũ Thư', 'Huyện Kiến Xương', 'Huyện Tiền Hải', 'Huyện Thái Thụy'],
  ND: ['TP. Nam Định', 'Huyện Ý Yên', 'Huyện Vụ Bản', 'Huyện Nam Trực', 'Huyện Trực Ninh', 'Huyện Xuân Trường', 'Huyện Hải Hậu', 'Huyện Nghĩa Hưng'],
  NB: ['TP. Ninh Bình', 'TP. Tam Điệp', 'Huyện Hoa Lư', 'Huyện Gia Viễn', 'Huyện Nho Quan', 'Huyện Yên Khánh', 'Huyện Yên Mô', 'Huyện Kim Sơn'],
  HNAM: ['TP. Phủ Lý', 'TX. Duy Tiên', 'TX. Kim Bảng', 'Huyện Thanh Liêm', 'Huyện Bình Lục', 'Huyện Lý Nhân'],
  VP: ['TP. Vĩnh Yên', 'TP. Phúc Yên', 'Huyện Bình Xuyên', 'Huyện Yên Lạc', 'Huyện Vĩnh Tường', 'Huyện Tam Dương', 'Huyện Lập Thạch', 'Huyện Tam Đảo'],
  PT: ['TP. Việt Trì', 'TX. Phú Thọ', 'Huyện Lâm Thao', 'Huyện Phù Ninh', 'Huyện Thanh Thủy', 'Huyện Tam Nông', 'Huyện Cẩm Khê', 'Huyện Thanh Sơn'],
  BG: ['TP. Bắc Giang', 'TX. Việt Yên', 'Huyện Hiệp Hòa', 'Huyện Tân Yên', 'Huyện Lạng Giang', 'Huyện Lục Nam', 'Huyện Yên Dũng', 'Huyện Lục Ngạn'],
  TN: ['TP. Thái Nguyên', 'TP. Sông Công', 'TP. Phổ Yên', 'Huyện Phú Bình', 'Huyện Đại Từ', 'Huyện Đồng Hỷ', 'Huyện Phú Lương', 'Huyện Định Hóa'],
  LS: ['TP. Lạng Sơn', 'Huyện Cao Lộc', 'Huyện Hữu Lũng', 'Huyện Chi Lăng', 'Huyện Lộc Bình', 'Huyện Văn Lãng', 'Huyện Tràng Định'],
  CB: ['TP. Cao Bằng', 'Huyện Hòa An', 'Huyện Quảng Hòa', 'Huyện Trùng Khánh', 'Huyện Hà Quảng', 'Huyện Thạch An'],
  BK: ['TP. Bắc Kạn', 'Huyện Bạch Thông', 'Huyện Chợ Đồn', 'Huyện Chợ Mới', 'Huyện Na Rì', 'Huyện Ba Bể'],
  TQ: ['TP. Tuyên Quang', 'Huyện Yên Sơn', 'Huyện Sơn Dương', 'Huyện Hàm Yên', 'Huyện Chiêm Hóa', 'Huyện Na Hang'],
  HG: ['TP. Hà Giang', 'Huyện Vị Xuyên', 'Huyện Bắc Quang', 'Huyện Quang Bình', 'Huyện Hoàng Su Phì', 'Huyện Đồng Văn'],
  LC: ['TP. Lào Cai', 'TX. Sa Pa', 'Huyện Bảo Thắng', 'Huyện Bảo Yên', 'Huyện Bát Xát', 'Huyện Bắc Hà'],
  YB: ['TP. Yên Bái', 'TX. Nghĩa Lộ', 'Huyện Yên Bình', 'Huyện Trấn Yên', 'Huyện Văn Yên', 'Huyện Lục Yên'],
  DB: ['TP. Điện Biên Phủ', 'TX. Mường Lay', 'Huyện Điện Biên', 'Huyện Tuần Giáo', 'Huyện Mường Ảng', 'Huyện Mường Chà'],
  LCH: ['TP. Lai Châu', 'Huyện Tam Đường', 'Huyện Phong Thổ', 'Huyện Than Uyên', 'Huyện Tân Uyên', 'Huyện Sìn Hồ'],
  SL: ['TP. Sơn La', 'TX. Mộc Châu', 'Huyện Mai Sơn', 'Huyện Thuận Châu', 'Huyện Yên Châu', 'Huyện Sông Mã'],
  HB: ['TP. Hòa Bình', 'Huyện Lương Sơn', 'Huyện Kỳ Sơn', 'Huyện Cao Phong', 'Huyện Tân Lạc', 'Huyện Lạc Sơn'],
  TH: ['TP. Thanh Hóa', 'TP. Sầm Sơn', 'TX. Bỉm Sơn', 'TX. Nghi Sơn', 'Huyện Hoằng Hóa', 'Huyện Quảng Xương', 'Huyện Triệu Sơn', 'Huyện Thọ Xuân', 'Huyện Yên Định', 'Huyện Hà Trung'],
  NA: ['TP. Vinh', 'TX. Cửa Lò', 'TX. Hoàng Mai', 'TX. Thái Hòa', 'Huyện Diễn Châu', 'Huyện Quỳnh Lưu', 'Huyện Yên Thành', 'Huyện Đô Lương', 'Huyện Hưng Nguyên', 'Huyện Nghi Lộc'],
  HT: ['TP. Hà Tĩnh', 'TX. Hồng Lĩnh', 'TX. Kỳ Anh', 'Huyện Thạch Hà', 'Huyện Can Lộc', 'Huyện Nghi Xuân', 'Huyện Cẩm Xuyên', 'Huyện Đức Thọ'],
  QB: ['TP. Đồng Hới', 'TX. Ba Đồn', 'Huyện Bố Trạch', 'Huyện Quảng Trạch', 'Huyện Quảng Ninh', 'Huyện Lệ Thủy'],
  QTR: ['TP. Đông Hà', 'TX. Quảng Trị', 'Huyện Vĩnh Linh', 'Huyện Gio Linh', 'Huyện Triệu Phong', 'Huyện Hải Lăng'],
  TTH: ['TP. Huế', 'TX. Hương Thủy', 'TX. Hương Trà', 'Huyện Phú Vang', 'Huyện Quảng Điền', 'Huyện Phong Điền', 'Huyện Phú Lộc'],
  QNM: ['TP. Tam Kỳ', 'TP. Hội An', 'TX. Điện Bàn', 'Huyện Duy Xuyên', 'Huyện Thăng Bình', 'Huyện Núi Thành', 'Huyện Đại Lộc', 'Huyện Quế Sơn'],
  QNG: ['TP. Quảng Ngãi', 'TX. Đức Phổ', 'Huyện Bình Sơn', 'Huyện Sơn Tịnh', 'Huyện Tư Nghĩa', 'Huyện Mộ Đức', 'Huyện Nghĩa Hành'],
  BDI: ['TP. Quy Nhơn', 'TX. An Nhơn', 'TX. Hoài Nhơn', 'Huyện Tuy Phước', 'Huyện Phù Cát', 'Huyện Phù Mỹ', 'Huyện Tây Sơn'],
  PY: ['TP. Tuy Hòa', 'TX. Sông Cầu', 'TX. Đông Hòa', 'Huyện Tuy An', 'Huyện Phú Hòa', 'Huyện Tây Hòa', 'Huyện Sơn Hòa'],
  KH: ['TP. Nha Trang', 'TP. Cam Ranh', 'TX. Ninh Hòa', 'Huyện Diên Khánh', 'Huyện Cam Lâm', 'Huyện Vạn Ninh'],
  NT: ['TP. Phan Rang – Tháp Chàm', 'Huyện Ninh Hải', 'Huyện Ninh Phước', 'Huyện Thuận Bắc', 'Huyện Ninh Sơn'],
  BTH: ['TP. Phan Thiết', 'TX. La Gi', 'Huyện Tuy Phong', 'Huyện Bắc Bình', 'Huyện Hàm Thuận Bắc', 'Huyện Hàm Thuận Nam', 'Huyện Đức Linh'],
  KT: ['TP. Kon Tum', 'Huyện Đăk Hà', 'Huyện Ngọc Hồi', 'Huyện Đăk Tô', 'Huyện Sa Thầy', 'Huyện Kon Rẫy'],
  GL: ['TP. Pleiku', 'TX. An Khê', 'TX. Ayun Pa', 'Huyện Chư Sê', 'Huyện Đăk Đoa', 'Huyện Ia Grai', 'Huyện Chư Prông'],
  DL: ['TP. Buôn Ma Thuột', 'TX. Buôn Hồ', 'Huyện Cư M’gar', 'Huyện Krông Pắc', 'Huyện Ea H’leo', 'Huyện Krông Năng', 'Huyện Ea Kar'],
  DNO: ['TP. Gia Nghĩa', 'Huyện Đắk R’lấp', 'Huyện Đắk Mil', 'Huyện Cư Jút', 'Huyện Krông Nô', 'Huyện Đắk Song'],
  LD: ['TP. Đà Lạt', 'TP. Bảo Lộc', 'Huyện Đức Trọng', 'Huyện Lâm Hà', 'Huyện Di Linh', 'Huyện Đơn Dương', 'Huyện Bảo Lâm'],
  BDG: ['TP. Thủ Dầu Một', 'TP. Dĩ An', 'TP. Thuận An', 'TP. Tân Uyên', 'TP. Bến Cát', 'Huyện Bàu Bàng', 'Huyện Phú Giáo', 'Huyện Dầu Tiếng'],
  DNA: ['TP. Biên Hòa', 'TP. Long Khánh', 'Huyện Long Thành', 'Huyện Nhơn Trạch', 'Huyện Trảng Bom', 'Huyện Vĩnh Cửu', 'Huyện Xuân Lộc', 'Huyện Thống Nhất'],
  BRVT: ['TP. Vũng Tàu', 'TP. Bà Rịa', 'TX. Phú Mỹ', 'Huyện Long Điền', 'Huyện Đất Đỏ', 'Huyện Xuyên Mộc', 'Huyện Châu Đức'],
  BP: ['TP. Đồng Xoài', 'TX. Bình Long', 'TX. Phước Long', 'TX. Chơn Thành', 'Huyện Đồng Phú', 'Huyện Hớn Quản', 'Huyện Lộc Ninh'],
  TNIN: ['TP. Tây Ninh', 'TX. Hòa Thành', 'TX. Trảng Bàng', 'Huyện Gò Dầu', 'Huyện Bến Cầu', 'Huyện Dương Minh Châu', 'Huyện Châu Thành'],
  LA: ['TP. Tân An', 'TX. Kiến Tường', 'Huyện Bến Lức', 'Huyện Đức Hòa', 'Huyện Cần Giuộc', 'Huyện Cần Đước', 'Huyện Thủ Thừa', 'Huyện Châu Thành'],
  TG: ['TP. Mỹ Tho', 'TP. Gò Công', 'TX. Cai Lậy', 'Huyện Châu Thành', 'Huyện Chợ Gạo', 'Huyện Cái Bè', 'Huyện Tân Phước'],
  BTR: ['TP. Bến Tre', 'Huyện Châu Thành', 'Huyện Mỏ Cày Nam', 'Huyện Ba Tri', 'Huyện Giồng Trôm', 'Huyện Bình Đại', 'Huyện Chợ Lách'],
  TV: ['TP. Trà Vinh', 'TX. Duyên Hải', 'Huyện Châu Thành', 'Huyện Cầu Kè', 'Huyện Tiểu Cần', 'Huyện Càng Long', 'Huyện Trà Cú'],
  VL: ['TP. Vĩnh Long', 'TX. Bình Minh', 'Huyện Long Hồ', 'Huyện Mang Thít', 'Huyện Tam Bình', 'Huyện Vũng Liêm', 'Huyện Trà Ôn'],
  DT: ['TP. Cao Lãnh', 'TP. Sa Đéc', 'TP. Hồng Ngự', 'Huyện Lấp Vò', 'Huyện Lai Vung', 'Huyện Tháp Mười', 'Huyện Châu Thành'],
  AG: ['TP. Long Xuyên', 'TP. Châu Đốc', 'TX. Tân Châu', 'TX. Tịnh Biên', 'Huyện Chợ Mới', 'Huyện Châu Phú', 'Huyện Thoại Sơn'],
  KG: ['TP. Rạch Giá', 'TP. Hà Tiên', 'Huyện Châu Thành', 'Huyện Giồng Riềng', 'Huyện Gò Quao', 'Huyện Tân Hiệp', 'Huyện An Biên'],
  HGIA: ['TP. Vị Thanh', 'TP. Ngã Bảy', 'TX. Long Mỹ', 'Huyện Châu Thành A', 'Huyện Phụng Hiệp', 'Huyện Vị Thủy'],
  ST: ['TP. Sóc Trăng', 'TX. Vĩnh Châu', 'TX. Ngã Năm', 'Huyện Mỹ Xuyên', 'Huyện Kế Sách', 'Huyện Long Phú', 'Huyện Trần Đề'],
  BL: ['TP. Bạc Liêu', 'TX. Giá Rai', 'Huyện Hòa Bình', 'Huyện Vĩnh Lợi', 'Huyện Phước Long', 'Huyện Hồng Dân'],
  CM: ['TP. Cà Mau', 'Huyện Thới Bình', 'Huyện U Minh', 'Huyện Trần Văn Thời', 'Huyện Cái Nước', 'Huyện Đầm Dơi', 'Huyện Năm Căn'],
};

function clampInlandOffset(
  province: Province,
  idx: number,
  total: number,
): { lat: number; lng: number } {
  const angle = (idx / Math.max(total, 1)) * Math.PI * 2;
  const ring = 0.04 + (idx % 3) * 0.045;
  let dLat = Math.sin(angle) * ring;
  let dLng = Math.cos(angle) * ring;

  // Keep coastal provinces west/inland of sea; keep western border provinces east of Laos/Cambodia
  if (COASTAL_INLAND_CODES.has(province.code)) {
    dLng = -Math.abs(dLng) * 0.9 - 0.015;
    if (province.code === 'CM') dLat = Math.abs(dLat) * 0.65;
  } else if (WEST_BORDER_CODES.has(province.code)) {
    dLng = Math.abs(dLng) * 0.85 + 0.01;
  }

  const lat = Number(
    Math.min(23.15, Math.max(8.72, province.centerLat + dLat)).toFixed(4),
  );
  const lng = Number(
    Math.min(109.25, Math.max(102.95, province.centerLng + dLng)).toFixed(4),
  );
  return { lat, lng };
}

const coveredProvinces = new Set(
  DETAILED_BRANCHES.filter((h) => h.hubType === 'PROVINCIAL_HUB').map(
    (h) => h.provinceId,
  ),
);

const NATIONWIDE_DISTRICT_HUBS: Hub[] = PROVINCES_63.flatMap((province) => {
  const list: Hub[] = [];

  if (!coveredProvinces.has(province.id)) {
    list.push({
      id: `hub-${province.code.toLowerCase()}-01`,
      hubCode: `HUB-${province.code}-01`,
      name: `Kho tổng ${province.name}`,
      provinceId: province.id,
      provinceName: province.name,
      district: `Trung tâm ${province.name}`,
      address: `Khu vực Trung tâm Logistics, ${province.name}`,
      hubType: 'PROVINCIAL_HUB',
      lat: province.centerLat,
      lng: province.centerLng,
      workingHours: STANDARD_HOURS,
      active: true,
    });
  }

  const realDistricts = REAL_DISTRICT_CATALOG[province.code];
  if (realDistricts) {
    realDistricts.forEach((spec, idx) => {
      list.push({
        id: `bc-${province.code.toLowerCase()}-d${String(idx + 1).padStart(2, '0')}`,
        hubCode: `BC-${province.code}-${String(idx + 10).padStart(2, '0')}`,
        name: `Bưu cục ${spec.district} — ${province.name}`,
        provinceId: province.id,
        provinceName: province.name,
        district: spec.district,
        address: `${spec.street}, ${spec.district}, ${province.name}`,
        hubType: 'POST_OFFICE',
        lat: spec.lat,
        lng: spec.lng,
        workingHours: STANDARD_HOURS,
        active: true,
      });
      // Companion neighborhood pickup point per district for dense metro coverage
      const nudgeLat = Number((spec.lat + (idx % 2 === 0 ? 0.008 : -0.007)).toFixed(4));
      const nudgeLng = Number((spec.lng - 0.008).toFixed(4));
      list.push({
        id: `bc-${province.code.toLowerCase()}-d${String(idx + 1).padStart(2, '0')}b`,
        hubCode: `BC-${province.code}-${String(idx + 60).padStart(2, '0')}`,
        name: `Điểm gửi hàng ${spec.district} — ${province.name}`,
        provinceId: province.id,
        provinceName: province.name,
        district: spec.district,
        address: `Ngã tư Trung tâm, ${spec.district}, ${province.name}`,
        hubType: 'POST_OFFICE',
        lat: nudgeLat,
        lng: nudgeLng,
        workingHours: STANDARD_HOURS,
        active: true,
      });
    });
    return list;
  }

  const districtNames = PROVINCE_DISTRICTS[province.code] ?? [
    `Trung tâm ${province.name}`,
    `Khu vực Phía Bắc ${province.name}`,
    `Khu vực Phía Nam ${province.name}`,
  ];
  districtNames.forEach((distName, idx) => {
    const pos = clampInlandOffset(province, idx, districtNames.length);
    list.push({
      id: `bc-${province.code.toLowerCase()}-${String(idx + 1).padStart(2, '0')}`,
      hubCode: `BC-${province.code}-${String(idx + 1).padStart(2, '0')}`,
      name: `Bưu cục ${distName} — ${province.name}`,
      provinceId: province.id,
      provinceName: province.name,
      district: distName,
      address: `Số ${18 + idx * 14} Đường Trung tâm, ${distName}, ${province.name}`,
      hubType: 'POST_OFFICE',
      lat: pos.lat,
      lng: pos.lng,
      workingHours: STANDARD_HOURS,
      active: true,
    });
    const pos2 = clampInlandOffset(province, idx + 1, districtNames.length + 2);
    list.push({
      id: `bc-${province.code.toLowerCase()}-${String(idx + 1).padStart(2, '0')}b`,
      hubCode: `BC-${province.code}-${String(idx + 40).padStart(2, '0')}`,
      name: `Điểm gửi hàng ${distName} — ${province.name}`,
      provinceId: province.id,
      provinceName: province.name,
      district: distName,
      address: `Chợ Trung tâm ${distName}, ${province.name}`,
      hubType: 'POST_OFFICE',
      lat: Number(((pos.lat + pos2.lat) / 2).toFixed(4)),
      lng: Number((Math.min(pos.lng, pos2.lng) - 0.005).toFixed(4)),
      workingHours: STANDARD_HOURS,
      active: true,
    });
  });

  return list;
});

export const INITIAL_HUBS: Hub[] = [...DETAILED_BRANCHES, ...NATIONWIDE_DISTRICT_HUBS];
