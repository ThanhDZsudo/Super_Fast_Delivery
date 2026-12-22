package com.superfast.delivery.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class CmsDtos {

    public record HeroBannerRequest(
            @NotBlank(message = "Tiêu đề banner không được để trống")
            @Size(max = 180, message = "Tiêu đề tối đa 180 ký tự")
            String title,

            @NotBlank(message = "Mô tả banner không được để trống")
            @Size(max = 400, message = "Mô tả tối đa 400 ký tự")
            String subtitle,

            @NotBlank(message = "Vui lòng chọn hoặc tải ảnh banner")
            @Size(max = 3_500_000, message = "Ảnh tải lên vượt quá dung lượng cho phép (~2.5MB)")
            String imageUrl,

            @NotBlank(message = "Nhãn dịp sử dụng không được để trống")
            @Size(max = 80, message = "Nhãn dịp tối đa 80 ký tự")
            String occasionTag,

            @NotBlank(message = "Nhãn nút hành động chính không được để trống")
            @Size(max = 80, message = "Nhãn nút chính tối đa 80 ký tự")
            String ctaLabel,

            @NotBlank(message = "Đường dẫn nút hành động chính không được để trống")
            @Size(max = 160, message = "Đường dẫn tối đa 160 ký tự")
            String ctaLink,

            @Size(max = 80, message = "Nhãn nút phụ tối đa 80 ký tự")
            String secondaryCtaLabel,

            @Size(max = 160, message = "Đường dẫn phụ tối đa 160 ký tự")
            String secondaryCtaLink,

            @Min(value = 1, message = "Thứ tự hiển thị tối thiểu từ 1")
            @Max(value = 999, message = "Thứ tự hiển thị tối đa 999")
            int displayOrder,

            boolean active
    ) {}

    public record NewsArticleRequest(
            @NotBlank(message = "Tiêu đề bài viết không được để trống")
            @Size(max = 220, message = "Tiêu đề tối đa 220 ký tự")
            String title,

            @Size(max = 160, message = "Slug tối đa 160 ký tự")
            String slug,

            @NotBlank(message = "Tóm tắt bài viết không được để trống")
            @Size(max = 500, message = "Tóm tắt tối đa 500 ký tự")
            String summary,

            @NotBlank(message = "Nội dung chi tiết không được để trống")
            String content,

            @NotBlank(message = "Ảnh thu nhỏ bài viết không được để trống")
            @Size(max = 3_500_000, message = "Ảnh tải lên vượt quá dung lượng cho phép (~2.5MB)")
            String thumbnailUrl,

            @NotBlank(message = "Chuyên mục không được để trống")
            @Size(max = 64, message = "Chuyên mục tối đa 64 ký tự")
            String category,

            @Size(max = 32, message = "Ngày đăng tối đa 32 ký tự")
            String publishedDate,

            boolean featured,
            boolean active
    ) {}
}
