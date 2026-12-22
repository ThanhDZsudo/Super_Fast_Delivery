package com.superfast.delivery.controller;

import com.superfast.delivery.dto.AdminDtos;
import com.superfast.delivery.dto.AuthDtos;
import com.superfast.delivery.entity.AuditLogEntity;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.AdminGovernanceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN')")
public class AdminGovernanceController {

    private final AdminGovernanceService governanceService;

    public AdminGovernanceController(AdminGovernanceService governanceService) {
        this.governanceService = governanceService;
    }

    @GetMapping("/sub-admins")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<List<AuthDtos.UserDto>> listSubAdmins(@AuthenticationPrincipal UserPrincipal actor) {
        return ResponseEntity.ok(governanceService.listSubAdmins(actor));
    }

    @PostMapping("/sub-admins")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<AuthDtos.UserDto> createSubAdmin(
            @AuthenticationPrincipal UserPrincipal actor,
            @Valid @RequestBody AdminDtos.CreateSubAdminRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(governanceService.createSubAdmin(actor, req));
    }

    @PatchMapping("/sub-admins/{id}")
    @PreAuthorize("hasRole('SUPER_ADMIN')")
    public ResponseEntity<AuthDtos.UserDto> updateSubAdmin(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id,
            @Valid @RequestBody AdminDtos.UpdateSubAdminRequest req) {
        return ResponseEntity.ok(governanceService.updateSubAdmin(actor, id, req));
    }

    @GetMapping("/users")
    public ResponseEntity<List<AuthDtos.UserDto>> listUsersByRole(
            @AuthenticationPrincipal UserPrincipal actor,
            @RequestParam String role) {
        return ResponseEntity.ok(governanceService.listByRole(actor, role));
    }

    @GetMapping("/customers")
    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERM_MANAGE_COD') or hasAuthority('PERM_VIEW_REPORTS')")
    public ResponseEntity<List<AdminDtos.CustomerSummaryDto>> listCustomers(
            @AuthenticationPrincipal UserPrincipal actor) {
        return ResponseEntity.ok(governanceService.listCustomers(actor));
    }

    @PostMapping("/internal-accounts")
    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERM_MANAGE_DRIVERS') or hasAuthority('PERM_MANAGE_STAFF')")
    public ResponseEntity<AuthDtos.UserDto> createInternalAccount(
            @AuthenticationPrincipal UserPrincipal actor,
            @Valid @RequestBody AdminDtos.CreateInternalAccountRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(governanceService.createInternalAccount(actor, req));
    }

    @PatchMapping("/users/{id}/approve")
    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERM_MANAGE_DRIVERS') or hasAuthority('PERM_MANAGE_STAFF')")
    public ResponseEntity<AuthDtos.UserDto> approveUser(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id,
            @RequestBody(required = false) AdminDtos.GovernanceReasonRequest body) {
        return ResponseEntity.ok(governanceService.approveUser(actor, id, body != null ? body.reason() : null));
    }

    @PatchMapping("/users/{id}/lock")
    @PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERM_MANAGE_DRIVERS') or hasAuthority('PERM_MANAGE_STAFF') or hasAuthority('PERM_MANAGE_COD')")
    public ResponseEntity<AuthDtos.UserDto> toggleLock(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id,
            @Valid @RequestBody(required = false) AdminDtos.GovernanceReasonRequest body) {
        return ResponseEntity.ok(governanceService.toggleLockUser(actor, id, body != null ? body.reason() : null));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<List<AuditLogEntity>> listAuditLogs(@AuthenticationPrincipal UserPrincipal actor) {
        return ResponseEntity.ok(governanceService.listAuditLogs(actor));
    }
}
