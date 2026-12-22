package com.superfast.delivery.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;

/**
 * L1 In-Memory RAM Cache (Caffeine) for static & low-churn logistics master data:
 * 63 Provinces, 139+ Hubs, Pricing Rules, Surcharge Configs, and AI Runtime Config.
 */
@Configuration
@EnableCaching
public class CacheConfig {

    public static final String CACHE_PROVINCES_RAM = "provinces_ram";
    public static final String CACHE_HUBS_RAM = "hubs_ram";
    public static final String CACHE_PRICING_RAM = "pricing_rules_ram";
    public static final String CACHE_SURCHARGES_RAM = "surcharges_ram";
    public static final String CACHE_AI_CONFIG_RAM = "ai_config_ram";
    public static final String CACHE_BANNERS_RAM = "hero_banners_ram";
    public static final String CACHE_NEWS_RAM = "news_articles_ram";

    @Bean
    public CacheManager cacheManager() {
        CaffeineCacheManager manager = new CaffeineCacheManager(
                CACHE_PROVINCES_RAM,
                CACHE_HUBS_RAM,
                CACHE_PRICING_RAM,
                CACHE_SURCHARGES_RAM,
                CACHE_AI_CONFIG_RAM,
                CACHE_BANNERS_RAM,
                CACHE_NEWS_RAM
        );
        manager.setCaffeine(Caffeine.newBuilder()
                .maximumSize(1000)
                .expireAfterWrite(Duration.ofHours(12))
                .recordStats());
        return manager;
    }
}
