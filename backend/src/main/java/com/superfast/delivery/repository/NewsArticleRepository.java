package com.superfast.delivery.repository;

import com.superfast.delivery.entity.NewsArticleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface NewsArticleRepository extends JpaRepository<NewsArticleEntity, String> {
    List<NewsArticleEntity> findAllByActiveTrueOrderByFeaturedDescCreatedAtDesc();
    List<NewsArticleEntity> findAllByOrderByFeaturedDescCreatedAtDesc();
    Optional<NewsArticleEntity> findBySlugAndActiveTrue(String slug);
    boolean existsBySlugIgnoreCase(String slug);
}
