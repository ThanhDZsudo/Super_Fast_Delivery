import { z } from 'zod';

export const PASSWORD_REGEX =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{8,72}$/;
export const PASSWORD_MESSAGE =
  'Mật khẩu phải dài 8–72 ký tự, không chứa khoảng trắng, gồm chữ in hoa, chữ thường, chữ số và ký tự đặc biệt';

export const VN_PHONE_REGEX = /^0\d{9}$/;
export const VN_PHONE_MESSAGE =
  'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0';

export const PLATE_REGEX = /^[0-9]{2}[A-Z0-9]{1,2}-[0-9]{3,5}(\.[0-9]{2})?$/;
export const PLATE_MESSAGE =
  'Biển số xe không hợp lệ (ví dụ: 29H-12345 hoặc 59A1-123.45)';

export const ADMIN_PERMISSION_OPTIONS = [
  { key: 'MANAGE_DRIVERS', label: 'Duyệt & quản lý Tài xế' },
  { key: 'MANAGE_STAFF', label: 'Duyệt & quản lý Nhân viên Kho' },
  { key: 'MANAGE_HUBS', label: 'Quản lý Tỉnh/TP & Bưu cục' },
  { key: 'MANAGE_PRICING', label: 'Cấu hình Bảng giá & Phụ phí' },
  { key: 'MANAGE_COD', label: 'Đối soát COD & Hóa đơn B2B' },
  { key: 'VIEW_REPORTS', label: 'Xem báo cáo & Nhật ký hệ thống' },
] as const;

export const REGION_OPTIONS = [
  { key: 'ALL', label: 'Toàn quốc' },
  { key: 'NORTH', label: 'Miền Bắc' },
  { key: 'CENTRAL', label: 'Miền Trung' },
  { key: 'SOUTH', label: 'Miền Nam' },
] as const;

export function errorInputClass(hasError: boolean): string {
  return hasError
    ? 'border-[#DC2626] bg-red-50/40 focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20'
    : 'border-slate-200 focus:border-[#0F4C81] focus:ring-2 focus:ring-[#0F4C81]/20';
}

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập Email hoặc Số điện thoại')
    .refine(
      (val) => val.includes('@') ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) : VN_PHONE_REGEX.test(val),
      'Vui lòng nhập Email hợp lệ hoặc Số điện thoại 10 chữ số bắt đầu bằng 0',
    ),
  password: z.string().min(1, 'Vui lòng nhập mật khẩu'),
  rememberMe: z.boolean().optional(),
});
export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z
  .object({
    role: z.enum(['CUSTOMER', 'DRIVER', 'OPERATIONS_STAFF']),
    tier: z.enum(['INDIVIDUAL', 'SHOP', 'ENTERPRISE']).optional(),
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ và tên phải từ 2 đến 120 ký tự')
      .max(120, 'Họ và tên tối đa 120 ký tự'),
    email: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập email')
      .email('Email không đúng định dạng')
      .max(160, 'Email tối đa 160 ký tự'),
    phone: z
      .string()
      .trim()
      .regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
    password: z.string().regex(PASSWORD_REGEX, PASSWORD_MESSAGE),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu'),
    companyName: z.string().trim().max(160, 'Tên doanh nghiệp tối đa 160 ký tự').optional(),
    taxCode: z.string().trim().max(30, 'Mã số thuế tối đa 30 ký tự').optional(),
    homeProvinceId: z.string().trim().optional(),
    assignedHubId: z.string().trim().optional(),
    vehicleType: z
      .enum(['MOTORBIKE', 'VAN', 'TRUCK_2T', 'TRUCK_5T', 'TRUCK_CONTAINER'])
      .optional(),
    plateNumber: z.string().trim().optional(),
    licenseNumber: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Mật khẩu xác nhận không khớp',
      });
    }
    if (data.role === 'CUSTOMER' && data.tier === 'ENTERPRISE') {
      if (!data.companyName || data.companyName.trim().length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['companyName'],
          message: 'Khách hàng Doanh nghiệp cần nhập tên công ty (tối thiểu 2 ký tự)',
        });
      }
    }
    if (data.role === 'DRIVER') {
      if (!data.plateNumber || !PLATE_REGEX.test(data.plateNumber.trim().toUpperCase())) {
        ctx.addIssue({
          code: 'custom',
          path: ['plateNumber'],
          message: PLATE_MESSAGE,
        });
      }
      if (!data.licenseNumber || data.licenseNumber.trim().length < 4) {
        ctx.addIssue({
          code: 'custom',
          path: ['licenseNumber'],
          message: 'Vui lòng nhập số GPLX hợp lệ (tối thiểu 4 ký tự)',
        });
      }
      if (!data.homeProvinceId) {
        ctx.addIssue({
          code: 'custom',
          path: ['homeProvinceId'],
          message: 'Vui lòng chọn Tỉnh/TP hoạt động chính',
        });
      }
    }
    if (data.role === 'OPERATIONS_STAFF') {
      if (!data.assignedHubId) {
        ctx.addIssue({
          code: 'custom',
          path: ['assignedHubId'],
          message: 'Vui lòng chọn Bưu cục / Kho làm việc',
        });
      }
    }
  });
export type RegisterFormValues = z.infer<typeof registerSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    newPassword: z.string().regex(PASSWORD_REGEX, PASSWORD_MESSAGE),
    confirmNewPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới'),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword !== data.confirmNewPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmNewPassword'],
        message: 'Mật khẩu mới xác nhận không khớp',
      });
    }
  });
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;

export const createSubAdminSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, 'Họ và tên phải từ 2 đến 120 ký tự')
    .max(120, 'Họ và tên tối đa 120 ký tự'),
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập email')
    .email('Email không đúng định dạng'),
  phone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
  password: z.string().regex(PASSWORD_REGEX, PASSWORD_MESSAGE),
  permissions: z
    .array(z.string())
    .min(1, 'Vui lòng chọn ít nhất 1 quyền cho Admin phụ'),
  managedRegion: z.enum(['ALL', 'NORTH', 'CENTRAL', 'SOUTH']),
  assignedHubId: z.string().trim().optional(),
});
export type CreateSubAdminFormValues = z.infer<typeof createSubAdminSchema>;

export const createInternalAccountSchema = z
  .object({
    role: z.enum(['DRIVER', 'OPERATIONS_STAFF']),
    fullName: z
      .string()
      .trim()
      .min(2, 'Họ và tên phải từ 2 đến 120 ký tự')
      .max(120, 'Họ và tên tối đa 120 ký tự'),
    email: z
      .string()
      .trim()
      .min(1, 'Vui lòng nhập email')
      .email('Email không đúng định dạng'),
    phone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
    password: z.string().regex(PASSWORD_REGEX, PASSWORD_MESSAGE),
    homeProvinceId: z.string().trim().optional(),
    assignedHubId: z.string().trim().optional(),
    vehicleType: z
      .enum(['MOTORBIKE', 'VAN', 'TRUCK_2T', 'TRUCK_5T', 'TRUCK_CONTAINER'])
      .optional(),
    plateNumber: z.string().trim().optional(),
    licenseNumber: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'DRIVER') {
      if (!data.plateNumber || !PLATE_REGEX.test(data.plateNumber.trim().toUpperCase())) {
        ctx.addIssue({
          code: 'custom',
          path: ['plateNumber'],
          message: PLATE_MESSAGE,
        });
      }
      if (!data.licenseNumber || data.licenseNumber.trim().length < 4) {
        ctx.addIssue({
          code: 'custom',
          path: ['licenseNumber'],
          message: 'Vui lòng nhập số GPLX tối thiểu 4 ký tự',
        });
      }
      if (!data.homeProvinceId) {
        ctx.addIssue({
          code: 'custom',
          path: ['homeProvinceId'],
          message: 'Vui lòng chọn Tỉnh/TP trực thuộc',
        });
      }
    } else if (!data.assignedHubId) {
      ctx.addIssue({
        code: 'custom',
        path: ['assignedHubId'],
        message: 'Vui lòng chọn Bưu cục / Kho trực thuộc cho Nhân viên',
      });
    }
  });
export type CreateInternalAccountFormValues = z.infer<
  typeof createInternalAccountSchema
>;

export const governanceReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Vui lòng nhập lý do tối thiểu 3 ký tự')
    .max(255, 'Lý do tối đa 255 ký tự'),
});
export type GovernanceReasonFormValues = z.infer<typeof governanceReasonSchema>;

export const createOrderSchema = z.object({
  originProvinceId: z.string().trim().min(1, 'Vui lòng chọn Tỉnh/TP gửi'),
  destProvinceId: z.string().trim().min(1, 'Vui lòng chọn Tỉnh/TP nhận'),
  senderName: z
    .string()
    .trim()
    .min(2, 'Tên người gửi từ 2 đến 120 ký tự')
    .max(120, 'Tên người gửi tối đa 120 ký tự'),
  senderPhone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
  senderAddress: z
    .string()
    .trim()
    .min(5, 'Địa chỉ lấy hàng tối thiểu 5 ký tự')
    .max(255, 'Địa chỉ lấy hàng tối đa 255 ký tự'),
  receiverName: z
    .string()
    .trim()
    .min(2, 'Tên người nhận từ 2 đến 120 ký tự')
    .max(120, 'Tên người nhận tối đa 120 ký tự'),
  receiverPhone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
  receiverAddress: z
    .string()
    .trim()
    .min(5, 'Địa chỉ giao hàng tối thiểu 5 ký tự')
    .max(255, 'Địa chỉ giao hàng tối đa 255 ký tự'),
  lengthCm: z.coerce
    .number()
    .min(1, 'Chiều dài tối thiểu 1 cm')
    .max(1200, 'Chiều dài tối đa 1200 cm'),
  widthCm: z.coerce
    .number()
    .min(1, 'Chiều rộng tối thiểu 1 cm')
    .max(400, 'Chiều rộng tối đa 400 cm'),
  heightCm: z.coerce
    .number()
    .min(1, 'Chiều cao tối thiểu 1 cm')
    .max(400, 'Chiều cao tối đa 400 cm'),
  actualWeightKg: z.coerce
    .number()
    .min(0.1, 'Khối lượng tối thiểu 0.1 kg')
    .max(30000, 'Khối lượng tối đa 30.000 kg'),
  cargoType: z.enum([
    'NORMAL',
    'FRAGILE',
    'BULKY',
    'HIGH_VALUE',
    'COLD_CHAIN',
    'SPECIAL',
  ]),
  serviceSpeed: z.enum(['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY']),
  deliveryModel: z.enum(['DOOR_TO_DOOR', 'HUB_DROPOFF', 'HUB_PICKUP', 'HUB_TO_HUB']),
  feePayer: z.enum(['SENDER', 'RECEIVER']),
  vehicleType: z.enum([
    'MOTORBIKE',
    'VAN',
    'TRUCK_2T',
    'TRUCK_5T',
    'TRUCK_CONTAINER',
  ]),
  pricingModel: z.enum(['ZONE_WEIGHT', 'DISTANCE_TIER', 'TRUCK_CHARTER']),
  declaredValue: z.coerce
    .number()
    .min(0, 'Giá trị khai báo không được âm')
    .max(2000000000, 'Giá trị khai báo vượt ngưỡng cho phép'),
  codAmount: z.coerce
    .number()
    .min(0, 'Tiền thu hộ COD không được âm')
    .max(100000000, 'Tiền thu hộ COD tối đa 100.000.000 VNĐ'),
});
export type CreateOrderFormValues = z.infer<typeof createOrderSchema>;

export const savedAddressSchema = z.object({
  label: z
    .string()
    .trim()
    .min(2, 'Tên gợi nhớ phải từ 2 ký tự trở lên')
    .max(80, 'Tên gợi nhớ tối đa 80 ký tự'),
  contactName: z
    .string()
    .trim()
    .min(2, 'Tên liên hệ phải từ 2 đến 120 ký tự')
    .max(120, 'Tên liên hệ tối đa 120 ký tự'),
  contactPhone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
  provinceId: z.string().trim().min(1, 'Vui lòng chọn Tỉnh/TP'),
  districtWard: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập Phường/Xã / Đặc khu'),
  streetAddress: z
    .string()
    .trim()
    .min(5, 'Địa chỉ chi tiết tối thiểu 5 ký tự')
    .max(255, 'Địa chỉ chi tiết tối đa 255 ký tự'),
  isDefaultSender: z.boolean(),
});
export type SavedAddressFormValues = z.infer<typeof savedAddressSchema>;

export const waybillSearchSchema = z.object({
  query: z
    .string()
    .trim()
    .min(3, 'Vui lòng nhập mã vận đơn (ví dụ: SFD-2612-88412) hoặc SĐT tối thiểu 3 ký tự'),
});
export type WaybillSearchFormValues = z.infer<typeof waybillSearchSchema>;

export const pricingRuleSchema = z.object({
  zoneGroup: z.enum(['SAME_PROVINCE', 'SAME_REGION', 'INTER_REGION']),
  pricingModel: z.enum(['ZONE_WEIGHT', 'DISTANCE_TIER', 'TRUCK_CHARTER']),
  serviceSpeed: z.enum(['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY']),
  basePriceVnd: z.coerce
    .number()
    .min(1000, 'Giá cước cơ bản tối thiểu 1.000 VNĐ'),
  extraPerKgVnd: z.coerce
    .number()
    .min(0, 'Phụ phí mỗi kg thêm không được âm'),
  minKg: z.coerce.number().min(0, 'Khối lượng tối thiểu không âm'),
  maxKg: z.coerce.number().min(0.5, 'Khối lượng tối đa phải lớn hơn 0.5 kg'),
  etaDescription: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập mô tả thời gian dự kiến'),
});
export type PricingRuleFormValues = z.infer<typeof pricingRuleSchema>;

export const hubFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Mã Bưu cục tối thiểu 3 ký tự')
    .max(30, 'Mã Bưu cục tối đa 30 ký tự'),
  name: z
    .string()
    .trim()
    .min(5, 'Tên Bưu cục tối thiểu 5 ký tự')
    .max(160, 'Tên Bưu cục tối đa 160 ký tự'),
  provinceId: z.string().trim().min(1, 'Vui lòng chọn Tỉnh/TP'),
  level: z.enum(['PROVINCE_SORTING', 'REGIONAL_HUB', 'DISTRICT_POST']),
  address: z
    .string()
    .trim()
    .min(5, 'Địa chỉ Bưu cục tối thiểu 5 ký tự'),
  phone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
});
export type HubFormValues = z.infer<typeof hubFormSchema>;

export const aiConfigFormSchema = z.object({
  modelName: z.string().trim().min(3, 'Vui lòng chọn Model AI hợp lệ'),
  apiKey: z
    .string()
    .trim()
    .max(256, 'API Key tối đa 256 ký tự')
    .optional(),
  chatbotEnabled: z.boolean(),
  mcpEnabled: z.boolean(),
});
export type AiConfigFormValues = z.infer<typeof aiConfigFormSchema>;

export const aiChatInputSchema = z.object({
  message: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập nội dung câu hỏi (tối thiểu 2 ký tự)')
    .max(2000, 'Tin nhắn tối đa 2000 ký tự'),
});
export type AiChatInputValues = z.infer<typeof aiChatInputSchema>;

export const heroBannerFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(4, 'Tiêu đề banner tối thiểu 4 ký tự')
    .max(180, 'Tiêu đề tối đa 180 ký tự'),
  subtitle: z
    .string()
    .trim()
    .min(8, 'Mô tả ngắn tối thiểu 8 ký tự')
    .max(400, 'Mô tả ngắn tối đa 400 ký tự'),
  imageUrl: z
    .string()
    .trim()
    .min(5, 'Vui lòng chọn, dán URL hoặc tải ảnh từ máy'),
  occasionTag: z
    .string()
    .trim()
    .min(2, 'Vui lòng nhập nhãn dịp sử dụng (VD: Tết 2027, Mặc định)')
    .max(80, 'Nhãn dịp tối đa 80 ký tự'),
  ctaLabel: z
    .string()
    .trim()
    .min(2, 'Nhãn nút chính tối thiểu 2 ký tự')
    .max(80, 'Nhãn nút chính tối đa 80 ký tự'),
  ctaLink: z
    .string()
    .trim()
    .min(1, 'Đường dẫn nút chính không được để trống')
    .max(160, 'Đường dẫn tối đa 160 ký tự'),
  secondaryCtaLabel: z.string().trim().max(80).optional(),
  secondaryCtaLink: z.string().trim().max(160).optional(),
  displayOrder: z
    .number({ message: 'Thứ tự hiển thị phải là số nguyên từ 1 đến 999' })
    .int()
    .min(1, 'Thứ tự hiển thị tối thiểu là 1')
    .max(999, 'Thứ tự hiển thị tối đa 999'),
  active: z.boolean(),
});
export type HeroBannerFormValues = z.infer<typeof heroBannerFormSchema>;

export const newsArticleFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(6, 'Tiêu đề tin tức tối thiểu 6 ký tự')
    .max(220, 'Tiêu đề tối đa 220 ký tự'),
  summary: z
    .string()
    .trim()
    .min(10, 'Tóm tắt tối thiểu 10 ký tự')
    .max(500, 'Tóm tắt tối đa 500 ký tự'),
  content: z
    .string()
    .trim()
    .min(20, 'Nội dung chi tiết tối thiểu 20 ký tự'),
  thumbnailUrl: z
    .string()
    .trim()
    .min(5, 'Vui lòng chọn hoặc tải ảnh bài viết'),
  category: z
    .string()
    .trim()
    .min(2, 'Vui lòng chọn chuyên mục')
    .max(64),
  publishedDate: z.string().trim().max(32).optional(),
  featured: z.boolean(),
  active: z.boolean(),
});
export type NewsArticleFormValues = z.infer<typeof newsArticleFormSchema>;

export const OTP_CODE_REGEX = /^\d{6}$/;
export const PHONE_LAST4_REGEX = /^\d{4}$/;

export const trackingVerifySchema = z.object({
  waybillCode: z
    .string()
    .trim()
    .min(3, 'Vui lòng nhập mã vận đơn tối thiểu 3 ký tự')
    .max(32, 'Mã vận đơn tối đa 32 ký tự'),
  phoneLast4: z
    .string()
    .trim()
    .regex(PHONE_LAST4_REGEX, 'Vui lòng nhập đúng 4 số cuối SĐT người gửi hoặc người nhận'),
  captchaCode: z
    .string()
    .trim()
    .min(4, 'Vui lòng nhập đầy đủ mã xác thực CAPTCHA')
    .max(8, 'Mã CAPTCHA tối đa 8 ký tự'),
});
export type TrackingVerifyFormValues = z.infer<typeof trackingVerifySchema>;

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập Email đã đăng ký')
    .email('Email không đúng định dạng')
    .max(160, 'Email tối đa 160 ký tự'),
});
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordOtpSchema = z
  .object({
    otp: z
      .string()
      .trim()
      .regex(OTP_CODE_REGEX, 'Mã OTP phải gồm đúng 6 chữ số'),
    newPassword: z.string().regex(PASSWORD_REGEX, PASSWORD_MESSAGE),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['confirmPassword'],
  });
export type ResetPasswordOtpFormValues = z.infer<typeof resetPasswordOtpSchema>;

