package com.superfast.delivery.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

public final class AdminDtos {
    private AdminDtos() {}

    public record CreateSubAdminRequest(
            @NotBlank(message = "Vui lòng nhập họ và tên")
            @Size(min = 2, max = 120, message = "Họ và tên phải từ 2 đến 120 ký tự")
            String fullName,

            @NotBlank(message = "Vui lòng nhập email")
            @Email(message = "Email không đúng định dạng")
            String email,

            @NotBlank(message = "Vui lòng nhập số điện thoại")
            @Pattern(regexp = ValidationRules.VN_PHONE_REGEX, message = ValidationRules.VN_PHONE_MESSAGE)
            String phone,

            @NotBlank(message = "Vui lòng nhập mật khẩu tạm thời")
            @Pattern(regexp = ValidationRules.PASSWORD_REGEX, message = ValidationRules.PASSWORD_MESSAGE)
            String password,

            @NotEmpty(message = "Vui lòng chọn ít nhất 1 quyền cho Admin phụ")
            List<String> permissions,

            @Pattern(regexp = "^(ALL|NORTH|CENTRAL|SOUTH)$", message = "Miền quản lý phải là ALL, NORTH, CENTRAL hoặc SOUTH")
            String managedRegion,

            String assignedHubId
    ) {}

    public record UpdateSubAdminRequest(
            @NotEmpty(message = "Danh sách quyền không được để trống")
            List<String> permissions,

            @Pattern(regexp = "^(ALL|NORTH|CENTRAL|SOUTH)$", message = "Miền quản lý phải là ALL, NORTH, CENTRAL hoặc SOUTH")
            String managedRegion,

            String assignedHubId,

            @Pattern(regexp = "^(ACTIVE|LOCKED)$", message = "Trạng thái phải là ACTIVE hoặc LOCKED")
            String accountStatus
    ) {}

    public record CreateInternalAccountRequest(
            @NotBlank(message = "Vui lòng chọn vai trò nội bộ")
            @Pattern(regexp = "^(DRIVER|OPERATIONS_STAFF)$", message = "Chỉ được cấp tài khoản DRIVER hoặc OPERATIONS_STAFF")
            String role,

            @NotBlank(message = "Vui lòng nhập họ và tên")
            @Size(min = 2, max = 120, message = "Họ và tên phải từ 2 đến 120 ký tự")
            String fullName,

            @NotBlank(message = "Vui lòng nhập email")
            @Email(message = "Email không đúng định dạng")
            String email,

            @NotBlank(message = "Vui lòng nhập số điện thoại")
            @Pattern(regexp = ValidationRules.VN_PHONE_REGEX, message = ValidationRules.VN_PHONE_MESSAGE)
            String phone,

            @NotBlank(message = "Vui lòng nhập mật khẩu khởi tạo")
            @Pattern(regexp = ValidationRules.PASSWORD_REGEX, message = ValidationRules.PASSWORD_MESSAGE)
            String password,

            String homeProvinceId,
            String assignedHubId,
            String vehicleType,
            String plateNumber,
            String licenseNumber,
            @Positive(message = "Tải trọng tối đa phải lớn hơn 0")
            Double maxWeightKg,
            @Positive(message = "Thể tích phải lớn hơn 0")
            Double maxVolumeCbm
    ) {}

    public record GovernanceReasonRequest(
            @Size(max = 255, message = "Lý do tối đa 255 ký tự")
            String reason
    ) {}

    public record CustomerSummaryDto(
            String id,
            String email,
            String phone,
            String fullName,
            String accountStatus,
            String rejectionReason,
            String tier,
            String companyName,
            String taxCode,
            double discountRate,
            BigDecimal creditLimit,
            BigDecimal currentDebt,
            String bankName,
            String bankAccountNumber,
            long orderCount
    ) {}
}
