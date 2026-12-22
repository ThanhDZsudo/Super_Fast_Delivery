package com.superfast.delivery.service;

import com.superfast.delivery.dto.AuthDtos;
import com.superfast.delivery.entity.PasswordResetTokenEntity;
import com.superfast.delivery.entity.UserEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.PasswordResetTokenRepository;
import com.superfast.delivery.repository.UserRepository;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailAuthenticationException;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.UnsupportedEncodingException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class PasswordResetService {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetService.class);
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UserRepository userRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final RateLimitService rateLimitService;
    private final AuditService auditService;
    private final JavaMailSender mailSender;

    private final String mailUsername;
    private final String mailFrom;
    private final String mailFromName;
    private final int otpExpiryMinutes;
    private final int otpMaxAttempts;

    public PasswordResetService(
            UserRepository userRepository,
            PasswordResetTokenRepository tokenRepository,
            PasswordEncoder passwordEncoder,
            RateLimitService rateLimitService,
            AuditService auditService,
            @Autowired(required = false) JavaMailSender mailSender,
            @Value("${spring.mail.username:}") String mailUsername,
            @Value("${app.mail.from:cskhsfdk6@gmail.com}") String mailFrom,
            @Value("${app.mail.from-name:Super Fast Delivery}") String mailFromName,
            @Value("${app.mail.otp-expiry-minutes:10}") int otpExpiryMinutes,
            @Value("${app.mail.otp-max-attempts:5}") int otpMaxAttempts) {
        this.userRepository = userRepository;
        this.tokenRepository = tokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.rateLimitService = rateLimitService;
        this.auditService = auditService;
        this.mailSender = mailSender;
        this.mailUsername = mailUsername;
        this.mailFrom = mailFrom;
        this.mailFromName = mailFromName;
        this.otpExpiryMinutes = otpExpiryMinutes;
        this.otpMaxAttempts = otpMaxAttempts;
    }

    @Transactional
    public AuthDtos.ForgotPasswordResponse requestPasswordReset(
            AuthDtos.ForgotPasswordRequest req,
            String clientIp) {
        String email = req.email() == null ? "" : req.email().trim().toLowerCase(Locale.ROOT);
        rateLimitService.checkForgotPasswordLimit((clientIp == null ? "unknown" : clientIp) + ":" + email);

        UserEntity user = userRepository.findByEmailIgnoreCase(email)
                .orElseThrow(() -> new ApiExceptions.BadRequestException(
                        "Email này chưa được đăng ký trong hệ thống.",
                        Map.of("email", "Email này chưa được đăng ký trong hệ thống")
                ));

        if ("PENDING_APPROVAL".equals(user.getAccountStatus())) {
            throw new ApiExceptions.ForbiddenException(
                    "Tài khoản đang chờ Admin thẩm định và kích hoạt, chưa thể đặt lại mật khẩu.");
        }
        if ("LOCKED".equals(user.getAccountStatus())) {
            throw new ApiExceptions.ForbiddenException(
                    "Tài khoản đang bị khóa. Vui lòng liên hệ Quản trị viên để được hỗ trợ.");
        }

        // Invalidate any previously issued unused tokens for this email
        List<PasswordResetTokenEntity> activeTokens = tokenRepository.findAllByEmailIgnoreCaseAndUsedFalse(email);
        if (!activeTokens.isEmpty()) {
            for (PasswordResetTokenEntity old : activeTokens) {
                old.setUsed(true);
            }
            tokenRepository.saveAll(activeTokens);
        }

        String otp = String.format("%06d", RANDOM.nextInt(1_000_000));
        PasswordResetTokenEntity token = new PasswordResetTokenEntity();
        token.setId("prt-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        token.setUserId(user.getId());
        token.setEmail(user.getEmail());
        token.setOtpHash(passwordEncoder.encode(otp));
        token.setAttempts(0);
        token.setMaxAttempts(otpMaxAttempts);
        token.setExpiresAt(Instant.now().plus(Duration.ofMinutes(otpExpiryMinutes)));
        token.setUsed(false);
        token.setCreatedAt(Instant.now());
        tokenRepository.save(token);

        sendOtpEmail(user, otp);

        auditService.record(
                user.getFullName(),
                user.getRole(),
                "FORGOT_PASSWORD_OTP_SENT",
                "users #" + user.getEmail(),
                "Gửi mã OTP đặt lại mật khẩu tới " + user.getEmail(),
                "SECURITY"
        );

        return new AuthDtos.ForgotPasswordResponse(
                "Đã gửi mã xác thực OTP gồm 6 chữ số tới " + user.getEmail() + ". Mã có hiệu lực trong " + otpExpiryMinutes + " phút.",
                user.getEmail(),
                otpExpiryMinutes
        );
    }

    @Transactional(noRollbackFor = ApiExceptions.BadRequestException.class)
    public AuthDtos.ForgotPasswordResponse resetPassword(
            AuthDtos.ResetPasswordRequest req,
            String clientIp) {
        String email = req.email() == null ? "" : req.email().trim().toLowerCase(Locale.ROOT);
        String otp = req.otp() == null ? "" : req.otp().trim();
        rateLimitService.checkForgotPasswordLimit("reset:" + (clientIp == null ? "unknown" : clientIp) + ":" + email);

        PasswordResetTokenEntity token = tokenRepository
                .findFirstByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc(email)
                .orElseThrow(() -> new ApiExceptions.BadRequestException(
                        "Mã OTP không tồn tại hoặc đã được sử dụng. Vui lòng yêu cầu gửi lại mã mới.",
                        Map.of("otp", "Mã OTP không tồn tại hoặc đã hết hiệu lực")
                ));

        if (token.getExpiresAt().isBefore(Instant.now())) {
            token.setUsed(true);
            tokenRepository.save(token);
            throw new ApiExceptions.BadRequestException(
                    "Mã OTP đã hết hạn (quá " + otpExpiryMinutes + " phút). Vui lòng bấm Gửi lại mã OTP.",
                    Map.of("otp", "Mã OTP đã hết hạn")
            );
        }

        if (!passwordEncoder.matches(otp, token.getOtpHash())) {
            int nextAttempts = token.getAttempts() + 1;
            token.setAttempts(nextAttempts);
            if (nextAttempts >= token.getMaxAttempts()) {
                token.setUsed(true);
                tokenRepository.save(token);
                throw new ApiExceptions.BadRequestException(
                        "Bạn đã nhập sai mã OTP quá " + token.getMaxAttempts() + " lần. Vui lòng yêu cầu mã OTP mới.",
                        Map.of("otp", "Mã OTP đã bị hủy do nhập sai quá số lần cho phép")
                );
            }
            tokenRepository.save(token);
            int remaining = token.getMaxAttempts() - nextAttempts;
            String errMsg = "Mã OTP không chính xác (còn " + remaining + " lần thử).";
            throw new ApiExceptions.BadRequestException(errMsg, Map.of("otp", errMsg));
        }

        UserEntity user = userRepository.findById(token.getUserId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy tài khoản người dùng."));

        if ("PENDING_APPROVAL".equals(user.getAccountStatus())) {
            throw new ApiExceptions.ForbiddenException("Tài khoản đang chờ Admin duyệt, chưa thể kích hoạt.");
        }
        if ("LOCKED".equals(user.getAccountStatus())) {
            throw new ApiExceptions.ForbiddenException("Tài khoản đang bị khóa.");
        }

        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        user.setMustChangePassword(false);
        userRepository.save(user);

        List<PasswordResetTokenEntity> activeTokens = tokenRepository.findAllByEmailIgnoreCaseAndUsedFalse(email);
        for (PasswordResetTokenEntity t : activeTokens) {
            t.setUsed(true);
        }
        tokenRepository.saveAll(activeTokens);

        auditService.record(
                user.getFullName(),
                user.getRole(),
                "PASSWORD_RESET_WITH_OTP",
                "users #" + user.getEmail(),
                "Đặt lại mật khẩu thành công bằng mã OTP Gmail",
                "SECURITY"
        );

        return new AuthDtos.ForgotPasswordResponse(
                "Đặt lại mật khẩu thành công. Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.",
                user.getEmail(),
                0
        );
    }

    private void sendOtpEmail(UserEntity user, String otp) {
        if (mailSender == null) {
            throw new ApiExceptions.ServiceUnavailableException(
                    "Dịch vụ gửi email OTP chưa được khởi tạo trên máy chủ.");
        }
        if (mailSender instanceof JavaMailSenderImpl impl
                && (impl.getUsername() == null || impl.getUsername().isBlank())) {
            throw new ApiExceptions.ServiceUnavailableException(
                    "Chưa cấu hình tài khoản Gmail gửi OTP (MAIL_USERNAME / MAIL_PASSWORD trong .env).");
        }

        String effectiveFrom = (mailUsername != null && !mailUsername.isBlank())
                ? mailUsername.trim()
                : (mailFrom != null && !mailFrom.isBlank() ? mailFrom.trim() : "cskhsfdk6@gmail.com");

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(new InternetAddress(effectiveFrom, mailFromName, "UTF-8"));
            helper.setTo(user.getEmail());
            helper.setSubject("[Super Fast Delivery] Mã OTP đặt lại mật khẩu tài khoản");

            String safeName = escapeHtml(user.getFullName() != null ? user.getFullName() : "Quý khách");
            String plainText = "Xin chào " + user.getFullName() + ",\n\n"
                    + "Bạn vừa yêu cầu đặt lại mật khẩu cho tài khoản Super Fast Delivery (" + user.getEmail() + ").\n"
                    + "Mã xác thực OTP của bạn là: " + otp + "\n\n"
                    + "Mã có hiệu lực trong " + otpExpiryMinutes + " phút (tối đa " + otpMaxAttempts + " lần nhập sai).\n"
                    + "Nếu không phải bạn yêu cầu, vui lòng bỏ qua email này.\n\n"
                    + "Trân trọng,\nSuper Fast Delivery • Hotline 0368318206";

            String htmlBody = """
                    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; background: #F8FAFC; padding: 24px; border-radius: 14px;">
                      <div style="background: linear-gradient(135deg, #0F4C81 0%%, #0B3A63 100%%); color: #FFFFFF; padding: 20px 24px; border-radius: 12px 12px 0 0;">
                        <div style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em;">Super Fast Delivery</div>
                        <div style="font-size: 12px; opacity: 0.85; margin-top: 4px;">Hệ thống Vận tải Đường bộ Toàn quốc</div>
                      </div>
                      <div style="background: #FFFFFF; padding: 24px; border: 1px solid #E2E8F0; border-top: none; border-radius: 0 0 12px 12px; color: #0F172A;">
                        <p style="margin: 0 0 12px 0; font-size: 14px;">Xin chào <strong>%s</strong>,</p>
                        <p style="margin: 0 0 16px 0; font-size: 14px; color: #334155; line-height: 1.6;">
                          Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản <strong>%s</strong>. Vui lòng nhập mã OTP bên dưới để xác nhận và tạo mật khẩu mới:
                        </p>
                        <div style="background: #EFF6FF; border: 1px dashed #0F4C81; border-radius: 10px; padding: 16px; text-align: center; margin: 16px 0;">
                          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.12em; color: #475569; margin-bottom: 6px;">Mã xác thực OTP</div>
                          <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #F97316; font-family: 'Courier New', monospace;">%s</div>
                        </div>
                        <p style="margin: 16px 0 8px 0; font-size: 13px; color: #475569;">
                          • Hiệu lực: <strong>%d phút</strong> kể từ thời điểm nhận email.<br/>
                          • Không chia sẻ mã này cho bất kỳ ai để bảo vệ tài khoản của bạn.
                        </p>
                        <hr style="border: none; border-top: 1px solid #E2E8F0; margin: 18px 0;" />
                        <p style="margin: 0; font-size: 12px; color: #64748B;">
                          Super Fast Delivery • Hotline CSKH: 0368318206 • Email: cskhsfdk6@gmail.com
                        </p>
                      </div>
                    </div>
                    """.formatted(safeName, escapeHtml(user.getEmail()), otp, otpExpiryMinutes);

            helper.setText(plainText, htmlBody);
            mailSender.send(message);
        } catch (MailAuthenticationException ex) {
            log.warn("Gmail SMTP authentication failed for sender {}: {}", effectiveFrom, ex.getMessage());
            throw new ApiExceptions.ServiceUnavailableException(
                    "Máy chủ Gmail từ chối đăng nhập SMTP (" + effectiveFrom + "). Vui lòng bật Xác minh 2 bước trên Gmail và dùng Mật khẩu ứng dụng (App Password 16 ký tự) trong MAIL_PASSWORD (.env).");
        } catch (MailException | MessagingException | UnsupportedEncodingException ex) {
            log.warn("Failed sending password reset OTP email to {}: {}", user.getEmail(), ex.getMessage());
            throw new ApiExceptions.ServiceUnavailableException(
                    "Không thể gửi email mã OTP qua Gmail lúc này. Vui lòng kiểm tra kết nối SMTP hoặc thử lại sau.");
        }
    }

    private String escapeHtml(String value) {
        return value
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;");
    }
}
