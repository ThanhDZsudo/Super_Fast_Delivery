package com.superfast.delivery.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class CustomerPortalDtos {
    private CustomerPortalDtos() {}

    public record UpsertSavedAddressRequest(
            @NotBlank(message = "Vui lòng nhập nhãn gợi nhớ (VD: Kho HN)")
            @Size(min = 2, max = 120, message = "Nhãn địa chỉ từ 2 đến 120 ký tự")
            String label,

            @NotBlank(message = "Vui lòng nhập tên người liên hệ")
            @Size(min = 2, max = 120, message = "Tên liên hệ từ 2 đến 120 ký tự")
            String contactName,

            @NotBlank(message = "Vui lòng nhập số điện thoại")
            @Pattern(regexp = ValidationRules.VN_PHONE_REGEX, message = ValidationRules.VN_PHONE_MESSAGE)
            String phone,

            @NotBlank(message = "Vui lòng chọn Tỉnh/Thành phố")
            String provinceId,

            @NotBlank(message = "Vui lòng nhập Phường/Xã/Thị xã")
            @Size(min = 2, max = 120, message = "Phường/Xã tối thiểu 2 ký tự")
            String ward,

            @NotBlank(message = "Vui lòng nhập địa chỉ chi tiết")
            @Size(min = 5, max = 255, message = "Địa chỉ chi tiết từ 5 đến 255 ký tự")
            String streetAddress,

            @DecimalMin(value = "-90", message = "Vĩ độ không hợp lệ")
            @DecimalMax(value = "90", message = "Vĩ độ không hợp lệ")
            Double lat,

            @DecimalMin(value = "-180", message = "Kinh độ không hợp lệ")
            @DecimalMax(value = "180", message = "Kinh độ không hợp lệ")
            Double lng,

            boolean defaultAddress
    ) {}

    public record PayInvoiceRequest(
            @NotBlank(message = "Vui lòng chọn cổng thanh toán")
            @Pattern(regexp = "^(VNPAY|MOMO)$", message = "Cổng thanh toán hỗ trợ VNPAY hoặc MOMO")
            String gateway
    ) {}
}
