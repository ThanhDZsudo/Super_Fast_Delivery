package com.superfast.delivery.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.util.Set;

public final class AuthDtos {
    private AuthDtos() {}

    public record LoginRequest(
            @NotBlank(message = "Vui lòng nhập Email hoặc Số điện thoại")
            String identifier,

            @NotBlank(message = "Vui lòng nhập mật khẩu")
            String password
    ) {}

    public record RegisterRequest(
            @NotBlank(message = "Vui lòng nhập họ và tên")
            @Size(min = 2, max = 120, message = "Họ và tên phải từ 2 đến 120 ký tự")
            String fullName,

            @NotBlank(message = "Vui lòng nhập email")
            @Email(message = "Email không đúng định dạng")
            @Size(max = 160, message = "Email tối đa 160 ký tự")
            String email,

            @NotBlank(message = "Vui lòng nhập số điện thoại")
            @Pattern(regexp = ValidationRules.VN_PHONE_REGEX, message = ValidationRules.VN_PHONE_MESSAGE)
            String phone,

            @NotBlank(message = "Vui lòng nhập mật khẩu")
            @Pattern(regexp = ValidationRules.PASSWORD_REGEX, message = ValidationRules.PASSWORD_MESSAGE)
            String password,

            @NotBlank(message = "Vui lòng chọn vai trò đăng ký")
            @Pattern(
                    regexp = "^(CUSTOMER|DRIVER|OPERATIONS_STAFF)$",
                    message = "Chỉ được phép đăng ký Khách hàng (CUSTOMER), Tài xế (DRIVER) hoặc Nhân viên Kho (OPERATIONS_STAFF)"
            )
            String role,

            // Customer fields
            String tier,
            String companyName,
            String taxCode,

            // Driver & Ops Staff fields
            String homeProvinceId,
            String assignedHubId,
            String vehicleType,
            String plateNumber,
            String licenseNumber,
            @Positive(message = "Tải trọng tối đa phải lớn hơn 0")
            Double maxWeightKg,
            @Positive(message = "Thể tích thùng xe phải lớn hơn 0")
            Double maxVolumeCbm
    ) {}

    public record ChangePasswordRequest(
            @NotBlank(message = "Vui lòng nhập mật khẩu hiện tại")
            String currentPassword,

            @NotBlank(message = "Vui lòng nhập mật khẩu mới")
            @Pattern(regexp = ValidationRules.PASSWORD_REGEX, message = ValidationRules.PASSWORD_MESSAGE)
            String newPassword
    ) {}

    public record ForgotPasswordRequest(
            @NotBlank(message = "Vui lòng nhập Email đã đăng ký")
            @Email(message = "Email không đúng định dạng")
            String email
    ) {}

    public record ResetPasswordRequest(
            @NotBlank(message = "Vui lòng nhập Email")
            @Email(message = "Email không đúng định dạng")
            String email,

            @NotBlank(message = "Vui lòng nhập mã OTP gồm 6 chữ số")
            @Pattern(regexp = "^\\d{6}$", message = "Mã OTP phải gồm đúng 6 chữ số")
            String otp,

            @NotBlank(message = "Vui lòng nhập mật khẩu mới")
            @Pattern(regexp = ValidationRules.PASSWORD_REGEX, message = ValidationRules.PASSWORD_MESSAGE)
            String newPassword
    ) {}

    public record ForgotPasswordResponse(
            String message,
            String email,
            int expiresInMinutes
    ) {}

    public record UserDto(
            String id,
            String email,
            String phone,
            String fullName,
            String role,
            String accountStatus,
            boolean isSuperAdmin,
            Set<String> permissions,
            boolean mustChangePassword,
            String assignedHubId,
            String managedRegion,
            String customerTier
    ) {
        public UserDto(
                String id,
                String email,
                String phone,
                String fullName,
                String role,
                String accountStatus,
                boolean isSuperAdmin,
                Set<String> permissions,
                boolean mustChangePassword,
                String assignedHubId,
                String managedRegion
        ) {
            this(id, email, phone, fullName, role, accountStatus, isSuperAdmin, permissions,
                    mustChangePassword, assignedHubId, managedRegion, null);
        }
    }

    public record AuthResponse(
            String token,
            String message,
            UserDto user
    ) {}
}
