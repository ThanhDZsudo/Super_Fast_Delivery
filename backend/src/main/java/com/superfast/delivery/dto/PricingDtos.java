package com.superfast.delivery.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public final class PricingDtos {
    private PricingDtos() {}

    public record UpsertPricingRuleRequest(
            @NotBlank(message = "Mã quy tắc không được để trống")
            @Size(min = 3, max = 32, message = "Mã quy tắc từ 3 đến 32 ký tự")
            String code,

            @NotBlank(message = "Vui lòng chọn chiến lược giá")
            String pricingModel,

            @NotBlank(message = "Vui lòng chọn vùng cước")
            String zoneType,

            @NotBlank(message = "Vui lòng chọn phương tiện")
            String vehicleType,

            @DecimalMin(value = "0", message = "Đơn vị bắt đầu (min) phải >= 0")
            double minUnit,

            @DecimalMin(value = "0.1", message = "Đơn vị kết thúc (max) phải > 0")
            double maxUnit,

            @NotNull(message = "Vui lòng nhập giá nền")
            @DecimalMin(value = "1000", message = "Giá nền tối thiểu 1.000 VNĐ")
            @DecimalMax(value = "500000000", message = "Giá nền vượt giới hạn cho phép")
            BigDecimal basePrice,

            @DecimalMin(value = "0.1", message = "Bước nhảy phải >= 0.1")
            double stepUnit,

            @NotNull(message = "Vui lòng nhập giá bước / phụ trội tuyến")
            @DecimalMin(value = "0", message = "Giá bước không được âm")
            @DecimalMax(value = "100000000", message = "Giá bước vượt giới hạn cho phép")
            BigDecimal stepPrice,

            @Min(value = 1000, message = "Hệ số quy đổi thể tích tối thiểu 1000")
            @Max(value = 10000, message = "Hệ số quy đổi thể tích tối đa 10000")
            int volumetricDivisor,

            Boolean active
    ) {}

    public record UpdateSurchargeRequest(
            @DecimalMin(value = "0", message = "Giá trị phụ phí không được âm")
            @DecimalMax(value = "100000000", message = "Giá trị phụ phí vượt giới hạn")
            double configValue,

            @DecimalMin(value = "0", message = "Phí tối thiểu không được âm")
            BigDecimal minFee
    ) {}
}
