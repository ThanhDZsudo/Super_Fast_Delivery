package com.superfast.delivery.service;

import com.superfast.delivery.config.CacheConfig;
import com.superfast.delivery.dto.CmsDtos;
import com.superfast.delivery.entity.HeroBannerEntity;
import com.superfast.delivery.entity.NewsArticleEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.HeroBannerRepository;
import com.superfast.delivery.repository.NewsArticleRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.UUID;

@Service
public class HomepageContentService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final HeroBannerRepository bannerRepository;
    private final NewsArticleRepository newsRepository;
    private final AuditService auditService;

    public HomepageContentService(
            HeroBannerRepository bannerRepository,
            NewsArticleRepository newsRepository,
            AuditService auditService) {
        this.bannerRepository = bannerRepository;
        this.newsRepository = newsRepository;
        this.auditService = auditService;
    }

    @Cacheable(value = CacheConfig.CACHE_BANNERS_RAM, unless = "#result.isEmpty()")
    public List<HeroBannerEntity> getActiveBanners() {
        return bannerRepository.findAllByActiveTrueOrderByDisplayOrderAscCreatedAtAsc();
    }

    @Cacheable(value = CacheConfig.CACHE_NEWS_RAM, unless = "#result.isEmpty()")
    public List<NewsArticleEntity> getActiveNews() {
        return newsRepository.findAllByActiveTrueOrderByFeaturedDescCreatedAtDesc();
    }

    public NewsArticleEntity getPublishedNewsBySlug(String slug) {
        return getActiveNews().stream()
                .filter(n -> n.getSlug().equalsIgnoreCase(slug))
                .findFirst()
                .or(() -> newsRepository.findBySlugAndActiveTrue(slug))
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy bài viết: " + slug));
    }

    public List<HeroBannerEntity> listAllBannersAdmin() {
        return bannerRepository.findAllByOrderByActiveDescDisplayOrderAscUpdatedAtDesc();
    }

    public List<NewsArticleEntity> listAllNewsAdmin() {
        return newsRepository.findAllByOrderByFeaturedDescCreatedAtDesc();
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_BANNERS_RAM, allEntries = true)
    public HeroBannerEntity createBanner(UserPrincipal actor, CmsDtos.HeroBannerRequest req) {
        HeroBannerEntity b = new HeroBannerEntity();
        b.setId("bnr-" + UUID.randomUUID().toString().substring(0, 8));
        applyBannerFields(b, req, actor);
        b.setCreatedAt(Instant.now());
        HeroBannerEntity saved = bannerRepository.save(b);
        auditService.record(
                actor.getFullName(),
                actorRole(actor),
                "CREATE_HERO_BANNER",
                "hero_banners #" + saved.getId(),
                "Thêm banner \"" + saved.getTitle() + "\" (Dịp: " + saved.getOccasionTag() + ", active=" + saved.isActive() + ")",
                "PRICING"
        );
        return saved;
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_BANNERS_RAM, allEntries = true)
    public HeroBannerEntity updateBanner(UserPrincipal actor, String id, CmsDtos.HeroBannerRequest req) {
        HeroBannerEntity b = bannerRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy banner: " + id));
        applyBannerFields(b, req, actor);
        HeroBannerEntity saved = bannerRepository.save(b);
        auditService.record(
                actor.getFullName(),
                actorRole(actor),
                "UPDATE_HERO_BANNER",
                "hero_banners #" + saved.getId(),
                "Cập nhật banner \"" + saved.getTitle() + "\" (Dịp: " + saved.getOccasionTag() + ", active=" + saved.isActive() + ")",
                "PRICING"
        );
        return saved;
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_BANNERS_RAM, allEntries = true)
    public HeroBannerEntity toggleBanner(UserPrincipal actor, String id) {
        HeroBannerEntity b = bannerRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy banner: " + id));
        b.setActive(!b.isActive());
        b.setUpdatedBy(actor.getFullName());
        b.setUpdatedAt(Instant.now());
        HeroBannerEntity saved = bannerRepository.save(b);
        auditService.record(
                actor.getFullName(),
                actorRole(actor),
                saved.isActive() ? "ACTIVATE_HERO_BANNER" : "ARCHIVE_HERO_BANNER",
                "hero_banners #" + saved.getId(),
                (saved.isActive() ? "Kích hoạt lại banner \"" : "Lưu kho banner để tái sử dụng \"")
                        + saved.getTitle() + "\" (Dịp: " + saved.getOccasionTag() + ")",
                "PRICING"
        );
        return saved;
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_BANNERS_RAM, allEntries = true)
    public void deleteBanner(UserPrincipal actor, String id) {
        HeroBannerEntity b = bannerRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy banner: " + id));
        bannerRepository.delete(b);
        auditService.record(
                actor.getFullName(),
                actorRole(actor),
                "DELETE_HERO_BANNER",
                "hero_banners #" + id,
                "Xóa vĩnh viễn banner \"" + b.getTitle() + "\"",
                "PRICING"
        );
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_NEWS_RAM, allEntries = true)
    public NewsArticleEntity createNews(UserPrincipal actor, CmsDtos.NewsArticleRequest req) {
        NewsArticleEntity n = new NewsArticleEntity();
        n.setId("news-" + UUID.randomUUID().toString().substring(0, 8));
        String baseSlug = slugify(req.slug() != null && !req.slug().isBlank() ? req.slug() : req.title());
        String candidateSlug = baseSlug;
        int suffix = 2;
        while (newsRepository.existsBySlugIgnoreCase(candidateSlug)) {
            candidateSlug = baseSlug + "-" + suffix++;
        }
        n.setSlug(candidateSlug);
        applyNewsFields(n, req);
        n.setCreatedAt(Instant.now());
        NewsArticleEntity saved = newsRepository.save(n);
        auditService.record(
                actor.getFullName(),
                actorRole(actor),
                "CREATE_NEWS_ARTICLE",
                "news_articles #" + saved.getId(),
                "Đăng bài viết \"" + saved.getTitle() + "\" (" + saved.getCategory() + ")",
                "PRICING"
        );
        return saved;
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_NEWS_RAM, allEntries = true)
    public NewsArticleEntity updateNews(UserPrincipal actor, String id, CmsDtos.NewsArticleRequest req) {
        NewsArticleEntity n = newsRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy bài viết: " + id));
        applyNewsFields(n, req);
        NewsArticleEntity saved = newsRepository.save(n);
        auditService.record(
                actor.getFullName(),
                actorRole(actor),
                "UPDATE_NEWS_ARTICLE",
                "news_articles #" + saved.getId(),
                "Cập nhật bài viết \"" + saved.getTitle() + "\" (active=" + saved.isActive() + ")",
                "PRICING"
        );
        return saved;
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_NEWS_RAM, allEntries = true)
    public NewsArticleEntity toggleNews(UserPrincipal actor, String id) {
        NewsArticleEntity n = newsRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy bài viết: " + id));
        n.setActive(!n.isActive());
        n.setUpdatedAt(Instant.now());
        NewsArticleEntity saved = newsRepository.save(n);
        auditService.record(
                actor.getFullName(),
                actorRole(actor),
                "TOGGLE_NEWS_ARTICLE",
                "news_articles #" + saved.getId(),
                "Chuyển trạng thái hiển thị bài viết \"" + saved.getTitle() + "\" -> " + saved.isActive(),
                "PRICING"
        );
        return saved;
    }

    @Transactional
    @CacheEvict(cacheNames = CacheConfig.CACHE_NEWS_RAM, allEntries = true)
    public void deleteNews(UserPrincipal actor, String id) {
        NewsArticleEntity n = newsRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy bài viết: " + id));
        newsRepository.delete(n);
        auditService.record(
                actor.getFullName(),
                actorRole(actor),
                "DELETE_NEWS_ARTICLE",
                "news_articles #" + id,
                "Xóa bài viết \"" + n.getTitle() + "\"",
                "PRICING"
        );
    }

    @CacheEvict(cacheNames = {CacheConfig.CACHE_BANNERS_RAM, CacheConfig.CACHE_NEWS_RAM}, allEntries = true)
    public void evictAllCmsCaches() {
        // Handled by @CacheEvict
    }

    private void applyBannerFields(HeroBannerEntity b, CmsDtos.HeroBannerRequest req, UserPrincipal actor) {
        b.setTitle(req.title().trim());
        b.setSubtitle(req.subtitle().trim());
        b.setImageUrl(req.imageUrl().trim());
        b.setOccasionTag(req.occasionTag().trim());
        b.setCtaLabel(req.ctaLabel().trim());
        b.setCtaLink(req.ctaLink().trim());
        b.setSecondaryCtaLabel(req.secondaryCtaLabel() != null && !req.secondaryCtaLabel().isBlank()
                ? req.secondaryCtaLabel().trim() : null);
        b.setSecondaryCtaLink(req.secondaryCtaLink() != null && !req.secondaryCtaLink().isBlank()
                ? req.secondaryCtaLink().trim() : null);
        b.setDisplayOrder(req.displayOrder());
        b.setActive(req.active());
        b.setUpdatedBy(actor.getFullName());
        b.setUpdatedAt(Instant.now());
    }

    private void applyNewsFields(NewsArticleEntity n, CmsDtos.NewsArticleRequest req) {
        n.setTitle(req.title().trim());
        n.setSummary(req.summary().trim());
        n.setContent(req.content().trim());
        n.setThumbnailUrl(req.thumbnailUrl().trim());
        n.setCategory(req.category().trim());
        String pubDate = req.publishedDate() != null && !req.publishedDate().isBlank()
                ? req.publishedDate().trim()
                : ZonedDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).format(DATE_FMT);
        n.setPublishedDate(pubDate);
        n.setFeatured(req.featured());
        n.setActive(req.active());
        n.setUpdatedAt(Instant.now());
    }

    private static String actorRole(UserPrincipal actor) {
        return actor.isSuperAdmin() ? "SUPER_ADMIN" : actor.getRole();
    }

    private static String slugify(String input) {
        String norm = Normalizer.normalize(input == null ? "bai-viet" : input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'd')
                .toLowerCase()
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return norm.isBlank() ? "tin-tuc-sfd" : (norm.length() > 120 ? norm.substring(0, 120) : norm);
    }
}
