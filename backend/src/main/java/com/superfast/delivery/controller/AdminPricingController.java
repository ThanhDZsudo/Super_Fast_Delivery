package com.superfast.delivery.controller;

import com.superfast.delivery.dto.PricingDtos;
import com.superfast.delivery.entity.PricingRuleEntity;
import com.superfast.delivery.entity.SurchargeConfigEntity;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.AdminPricingService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/admin/pricing")
@PreAuthorize("hasRole('SUPER_ADMIN') or hasAuthority('PERM_MANAGE_PRICING')")
public class AdminPricingController {

    private final AdminPricingService adminPricingService;

    public AdminPricingController(AdminPricingService adminPricingService) {
        this.adminPricingService = adminPricingService;
    }

    @GetMapping("/rules")
    public List<PricingRuleEntity> listRules() {
        return adminPricingService.listRules();
    }

    @GetMapping("/surcharges")
    public List<SurchargeConfigEntity> listSurcharges() {
        return adminPricingService.listSurcharges();
    }

    @PostMapping("/rules")
    public ResponseEntity<PricingRuleEntity> createRule(
            @AuthenticationPrincipal UserPrincipal actor,
            @Valid @RequestBody PricingDtos.UpsertPricingRuleRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminPricingService.createRule(actor, req));
    }

    @PutMapping("/rules/{id}")
    public ResponseEntity<PricingRuleEntity> updateRule(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id,
            @Valid @RequestBody PricingDtos.UpsertPricingRuleRequest req) {
        return ResponseEntity.ok(adminPricingService.updateRule(actor, id, req));
    }

    @PutMapping("/surcharges/{id}")
    public ResponseEntity<SurchargeConfigEntity> updateSurcharge(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String id,
            @Valid @RequestBody PricingDtos.UpdateSurchargeRequest req) {
        return ResponseEntity.ok(adminPricingService.updateSurcharge(actor, id, req));
    }
}
