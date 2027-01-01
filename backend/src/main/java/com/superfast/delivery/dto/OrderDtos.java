package com.superfast.delivery.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

public final class OrderDtos {
    private OrderDtos() {}

    public record CreateOrderRequest(
            @NotBlank(message = "Vui lòng chọn Tỉnh/TP gửi")
            String originProvinceId,

            @NotBlank(message = "Vui lòng chọn Tỉnh/TP nhận")
            String destProvinceId,

            @NotBlank(message = "Vui lòng nhập tên người gửi")
            @Size(min = 2, max = 120, message = "Tên người gửi từ 2 đến 120 ký tự")
            String senderName,

            @NotBlank(message = "Vui lòng nhập SĐT người gửi")
            @Pattern(regexp = ValidationRules.VN_PHONE_REGEX, message = ValidationRules.VN_PHONE_MESSAGE)
            String senderPhone,

            @NotBlank(message = "Vui lòng nhập địa chỉ lấy hàng")
            @Size(min = 5, max = 255, message = "Địa chỉ lấy hàng tối thiểu 5 ký tự")
            String senderAddress,

            @NotBlank(message = "Vui lòng nhập tên người nhận")
            @Size(min = 2, max = 120, message = "Tên người nhận từ 2 đến 120 ký tự")
            String receiverName,

            @NotBlank(message = "Vui lòng nhập SĐT người nhận")
            @Pattern(regexp = ValidationRules.VN_PHONE_REGEX, message = ValidationRules.VN_PHONE_MESSAGE)
            String receiverPhone,

            @NotBlank(message = "Vui lòng nhập địa chỉ giao hàng")
            @Size(min = 5, max = 255, message = "Địa chỉ giao hàng tối thiểu 5 ký tự")
            String receiverAddress,

            @DecimalMin(value = "1", message = "Chiều dài tối thiểu 1 cm")
            @DecimalMax(value = "1200", message = "Chiều dài tối đa 1200 cm")
            double lengthCm,

            @DecimalMin(value = "1", message = "Chiều rộng tối thiểu 1 cm")
            @DecimalMax(value = "400", message = "Chiều rộng tối đa 400 cm")
            double widthCm,

            @DecimalMin(value = "1", message = "Chiều cao tối thiểu 1 cm")
            @DecimalMax(value = "400", message = "Chiều cao tối đa 400 cm")
            double heightCm,

            @DecimalMin(value = "0.1", message = "Khối lượng tối thiểu 0.1 kg")
            @DecimalMax(value = "30000", message = "Khối lượng tối đa 30.000 kg")
            double actualWeightKg,

            @NotBlank(message = "Vui lòng chọn loại hàng")
            String cargoType,

            @NotBlank(message = "Vui lòng chọn gói tốc độ")
            String serviceSpeed,

            @NotBlank(message = "Vui lòng chọn phương thức giao nhận")
            String deliveryModel,

            @NotBlank(message = "Vui lòng chọn người trả cước")
            String feePayer,

            @NotBlank(message = "Vui lòng chọn phương tiện đường bộ")
            String vehicleType,

            @NotBlank(message = "Vui lòng chọn chiến lược giá")
            String pricingModel,

            @DecimalMin(value = "0", message = "Giá trị khai báo không được âm")
            BigDecimal declaredValue,

            @DecimalMin(value = "0", message = "Tiền thu hộ COD không được âm")
            @DecimalMax(value = "100000000", message = "Tiền thu hộ COD tối đa 100.000.000 VNĐ")
            BigDecimal codAmount,

            @Pattern(regexp = "^$|^SFD-\\d{4}-\\d{4,6}$", message = "Mã vận đơn không đúng định dạng SFD-XXXX-XXXXX")
            String waybillCode,

            @DecimalMin(value = "0.1", message = "Khoảng cách giao hàng tối thiểu 0.1 km")
            @DecimalMax(value = "5000", message = "Khoảng cách giao hàng tối đa 5.000 km")
            Double deliveryDistanceKm
    ) {}

    public record BulkImportOrdersRequest(
            @NotEmpty(message = "Danh sách đơn import không được rỗng")
            @Size(max = 500, message = "Mỗi lượt import tối đa 500 vận đơn")
            List<@Valid CreateOrderRequest> orders
    ) {}

    public record UpdateReceiverRequest(
            @NotBlank(message = "Vui lòng nhập tên người nhận")
            @Size(min = 2, max = 120, message = "Tên người nhận từ 2 đến 120 ký tự")
            String receiverName,

            @NotBlank(message = "Vui lòng nhập SĐT người nhận")
            @Pattern(regexp = ValidationRules.VN_PHONE_REGEX, message = ValidationRules.VN_PHONE_MESSAGE)
            String receiverPhone,

            @NotBlank(message = "Vui lòng nhập địa chỉ giao hàng")
            @Size(min = 5, max = 255, message = "Địa chỉ giao hàng tối thiểu 5 ký tự")
            String receiverAddress
    ) {}
}
