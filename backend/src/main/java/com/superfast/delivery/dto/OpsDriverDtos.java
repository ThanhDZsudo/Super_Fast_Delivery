package com.superfast.delivery.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class OpsDriverDtos {
    private OpsDriverDtos() {}

    public record AvailabilityRequest(boolean available) {}

    public record SelectRouteRequest(
            @NotBlank(message = "Vui lòng chọn tên tuyến đường")
            @Size(min = 2, max = 160, message = "Tên tuyến đường từ 2 đến 160 ký tự")
            String selectedRouteName,

            @DecimalMin(value = "0.1", message = "Khoảng cách phải lớn hơn 0")
            double selectedDistanceKm,

            @Min(value = 1, message = "Thời gian dự kiến phải >= 1 phút")
            int selectedEtaMinutes
    ) {}

    public record DriverFailRequest(
            @NotBlank(message = "Vui lòng nhập lý do giao thất bại")
            @Size(min = 3, max = 255, message = "Lý do từ 3 đến 255 ký tự")
            String reason
    ) {}

    public record OpsScanRequest(
            @NotBlank(message = "Vui lòng nhập hoặc quét mã vận đơn")
            @Size(min = 4, max = 40, message = "Mã vận đơn không hợp lệ")
            String waybillCode,

            @NotBlank(message = "Vui lòng chọn chế độ quét")
            @Pattern(regexp = "^(INBOUND|OUTBOUND)$", message = "Chế độ quét phải là INBOUND hoặc OUTBOUND")
            String mode
    ) {}

    public record CreateManifestRequest(
            @NotBlank(message = "Vui lòng chọn Kho xuất phát")
            String originHubId,

            @NotBlank(message = "Vui lòng chọn Kho đích")
            String destHubId,

            @NotBlank(message = "Vui lòng chọn Tài xế phụ trách")
            String driverId,

            @NotEmpty(message = "Vui lòng chọn ít nhất 1 vận đơn vào Bảng kê")
            List<String> orderIds
    ) {}
}
