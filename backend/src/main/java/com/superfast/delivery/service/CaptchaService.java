package com.superfast.delivery.service;

import com.superfast.delivery.exception.ApiExceptions;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Dịch vụ CAPTCHA tự lưu trữ (SVG challenge) và cấp token xác thực tra cứu đơn hàng ngắn hạn.
 * Hoạt động với Redis (TTL 5 phút) hoặc in-memory fallback khi chạy local không bật Redis.
 */
@Service
public class CaptchaService {

    private static final String ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    private static final int CODE_LENGTH = 5;
    private static final int CAPTCHA_TTL_SECONDS = 300;
    private static final int MAX_ATTEMPTS = 3;
    private static final long TRACKING_TOKEN_TTL_SECONDS = 900;
    private static final String REDIS_PREFIX = "sfd:captcha:";

    private final StringRedisTemplate redisTemplate;
    private final byte[] hmacSecretBytes;
    private final SecureRandom secureRandom = new SecureRandom();
    private final Map<String, MemoryChallenge> memoryStore = new ConcurrentHashMap<>();

    public record CaptchaChallenge(String captchaId, String imageSvg, int expiresInSeconds) {
    }

    private static final class MemoryChallenge {
        final String codeHash;
        final long expiresAtMs;
        int attemptsLeft;

        MemoryChallenge(String codeHash, long expiresAtMs, int attemptsLeft) {
            this.codeHash = codeHash;
            this.expiresAtMs = expiresAtMs;
            this.attemptsLeft = attemptsLeft;
        }
    }

    public CaptchaService(
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            @Value("${app.jwt.secret}") String hmacSecret) {
        this.redisTemplate = redisTemplate;
        this.hmacSecretBytes = hmacSecret.getBytes(StandardCharsets.UTF_8);
    }

    public CaptchaChallenge issueCaptcha() {
        purgeExpiredMemory();
        String code = generateCode();
        String captchaId = UUID.randomUUID().toString();
        String hash = sha256Hex(captchaId + ":" + code);
        long expiresAtMs = System.currentTimeMillis() + CAPTCHA_TTL_SECONDS * 1000L;

        boolean storedInRedis = false;
        if (redisTemplate != null) {
            try {
                String payload = hash + "|" + MAX_ATTEMPTS + "|" + expiresAtMs;
                redisTemplate.opsForValue().set(
                        REDIS_PREFIX + captchaId,
                        payload,
                        Duration.ofSeconds(CAPTCHA_TTL_SECONDS)
                );
                storedInRedis = true;
            } catch (Exception ignored) {
                storedInRedis = false;
            }
        }
        if (!storedInRedis) {
            memoryStore.put(captchaId, new MemoryChallenge(hash, expiresAtMs, MAX_ATTEMPTS));
        }

        return new CaptchaChallenge(captchaId, buildSvg(code), CAPTCHA_TTL_SECONDS);
    }

    public void verifyCaptchaAndConsume(String captchaId, String captchaCode) {
        if (captchaId == null || captchaId.isBlank()) {
            throw new ApiExceptions.BadRequestException("Thiếu mã phiên CAPTCHA. Vui lòng tải lại mã mới.");
        }
        if (captchaCode == null || captchaCode.isBlank()) {
            throw new ApiExceptions.BadRequestException("Vui lòng nhập mã xác thực CAPTCHA.");
        }
        String cleanId = captchaId.trim();
        String normalizedCode = captchaCode.trim().toUpperCase();
        String expectedInputHash = sha256Hex(cleanId + ":" + normalizedCode);

        if (redisTemplate != null) {
            try {
                String key = REDIS_PREFIX + cleanId;
                String raw = redisTemplate.opsForValue().get(key);
                if (raw != null) {
                    String[] parts = raw.split("\\|");
                    if (parts.length == 3) {
                        String storedHash = parts[0];
                        int attemptsLeft = Integer.parseInt(parts[1]);
                        long expMs = Long.parseLong(parts[2]);
                        if (System.currentTimeMillis() > expMs) {
                            redisTemplate.delete(key);
                            throw new ApiExceptions.BadRequestException("Mã CAPTCHA đã hết hạn. Vui lòng lấy mã mới.");
                        }
                        if (constantTimeEquals(storedHash, expectedInputHash)) {
                            redisTemplate.delete(key);
                            return;
                        }
                        int nextAttempts = attemptsLeft - 1;
                        if (nextAttempts <= 0) {
                            redisTemplate.delete(key);
                            throw new ApiExceptions.BadRequestException("Bạn đã nhập sai CAPTCHA quá số lần cho phép. Vui lòng tải mã mới.");
                        }
                        long remainingSec = Math.max(5L, (expMs - System.currentTimeMillis()) / 1000L);
                        redisTemplate.opsForValue().set(
                                key,
                                storedHash + "|" + nextAttempts + "|" + expMs,
                                Duration.ofSeconds(remainingSec)
                        );
                        throw new ApiExceptions.BadRequestException("Mã CAPTCHA không chính xác. Vui lòng thử lại.");
                    }
                }
            } catch (ApiExceptions.BadRequestException ex) {
                throw ex;
            } catch (Exception ignored) {
                // Fallback to memory store
            }
        }

        MemoryChallenge mem = memoryStore.get(cleanId);
        if (mem == null) {
            throw new ApiExceptions.BadRequestException("Mã CAPTCHA đã hết hạn hoặc không tồn tại. Vui lòng lấy mã mới.");
        }
        if (System.currentTimeMillis() > mem.expiresAtMs) {
            memoryStore.remove(cleanId);
            throw new ApiExceptions.BadRequestException("Mã CAPTCHA đã hết hạn. Vui lòng lấy mã mới.");
        }
        if (constantTimeEquals(mem.codeHash, expectedInputHash)) {
            memoryStore.remove(cleanId);
            return;
        }
        mem.attemptsLeft -= 1;
        if (mem.attemptsLeft <= 0) {
            memoryStore.remove(cleanId);
            throw new ApiExceptions.BadRequestException("Bạn đã nhập sai CAPTCHA quá số lần cho phép. Vui lòng tải mã mới.");
        }
        throw new ApiExceptions.BadRequestException("Mã CAPTCHA không chính xác. Vui lòng thử lại.");
    }

    public String issueTrackingToken(String waybillCode) {
        String cleanCode = waybillCode == null ? "" : waybillCode.trim().toUpperCase();
        long expSec = Instant.now().getEpochSecond() + TRACKING_TOKEN_TTL_SECONDS;
        String nonce = UUID.randomUUID().toString().replace("-", "").substring(0, 10);
        String payload = cleanCode + "|" + expSec + "|" + nonce;
        String payloadB64 = Base64.getUrlEncoder().withoutPadding().encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        String sigB64 = signHmac(payloadB64);
        return payloadB64 + "." + sigB64;
    }

    public boolean isValidTrackingToken(String token, String expectedWaybillCode) {
        if (token == null || token.isBlank() || expectedWaybillCode == null || expectedWaybillCode.isBlank()) {
            return false;
        }
        String[] parts = token.trim().split("\\.");
        if (parts.length != 2) {
            return false;
        }
        String payloadB64 = parts[0];
        String actualSig = parts[1];
        String expectedSig = signHmac(payloadB64);
        if (!constantTimeEquals(expectedSig, actualSig)) {
            return false;
        }
        try {
            String decoded = new String(Base64.getUrlDecoder().decode(payloadB64), StandardCharsets.UTF_8);
            String[] fields = decoded.split("\\|");
            if (fields.length != 3) {
                return false;
            }
            String tokenWaybill = fields[0];
            long expSec = Long.parseLong(fields[1]);
            if (Instant.now().getEpochSecond() > expSec) {
                return false;
            }
            return expectedWaybillCode.trim().equalsIgnoreCase(tokenWaybill);
        } catch (Exception ex) {
            return false;
        }
    }

    private String generateCode() {
        StringBuilder sb = new StringBuilder(CODE_LENGTH);
        for (int i = 0; i < CODE_LENGTH; i++) {
            sb.append(ALPHABET.charAt(secureRandom.nextInt(ALPHABET.length())));
        }
        return sb.toString();
    }

    private String buildSvg(String code) {
        String[] palette = {"#0F4C81", "#0B3A63", "#1E3A8A", "#C2410C", "#0F766E"};
        StringBuilder sb = new StringBuilder(900);
        sb.append("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"210\" height=\"62\" viewBox=\"0 0 210 62\" role=\"img\" aria-label=\"Mã CAPTCHA tra cứu\">");
        sb.append("<defs><linearGradient id=\"capBg\" x1=\"0%\" y1=\"0%\" x2=\"100%\" y2=\"100%\">");
        sb.append("<stop offset=\"0%\" stop-color=\"#F8FAFC\"/><stop offset=\"100%\" stop-color=\"#E2E8F0\"/>");
        sb.append("</linearGradient></defs>");
        sb.append("<rect width=\"210\" height=\"62\" rx=\"8\" fill=\"url(#capBg)\" stroke=\"#CBD5E1\"/>");

        for (int i = 0; i < 4; i++) {
            int x1 = secureRandom.nextInt(25);
            int y1 = 8 + secureRandom.nextInt(46);
            int cx = 60 + secureRandom.nextInt(90);
            int cy = 6 + secureRandom.nextInt(50);
            int x2 = 185 + secureRandom.nextInt(25);
            int y2 = 8 + secureRandom.nextInt(46);
            String stroke = palette[secureRandom.nextInt(palette.length)];
            sb.append("<path d=\"M ").append(x1).append(" ").append(y1)
                    .append(" Q ").append(cx).append(" ").append(cy)
                    .append(" ").append(x2).append(" ").append(y2)
                    .append("\" fill=\"none\" stroke=\"").append(stroke)
                    .append("\" stroke-opacity=\"0.28\" stroke-width=\"1.6\"/>");
        }

        for (int i = 0; i < 14; i++) {
            int cx = 10 + secureRandom.nextInt(190);
            int cy = 8 + secureRandom.nextInt(46);
            String fill = palette[secureRandom.nextInt(palette.length)];
            sb.append("<circle cx=\"").append(cx).append("\" cy=\"").append(cy)
                    .append("\" r=\"1.4\" fill=\"").append(fill).append("\" fill-opacity=\"0.35\"/>");
        }

        for (int i = 0; i < code.length(); i++) {
            int x = 28 + i * 36 + secureRandom.nextInt(5) - 2;
            int y = 41 + secureRandom.nextInt(7) - 3;
            int rot = secureRandom.nextInt(37) - 18;
            String color = palette[secureRandom.nextInt(palette.length)];
            sb.append("<text x=\"").append(x).append("\" y=\"").append(y)
                    .append("\" font-family=\"Consolas, 'Courier New', monospace\" font-size=\"27\" font-weight=\"800\" ")
                    .append("fill=\"").append(color).append("\" transform=\"rotate(").append(rot)
                    .append(" ").append(x).append(" ").append(y).append(")\">")
                    .append(code.charAt(i))
                    .append("</text>");
        }
        sb.append("</svg>");
        return sb.toString();
    }

    private String signHmac(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(hmacSecretBytes, "HmacSHA256"));
            byte[] raw = mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        } catch (Exception ex) {
            throw new IllegalStateException("Cannot sign tracking token", ex);
        }
    }

    private static String sha256Hex(String value) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private static boolean constantTimeEquals(String a, String b) {
        return MessageDigest.isEqual(
                a.getBytes(StandardCharsets.UTF_8),
                b.getBytes(StandardCharsets.UTF_8)
        );
    }

    private void purgeExpiredMemory() {
        long now = System.currentTimeMillis();
        memoryStore.entrySet().removeIf(e -> now > e.getValue().expiresAtMs);
    }
}
