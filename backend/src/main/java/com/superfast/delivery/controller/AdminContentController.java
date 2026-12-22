package com.superfast.delivery.controller;

import com.superfast.delivery.dto.CmsDtos;
import com.superfast.delivery.entity.HeroBannerEntity;
import com.superfast.delivery.entity.NewsArticleEntity;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.HomepageContentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/admin/cms")
@PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
public class AdminContentController {

    private final HomepageContentService contentService;

    public AdminContentController(HomepageContentService contentService) {
        this.contentService = contentService;
    }

    @GetMapping("/banners")
    public ResponseEntity<List<HeroBannerEntity>> listAllBanners() {
        return ResponseEntity.ok(contentService.listAllBannersAdmin());
    }

    @PostMapping("/banners")
    public ResponseEntity<HeroBannerEntity> createBanner(
            @AuthenticationPrincipal UserPrincipal actor,
            @Valid @RequestBody CmsDtos.HeroBannerRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(contentService.createBanner(actor, req));
    }

    @PutMapping("/banners/{id}")
    public ResponseEntity<HeroBannerEntity> updateBanner(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id,
            @Valid @RequestBody CmsDtos.HeroBannerRequest req) {
        return ResponseEntity.ok(contentService.updateBanner(actor, id, req));
    }

    @PatchMapping("/banners/{id}/toggle")
    public ResponseEntity<HeroBannerEntity> toggleBanner(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id) {
        return ResponseEntity.ok(contentService.toggleBanner(actor, id));
    }

    @DeleteMapping("/banners/{id}")
    public ResponseEntity<Map<String, String>> deleteBanner(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id) {
        contentService.deleteBanner(actor, id);
        return ResponseEntity.ok(Map.of("message", "Đã xóa banner khỏi hệ thống"));
    }

    @GetMapping("/news")
    public ResponseEntity<List<NewsArticleEntity>> listAllNews() {
        return ResponseEntity.ok(contentService.listAllNewsAdmin());
    }

    @PostMapping("/news")
    public ResponseEntity<NewsArticleEntity> createNews(
            @AuthenticationPrincipal UserPrincipal actor,
            @Valid @RequestBody CmsDtos.NewsArticleRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(contentService.createNews(actor, req));
    }

    @PutMapping("/news/{id}")
    public ResponseEntity<NewsArticleEntity> updateNews(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id,
            @Valid @RequestBody CmsDtos.NewsArticleRequest req) {
        return ResponseEntity.ok(contentService.updateNews(actor, id, req));
    }

    @PatchMapping("/news/{id}/toggle")
    public ResponseEntity<NewsArticleEntity> toggleNews(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id) {
        return ResponseEntity.ok(contentService.toggleNews(actor, id));
    }

    @DeleteMapping("/news/{id}")
    public ResponseEntity<Map<String, String>> deleteNews(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id) {
        contentService.deleteNews(actor, id);
        return ResponseEntity.ok(Map.of("message", "Đã xóa bài viết khỏi hệ thống"));
    }
}
