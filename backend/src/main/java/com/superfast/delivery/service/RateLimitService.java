package com.superfast.delivery.service;

import com.superfast.delivery.exception.ApiExceptions;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class RateLimitService {

    private final StringRedisTemplate redisTemplate;
    private final int singleOrderPerMin;
    private final int bulkImportPerMin;
    private final int registerPerMin;
    private final int forgotPasswordPerMin;
    private final int aiChatPerMin;
    private final int captchaIssuePerMin;
    private final int trackingLookupPerMin;

    private final Map<String, Deque<Long>> memoryBuckets = new ConcurrentHashMap<>();

    public RateLimitService(
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Value("${app.rate-limit.single-order-per-min:5}") int singleOrderPerMin,
            @Value("${app.rate-limit.bulk-import-per-min:2}") int bulkImportPerMin,
            @Value("${app.rate-limit.register-per-min:10}") int registerPerMin,
            @Value("${app.rate-limit.forgot-password-per-min:5}") int forgotPasswordPerMin,
            @Value("${app.rate-limit.ai-chat-per-min:60}") int aiChatPerMin,
            @Value("${app.rate-limit.captcha-issue-per-min:40}") int captchaIssuePerMin,
            @Value("${app.rate-limit.tracking-lookup-per-min:20}") int trackingLookupPerMin) {
        this.redisTemplate = redisTemplate;
        this.singleOrderPerMin = singleOrderPerMin;
        this.bulkImportPerMin = bulkImportPerMin;
        this.registerPerMin = registerPerMin;
        this.forgotPasswordPerMin = forgotPasswordPerMin;
        this.aiChatPerMin = aiChatPerMin;
        this.captchaIssuePerMin = captchaIssuePerMin;
        this.trackingLookupPerMin = trackingLookupPerMin;
    }

    public void checkSingleOrderLimit(String customerId) {
        consumeOrThrow(
                "rl:order:single:" + customerId,
                singleOrderPerMin,
                "Bạn đã đạt giới hạn tối đa " + singleOrderPerMin + " đơn lẻ/phút. Vui lòng chờ giây lát hoặc dùng tính năng Import Excel."
        );
    }

    public void checkBulkImportLimit(String customerId) {
        consumeOrThrow(
                "rl:order:import:" + customerId,
                bulkImportPerMin,
                "Bạn chỉ được thực hiện tối đa " + bulkImportPerMin + " lượt Import Excel/CSV mỗi phút."
        );
    }

    public void checkRegisterIpLimit(String clientIp) {
        consumeOrThrow(
                "rl:auth:register:" + (clientIp == null ? "unknown" : clientIp),
                registerPerMin,
                "Thao tác đăng ký quá nhanh từ IP của bạn. Vui lòng thử lại sau 1 phút."
        );
    }

    public void checkForgotPasswordLimit(String key) {
        consumeOrThrow(
                "rl:auth:forgot:" + (key == null ? "unknown" : key),
                forgotPasswordPerMin,
                "Bạn đã yêu cầu gửi/kiểm tra mã OTP quá nhiều lần. Vui lòng thử lại sau 1 phút."
        );
    }

    public void checkAiChatLimit(String key) {
        consumeOrThrow(
                "rl:ai:chat:" + (key == null || key.isBlank() ? "unknown" : key),
                aiChatPerMin,
                "Bạn đang nhắn tin với Trợ lý AI quá nhanh. Vui lòng thử lại sau giây lát."
        );
    }

    public void checkCaptchaIssueLimit(String clientIp) {
        consumeOrThrow(
                "rl:pub:captcha:" + (clientIp == null || clientIp.isBlank() ? "unknown" : clientIp),
                captchaIssuePerMin,
                "Bạn đã yêu cầu tạo mã CAPTCHA quá nhanh. Vui lòng chờ giây lát."
        );
    }

    public void checkTrackingLookupLimit(String clientIp) {
        consumeOrThrow(
                "rl:pub:track:" + (clientIp == null || clientIp.isBlank() ? "unknown" : clientIp),
                trackingLookupPerMin,
                "Bạn đang tra cứu vận đơn quá nhanh từ IP này. Vui lòng thử lại sau 1 phút."
        );
    }

    public void clearAllInMemory() {
        memoryBuckets.clear();
    }

    private void consumeOrThrow(String key, int maxRequests, String message) {
        if (redisTemplate != null) {
            try {
                Long count = redisTemplate.opsForValue().increment(key);
                if (count != null && count == 1L) {
                    redisTemplate.expire(key, Duration.ofSeconds(60));
                }
                if (count != null && count > maxRequests) {
                    throw new ApiExceptions.RateLimitExceededException(message);
                }
                return;
            } catch (ApiExceptions.RateLimitExceededException ex) {
                throw ex;
            } catch (Exception ignored) {
                // Fallback to local sliding window when Redis is offline
            }
        }

        long now = System.currentTimeMillis();
        long cutoff = now - 60_000L;
        Deque<Long> deque = memoryBuckets.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (deque) {
            while (!deque.isEmpty() && deque.peekFirst() < cutoff) {
                deque.pollFirst();
            }
            if (deque.size() >= maxRequests) {
                throw new ApiExceptions.RateLimitExceededException(message);
            }
            deque.addLast(now);
        }
    }
}
