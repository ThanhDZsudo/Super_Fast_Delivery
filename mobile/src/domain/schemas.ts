import { z } from 'zod';

export const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s])\S{8,72}$/;
export const PASSWORD_MESSAGE =
  'Mật khẩu phải dài 8–72 ký tự, không chứa khoảng trắng, gồm chữ in hoa, chữ thường, chữ số và ký tự đặc biệt';

export const VN_PHONE_REGEX = /^0\d{9}$/;
export const VN_PHONE_MESSAGE = 'Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0';

export const PLATE_REGEX = /^[0-9]{2}[A-Z0-9]{1,2}-[0-9]{3,5}(\.[0-9]{2})?$/;
export const PLATE_MESSAGE = 'Biển số xe không hợp lệ (ví dụ: 29H-12345 hoặc 59A1-123.45)';

export const OTP_CODE_REGEX = /^\d{6}$/;
export const PHONE_LAST4_REGEX = /^\d{4}$/;

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập Email hoặc Số điện thoại')
    .refine(
      (val) => (val.includes('@') ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val) : VN_PHONE_REGEX.test(val)),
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
    fullName: z.string().trim().min(2, 'Họ và tên phải từ 2 đến 120 ký tự').max(120, 'Họ và tên tối đa 120 ký tự'),
    email: z.string().trim().min(1, 'Vui lòng nhập email').email('Email không đúng định dạng').max(160, 'Email tối đa 160 ký tự'),
    phone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
    password: z.string().regex(PASSWORD_REGEX, PASSWORD_MESSAGE),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu'),
    companyName: z.string().trim().max(160, 'Tên doanh nghiệp tối đa 160 ký tự').optional(),
    taxCode: z.string().trim().max(30, 'Mã số thuế tối đa 30 ký tự').optional(),
    homeProvinceId: z.string().trim().optional(),
    assignedHubId: z.string().trim().optional(),
    vehicleType: z.enum(['MOTORBIKE', 'VAN', 'TRUCK_2T', 'TRUCK_5T', 'TRUCK_CONTAINER']).optional(),
    plateNumber: z.string().trim().optional(),
    licenseNumber: z.string().trim().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Mật khẩu xác nhận không khớp' });
    }
    if (data.role === 'CUSTOMER' && data.tier === 'ENTERPRISE' && (!data.companyName || data.companyName.trim().length < 2)) {
      ctx.addIssue({ code: 'custom', path: ['companyName'], message: 'Khách hàng Doanh nghiệp cần nhập tên công ty (tối thiểu 2 ký tự)' });
    }
    if (data.role === 'DRIVER') {
      if (!data.plateNumber || !PLATE_REGEX.test(data.plateNumber.trim().toUpperCase())) {
        ctx.addIssue({ code: 'custom', path: ['plateNumber'], message: PLATE_MESSAGE });
      }
      if (!data.licenseNumber || data.licenseNumber.trim().length < 4) {
        ctx.addIssue({ code: 'custom', path: ['licenseNumber'], message: 'Vui lòng nhập số GPLX hợp lệ (tối thiểu 4 ký tự)' });
      }
      if (!data.homeProvinceId) {
        ctx.addIssue({ code: 'custom', path: ['homeProvinceId'], message: 'Vui lòng chọn Tỉnh/TP hoạt động chính' });
      }
    }
    if (data.role === 'OPERATIONS_STAFF' && !data.assignedHubId) {
      ctx.addIssue({ code: 'custom', path: ['assignedHubId'], message: 'Vui lòng chọn Bưu cục / Kho làm việc' });
    }
  });
export type RegisterFormValues = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, 'Vui lòng nhập Email đã đăng ký').email('Email không đúng định dạng').max(160, 'Email tối đa 160 ký tự'),
});

export const resetPasswordOtpSchema = z
  .object({
    otp: z.string().trim().regex(OTP_CODE_REGEX, 'Mã OTP phải gồm đúng 6 chữ số'),
    newPassword: z.string().regex(PASSWORD_REGEX, PASSWORD_MESSAGE),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Mật khẩu xác nhận không khớp',
    path: ['confirmPassword'],
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    newPassword: z.string().regex(PASSWORD_REGEX, PASSWORD_MESSAGE),
    confirmNewPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới'),
  })
  .refine((d) => d.newPassword === d.confirmNewPassword, {
    message: 'Mật khẩu mới xác nhận không khớp',
    path: ['confirmNewPassword'],
  });

export const trackingVerifySchema = z.object({
  waybillCode: z.string().trim().min(3, 'Vui lòng nhập mã vận đơn tối thiểu 3 ký tự').max(32, 'Mã vận đơn tối đa 32 ký tự'),
  phoneLast4: z.string().trim().regex(PHONE_LAST4_REGEX, 'Vui lòng nhập đúng 4 số cuối SĐT người gửi hoặc người nhận'),
  captchaCode: z.string().trim().min(4, 'Vui lòng nhập đầy đủ mã xác thực CAPTCHA').max(8, 'Mã CAPTCHA tối đa 8 ký tự'),
});

export const createOrderSchema = z.object({
  originProvinceId: z.string().trim().min(1, 'Vui lòng chọn Tỉnh/TP gửi'),
  destProvinceId: z.string().trim().min(1, 'Vui lòng chọn Tỉnh/TP nhận'),
  senderName: z.string().trim().min(2, 'Tên người gửi từ 2 đến 120 ký tự').max(120, 'Tên người gửi tối đa 120 ký tự'),
  senderPhone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
  senderAddress: z.string().trim().min(5, 'Địa chỉ lấy hàng tối thiểu 5 ký tự').max(255, 'Địa chỉ lấy hàng tối đa 255 ký tự'),
  receiverName: z.string().trim().min(2, 'Tên người nhận từ 2 đến 120 ký tự').max(120, 'Tên người nhận tối đa 120 ký tự'),
  receiverPhone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
  receiverAddress: z.string().trim().min(5, 'Địa chỉ giao hàng tối thiểu 5 ký tự').max(255, 'Địa chỉ giao hàng tối đa 255 ký tự'),
  lengthCm: z.coerce.number().min(1, 'Chiều dài tối thiểu 1 cm').max(1200, 'Chiều dài tối đa 1200 cm'),
  widthCm: z.coerce.number().min(1, 'Chiều rộng tối thiểu 1 cm').max(400, 'Chiều rộng tối đa 400 cm'),
  heightCm: z.coerce.number().min(1, 'Chiều cao tối thiểu 1 cm').max(400, 'Chiều cao tối đa 400 cm'),
  actualWeightKg: z.coerce.number().min(0.1, 'Khối lượng tối thiểu 0.1 kg').max(30000, 'Khối lượng tối đa 30.000 kg'),
  cargoType: z.enum(['NORMAL', 'FRAGILE', 'BULKY', 'HIGH_VALUE', 'COLD_CHAIN', 'SPECIAL']),
  serviceSpeed: z.enum(['EXPRESS', 'FAST', 'STANDARD', 'ECONOMY']),
  deliveryModel: z.enum(['DOOR_TO_DOOR', 'DROP_OFF_TO_DOOR', 'HUB_TO_HUB']),
  feePayer: z.enum(['SENDER', 'RECEIVER']),
  vehicleType: z.enum(['MOTORBIKE', 'VAN', 'TRUCK_2T', 'TRUCK_5T', 'TRUCK_CONTAINER']),
  pricingModel: z.enum(['ZONE_WEIGHT', 'DISTANCE_TIER', 'TRUCK_CHARTER']),
  declaredValue: z.coerce.number().min(0, 'Giá trị khai báo không được âm').max(2000000000),
  codAmount: z.coerce.number().min(0, 'Tiền thu hộ COD không được âm').max(100000000, 'Tiền thu hộ COD tối đa 100.000.000 VNĐ'),
});

export const updateReceiverSchema = z.object({
  receiverName: z.string().trim().min(2, 'Tên người nhận từ 2 đến 120 ký tự').max(120),
  receiverPhone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
  receiverAddress: z.string().trim().min(5, 'Địa chỉ giao hàng tối thiểu 5 ký tự').max(255),
});

export const savedAddressSchema = z.object({
  label: z.string().trim().min(2, 'Nhãn địa chỉ từ 2 đến 120 ký tự').max(120),
  contactName: z.string().trim().min(2, 'Tên liên hệ từ 2 đến 120 ký tự').max(120),
  phone: z.string().trim().regex(VN_PHONE_REGEX, VN_PHONE_MESSAGE),
  provinceId: z.string().trim().min(1, 'Vui lòng chọn Tỉnh/TP'),
  ward: z.string().trim().min(2, 'Vui lòng nhập Phường/Xã/Thị xã').max(120),
  streetAddress: z.string().trim().min(5, 'Địa chỉ chi tiết tối thiểu 5 ký tự').max(255),
  defaultAddress: z.boolean(),
});

export const aiChatInputSchema = z.object({
  message: z.string().trim().min(2, 'Vui lòng nhập nội dung câu hỏi (tối thiểu 2 ký tự)').max(2000),
});

export const driverFailSchema = z.object({
  reason: z.string().trim().min(3, 'Vui lòng nhập lý do giao thất bại tối thiểu 3 ký tự').max(255),
});

export const opsScanSchema = z.object({
  waybillCode: z.string().trim().min(4, 'Vui lòng nhập hoặc quét mã vận đơn hợp lệ').max(40),
});
