package com.superfast.delivery.dto;

import jakarta.validation.constraints.NotBlank;

public final class B2b2cDtos {
    private B2b2cDtos() {
    }

    public record OriginApproveRequest(String driver1Id) {
    }

    public record OriginInspectRequest(
            boolean passed,
            String stampCode,
            String note
    ) {
    }

    public record OriginDispatchDestRequest(
            @NotBlank(message = "Vui lòng chọn Kho đích nhận hàng")
            String destHubId,
            String driver2Id
    ) {
    }

    public record DestInspectRequest(
            @NotBlank(message = "Vui lòng nhập hoặc quét mã tem dán trên kiện hàng")
            String scannedStampCode,
            boolean conditionOk,
            String note
    ) {
    }

    public record PublishLastMileRequest(String driver3Id) {
    }

    public record DeliverRequest(
            String podNote,
            boolean codCollected,
            Double lat,
            Double lng
    ) {
    }
}
