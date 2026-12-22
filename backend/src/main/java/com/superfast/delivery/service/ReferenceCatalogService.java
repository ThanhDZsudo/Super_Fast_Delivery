package com.superfast.delivery.service;

import com.superfast.delivery.config.CacheConfig;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.PricingRuleEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.SurchargeConfigEntity;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.PricingRuleRepository;
import com.superfast.delivery.repository.ProvinceRepository;
import com.superfast.delivery.repository.SurchargeConfigRepository;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Optional;

/**
 * Serves rarely changing master reference datasets straight from JVM RAM (L1 Caffeine).
 */
@Service
public class ReferenceCatalogService {

    private final ProvinceRepository provinceRepository;
    private final HubRepository hubRepository;
    private final PricingRuleRepository pricingRuleRepository;
    private final SurchargeConfigRepository surchargeConfigRepository;

    public ReferenceCatalogService(
            ProvinceRepository provinceRepository,
            HubRepository hubRepository,
            PricingRuleRepository pricingRuleRepository,
            SurchargeConfigRepository surchargeConfigRepository) {
        this.provinceRepository = provinceRepository;
        this.hubRepository = hubRepository;
        this.pricingRuleRepository = pricingRuleRepository;
        this.surchargeConfigRepository = surchargeConfigRepository;
    }

    @Cacheable(CacheConfig.CACHE_PROVINCES_RAM)
    public List<ProvinceEntity> getAllProvinces() {
        return provinceRepository.findAll();
    }

    @Cacheable(CacheConfig.CACHE_HUBS_RAM)
    public List<HubEntity> getAllHubs() {
        return hubRepository.findAll();
    }

    @Cacheable(CacheConfig.CACHE_PRICING_RAM)
    public List<PricingRuleEntity> getAllPricingRules() {
        return pricingRuleRepository.findAll();
    }

    @Cacheable(CacheConfig.CACHE_SURCHARGES_RAM)
    public List<SurchargeConfigEntity> getAllSurcharges() {
        return surchargeConfigRepository.findAll();
    }

    public Optional<ProvinceEntity> findProvinceInRam(String provinceId) {
        if (provinceId == null) return Optional.empty();
        String target = provinceId.trim();
        return getAllProvinces().stream()
                .filter(p -> p.getId().equals(target))
                .findFirst();
    }

    @CacheEvict(
            cacheNames = {
                    CacheConfig.CACHE_PROVINCES_RAM,
                    CacheConfig.CACHE_HUBS_RAM,
                    CacheConfig.CACHE_PRICING_RAM,
                    CacheConfig.CACHE_SURCHARGES_RAM
            },
            allEntries = true
    )
    public void evictAllReferenceCaches() {
        // Handled by @CacheEvict
    }
}
