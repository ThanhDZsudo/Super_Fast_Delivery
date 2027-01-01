package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.stats.CacheStats;
import com.superfast.delivery.config.CacheConfig;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.CacheManager;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;

/**
 * L2 Distributed Redis Cache for high-churn operational datasets:
 * Waybill Tracking, Customer Orders, Admin Customer Summaries, and Ops KPI Snapshots.
 * Gracefully falls back to a bounded TTL in-memory store when Redis is offline locally.
 */
@Service
public class DynamicRedisCacheService {

    private static final String PREFIX = "sfd:dyn:";

    private record MemoryEntry(String json, long expiresAtMs) {}

    private final StringRedisTemplate redisTemplate;
    private final ObjectMapper objectMapper;
    private final CacheManager cacheManager;

    private final Map<String, MemoryEntry> fallbackMap = new ConcurrentHashMap<>();
    private final AtomicLong l2Hits = new AtomicLong(0);
    private final AtomicLong l2Misses = new AtomicLong(0);
    private final AtomicLong l2Writes = new AtomicLong(0);
    private final AtomicLong l2Evictions = new AtomicLong(0);
    private final AtomicBoolean lastRedisReachable = new AtomicBoolean(false);

    public DynamicRedisCacheService(
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            ObjectMapper objectMapper,
            CacheManager cacheManager) {
        this.redisTemplate = redisTemplate;
        this.objectMapper = objectMapper;
        this.cacheManager = cacheManager;
    }

    public <T> T getOrLoad(String key, Duration ttl, TypeReference<T> typeRef, Supplier<T> loader) {
        String fullKey = PREFIX + key;
        String cachedJson = readRaw(fullKey);
        if (cachedJson != null) {
            try {
                T parsed = objectMapper.readValue(cachedJson, typeRef);
                l2Hits.incrementAndGet();
                return parsed;
            } catch (Exception ignored) {
                // Reload if schema evolved
            }
        }
        l2Misses.incrementAndGet();
        T fresh = loader.get();
        writeRaw(fullKey, fresh, ttl);
        return fresh;
    }

    public void evict(String key) {
        String fullKey = PREFIX + key;
        fallbackMap.remove(fullKey);
        l2Evictions.incrementAndGet();
        if (redisTemplate != null) {
            try {
                redisTemplate.delete(fullKey);
            } catch (Exception ignored) {
                lastRedisReachable.set(false);
            }
        }
    }

    public void evictTracking(String waybillCode) {
        if (waybillCode != null && !waybillCode.isBlank()) {
            String code = waybillCode.trim().toUpperCase();
            evict("tracking:" + code);
            evict("tracking:pub:" + code);
            evict("tracking:priv:" + code);
            evict("tracking:ai:" + code);
            evict("tracking:ai:pub:" + code);
            evict("tracking:ai:priv:" + code);
        }
    }

    public void evictCustomerOrders(String customerId) {
        if (customerId != null && !customerId.isBlank()) {
            evict("orders:cust:" + customerId.trim());
        }
    }

    public void evictAdminCustomers() {
        evict("admin:customers");
    }

    public void evictOpsSummary() {
        evict("ops:summary");
    }

    public void clearAllCaches(ReferenceCatalogService catalogService) {
        catalogService.evictAllReferenceCaches();
        for (String name : java.util.List.of(CacheConfig.CACHE_BANNERS_RAM, CacheConfig.CACHE_NEWS_RAM, CacheConfig.CACHE_ROAD_ROUTES_RAM)) {
            org.springframework.cache.Cache c = cacheManager.getCache(name);
            if (c != null) c.clear();
        }
        fallbackMap.clear();
        l2Evictions.incrementAndGet();
        if (redisTemplate != null) {
            try {
                var keys = redisTemplate.keys(PREFIX + "*");
                if (keys != null && !keys.isEmpty()) {
                    redisTemplate.delete(keys);
                }
                lastRedisReachable.set(true);
            } catch (Exception ignored) {
                lastRedisReachable.set(false);
            }
        }
    }

    public Map<String, Object> getTelemetry() {
        Map<String, Object> l1Stats = new LinkedHashMap<>();
        long l1TotalHits = 0;
        long l1TotalMisses = 0;
        long l1TotalSize = 0;

        for (String name : java.util.List.of(
                CacheConfig.CACHE_PROVINCES_RAM,
                CacheConfig.CACHE_HUBS_RAM,
                CacheConfig.CACHE_PRICING_RAM,
                CacheConfig.CACHE_SURCHARGES_RAM,
                CacheConfig.CACHE_AI_CONFIG_RAM,
                CacheConfig.CACHE_BANNERS_RAM,
                CacheConfig.CACHE_NEWS_RAM,
                CacheConfig.CACHE_ROAD_ROUTES_RAM)) {
            org.springframework.cache.Cache springCache = cacheManager.getCache(name);
            if (springCache instanceof CaffeineCache cc) {
                Cache<Object, Object> nativeCache = cc.getNativeCache();
                CacheStats stats = nativeCache.stats();
                long estSize = nativeCache.estimatedSize();
                l1TotalHits += stats.hitCount();
                l1TotalMisses += stats.missCount();
                l1TotalSize += estSize;
                l1Stats.put(name, Map.of(
                        "entries", estSize,
                        "hits", stats.hitCount(),
                        "misses", stats.missCount()
                ));
            }
        }

        boolean redisUp = checkRedisPing();
        long now = System.currentTimeMillis();
        fallbackMap.entrySet().removeIf(e -> e.getValue().expiresAtMs() <= now);

        return Map.of(
                "l1Ram", Map.of(
                        "engine", "Caffeine JVM RAM (Static Master Data)",
                        "datasets", java.util.List.of("34 Tỉnh/TP (9 TP TW, 25 Tỉnh)", "198+ Kho/Bưu cục Thực tế", "Bảng giá 3 chiến lược", "Phụ phí", "Cấu hình AI", "Banner Trang chủ", "Tin tức Logistics"),
                        "totalEntries", l1TotalSize,
                        "hits", l1TotalHits,
                        "misses", l1TotalMisses,
                        "caches", l1Stats
                ),
                "l2Redis", Map.of(
                        "engine", redisUp ? "Redis Distributed Cache" : "Redis-Compatible In-Memory TTL Fallback",
                        "redisConnected", redisUp,
                        "datasets", java.util.List.of("Tracking vận đơn", "Đơn hàng theo khách", "Danh sách Khách hàng Admin", "Tóm tắt vận hành", "Rate-Limit"),
                        "fallbackEntries", fallbackMap.size(),
                        "hits", l2Hits.get(),
                        "misses", l2Misses.get(),
                        "writes", l2Writes.get(),
                        "evictions", l2Evictions.get()
                )
        );
    }

    private String readRaw(String fullKey) {
        if (redisTemplate != null) {
            try {
                String val = redisTemplate.opsForValue().get(fullKey);
                lastRedisReachable.set(true);
                if (val != null) return val;
            } catch (Exception ignored) {
                lastRedisReachable.set(false);
            }
        }
        MemoryEntry entry = fallbackMap.get(fullKey);
        if (entry != null) {
            if (entry.expiresAtMs() > System.currentTimeMillis()) {
                return entry.json();
            }
            fallbackMap.remove(fullKey);
        }
        return null;
    }

    private void writeRaw(String fullKey, Object value, Duration ttl) {
        try {
            String json = objectMapper.writeValueAsString(value);
            l2Writes.incrementAndGet();
            if (redisTemplate != null) {
                try {
                    redisTemplate.opsForValue().set(fullKey, json, ttl);
                    lastRedisReachable.set(true);
                    return;
                } catch (Exception ignored) {
                    lastRedisReachable.set(false);
                }
            }
            if (fallbackMap.size() > 2000) {
                long now = System.currentTimeMillis();
                fallbackMap.entrySet().removeIf(e -> e.getValue().expiresAtMs() <= now);
                if (fallbackMap.size() > 2000) fallbackMap.clear();
            }
            fallbackMap.put(fullKey, new MemoryEntry(json, System.currentTimeMillis() + ttl.toMillis()));
        } catch (Exception ignored) {
            // Do not fail business request on cache write error
        }
    }

    private boolean checkRedisPing() {
        if (redisTemplate == null || redisTemplate.getConnectionFactory() == null) {
            return false;
        }
        try (var conn = redisTemplate.getConnectionFactory().getConnection()) {
            String pong = conn.ping();
            boolean ok = pong != null;
            lastRedisReachable.set(ok);
            return ok;
        } catch (Exception ignored) {
            lastRedisReachable.set(false);
            return false;
        }
    }

    private static final class List {
        static <E> java.util.List<E> of(E e1, E e2, E e3, E e4, E e5) {
            return java.util.List.of(e1, e2, e3, e4, e5);
        }
    }
}
