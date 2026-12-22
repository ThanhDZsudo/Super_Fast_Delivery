package com.superfast.delivery.controller;

import com.superfast.delivery.dto.AuthDtos;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.AuthService;
import com.superfast.delivery.service.PasswordResetService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final PasswordResetService passwordResetService;

    public AuthController(AuthService authService, PasswordResetService passwordResetService) {
        this.authService = authService;
        this.passwordResetService = passwordResetService;
    }

    @PostMapping("/login")
    public ResponseEntity<AuthDtos.AuthResponse> login(@Valid @RequestBody AuthDtos.LoginRequest req) {
        return ResponseEntity.ok(authService.login(req));
    }

    @PostMapping("/register")
    public ResponseEntity<AuthDtos.AuthResponse> register(
            @Valid @RequestBody AuthDtos.RegisterRequest req,
            HttpServletRequest httpRequest) {
        AuthDtos.AuthResponse res = authService.register(req, extractClientIp(httpRequest));
        return ResponseEntity.status(HttpStatus.CREATED).body(res);
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<AuthDtos.ForgotPasswordResponse> forgotPassword(
            @Valid @RequestBody AuthDtos.ForgotPasswordRequest req,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(passwordResetService.requestPasswordReset(req, extractClientIp(httpRequest)));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<AuthDtos.ForgotPasswordResponse> resetPassword(
            @Valid @RequestBody AuthDtos.ResetPasswordRequest req,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(passwordResetService.resetPassword(req, extractClientIp(httpRequest)));
    }

    private String extractClientIp(HttpServletRequest httpRequest) {
        String forwarded = httpRequest.getHeader("X-Forwarded-For");
        return forwarded != null && !forwarded.isBlank()
                ? forwarded.split(",")[0].trim()
                : httpRequest.getRemoteAddr();
    }

    @PostMapping("/change-password")
    public ResponseEntity<AuthDtos.UserDto> changePassword(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody AuthDtos.ChangePasswordRequest req) {
        return ResponseEntity.ok(authService.changePassword(principal, req));
    }

    @GetMapping("/me")
    public ResponseEntity<AuthDtos.UserDto> me(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(authService.getMe(principal));
    }
}
