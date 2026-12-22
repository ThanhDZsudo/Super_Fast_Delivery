package com.superfast.delivery.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.Map;

public final class AiDtos {
    private AiDtos() {}

    public record AiConfigStatusDto(
            String provider,
            String modelName,
            boolean hasApiKey,
            String maskedApiKey,
            boolean chatbotEnabled,
            boolean mcpEnabled,
            String updatedBy,
            String updatedAt
    ) {}

    public record UpdateAiConfigRequest(
            @NotBlank(message = "Vui lòng chọn model AI")
            @Size(max = 80, message = "Tên model tối đa 80 ký tự")
            String modelName,

            @Size(max = 256, message = "API key tối đa 256 ký tự")
            String apiKey,

            boolean clearApiKey,
            boolean chatbotEnabled,
            boolean mcpEnabled
    ) {}

    public record AiChatTurn(
            String role,
            String content
    ) {}

    public record AiChatRequest(
            @NotBlank(message = "Vui lòng nhập nội dung câu hỏi cho trợ lý AI")
            @Size(max = 2000, message = "Tin nhắn tối đa 2000 ký tự")
            String message,

            List<AiChatTurn> history,

            @Size(max = 80, message = "Mã phiên chat tối đa 80 ký tự")
            String sessionId
    ) {}

    public record AiChatMessageDto(
            String id,
            String role,
            String content,
            String engineUsed,
            List<String> toolsInvoked,
            Map<String, Object> extractedOrder,
            String createdAt
    ) {}

    public record AiChatResponse(
            String reply,
            String engineUsed,
            List<String> toolsInvoked,
            Map<String, Object> extractedOrder,
            List<String> suggestions
    ) {}

    public record ParseOrderRequest(
            @NotBlank(message = "Vui lòng dán nội dung tin nhắn đặt hàng")
            @Size(min = 5, max = 2000, message = "Nội dung phân tích từ 5 đến 2000 ký tự")
            String text
    ) {}
}
