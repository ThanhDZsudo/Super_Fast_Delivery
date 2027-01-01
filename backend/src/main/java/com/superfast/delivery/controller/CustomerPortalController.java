package com.superfast.delivery.controller;

import com.superfast.delivery.dto.CustomerPortalDtos;
import com.superfast.delivery.entity.SavedAddressEntity;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.CustomerPortalService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/customer")
@PreAuthorize("hasRole('CUSTOMER')")
public class CustomerPortalController {

    private final CustomerPortalService customerPortalService;

    public CustomerPortalController(CustomerPortalService customerPortalService) {
        this.customerPortalService = customerPortalService;
    }

    @GetMapping("/addresses")
    public ResponseEntity<List<SavedAddressEntity>> listAddresses(@AuthenticationPrincipal UserPrincipal customer) {
        return ResponseEntity.ok(customerPortalService.listMyAddresses(customer));
    }

    @PostMapping("/addresses")
    public ResponseEntity<SavedAddressEntity> createAddress(
            @AuthenticationPrincipal UserPrincipal customer,
            @Valid @RequestBody CustomerPortalDtos.UpsertSavedAddressRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(customerPortalService.createAddress(customer, req));
    }

    @PutMapping("/addresses/{id}")
    public ResponseEntity<SavedAddressEntity> updateAddress(
            @AuthenticationPrincipal UserPrincipal customer,
            @PathVariable String id,
            @Valid @RequestBody CustomerPortalDtos.UpsertSavedAddressRequest req) {
        return ResponseEntity.ok(customerPortalService.updateAddress(customer, id, req));
    }

    @PatchMapping("/addresses/{id}/default")
    public ResponseEntity<SavedAddressEntity> setDefaultAddress(
            @AuthenticationPrincipal UserPrincipal customer,
            @PathVariable String id) {
        return ResponseEntity.ok(customerPortalService.setDefaultAddress(customer, id));
    }

    @DeleteMapping("/addresses/{id}")
    public ResponseEntity<Map<String, Object>> deleteAddress(
            @AuthenticationPrincipal UserPrincipal customer,
            @PathVariable String id) {
        customerPortalService.deleteAddress(customer, id);
        return ResponseEntity.ok(Map.of("ok", true, "deletedId", id));
    }

    @GetMapping("/wallet")
    public ResponseEntity<Map<String, Object>> wallet(@AuthenticationPrincipal UserPrincipal customer) {
        return ResponseEntity.ok(customerPortalService.getMyWallet(customer));
    }

    @PostMapping("/invoices/{id}/pay-mock")
    public ResponseEntity<Map<String, Object>> payMockInvoice(
            @AuthenticationPrincipal UserPrincipal customer,
            @PathVariable String id,
            @Valid @RequestBody CustomerPortalDtos.PayInvoiceRequest req) {
        return ResponseEntity.ok(customerPortalService.payMockInvoice(customer, id, req));
    }
}
