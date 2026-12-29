package com.superfast.delivery.controller;

import com.superfast.delivery.dto.B2b2cDtos;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.B2b2cRelayService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/b2b2c")
public class B2b2cController {

    private final B2b2cRelayService b2b2cRelayService;

    public B2b2cController(B2b2cRelayService b2b2cRelayService) {
        this.b2b2cRelayService = b2b2cRelayService;
    }

    @GetMapping("/sync")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> syncSnapshot(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(b2b2cRelayService.syncSnapshot(principal));
    }

    @GetMapping("/recommend-hubs")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<Map<String, Object>> recommendHubs(
            @RequestParam String originProvinceId,
            @RequestParam String destProvinceId,
            @RequestParam(required = false) Double senderLat,
            @RequestParam(required = false) Double senderLng,
            @RequestParam(required = false) Double receiverLat,
            @RequestParam(required = false) Double receiverLng) {
        return ResponseEntity.ok(b2b2cRelayService.recommendHubs(
                originProvinceId, destProvinceId, senderLat, senderLng, receiverLat, receiverLng
        ));
    }

    @PostMapping("/orders/{orderId}/origin-approve")
    @PreAuthorize("hasAnyRole('ADMIN','OPERATIONS_STAFF')")
    public ResponseEntity<Map<String, Object>> originApprove(
            @AuthenticationPrincipal UserPrincipal actor,
            @PathVariable String orderId,
            @RequestBody(required = false) B2b2cDtos.OriginApproveRequest req) {
        return ResponseEntity.ok(b2b2cRelayService.originApprove(
                actor, orderId, req != null ? req.driver1Id() : null
        ));
    }

    @PostMapping("/legs/{legId}/accept")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<Map<String, Object>> acceptLeg(
            @AuthenticationPrincipal UserPrincipal driver,
            @PathVariable String legId) {
        return ResponseEntity.ok(b2b2cRelayService.acceptLeg(driver, legId));
    }

    @PostMapping("/orders/{orderId}/pickup-from-shop")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<Map<String, Object>> pickupFromShop(
            @AuthenticationPrincipal UserPrincipal driver,
            @PathVariable String orderId) {
        return ResponseEntity.ok(b2b2cRelayService.pickupFromShop(driver, orderId));
    }

    @PostMapping("/orders/{orderId}/origin-inspect-stock")
    @PreAuthorize("hasAnyRole('ADMIN','OPERATIONS_STAFF')")
    public ResponseEntity<Map<String, Object>> originInspectAndStock(
            @AuthenticationPrincipal UserPrincipal staff,
            @PathVariable String orderId,
            @Valid @RequestBody B2b2cDtos.OriginInspectRequest req) {
        return ResponseEntity.ok(b2b2cRelayService.originInspectAndStock(staff, orderId, req));
    }

    @PostMapping("/orders/{orderId}/origin-dispatch-dest")
    @PreAuthorize("hasAnyRole('ADMIN','OPERATIONS_STAFF')")
    public ResponseEntity<Map<String, Object>> originDispatchToDestHub(
            @AuthenticationPrincipal UserPrincipal staff,
            @PathVariable String orderId,
            @Valid @RequestBody B2b2cDtos.OriginDispatchDestRequest req) {
        return ResponseEntity.ok(b2b2cRelayService.originDispatchToDestHub(
                staff, orderId, req
        ));
    }

    @PostMapping("/orders/{orderId}/pickup-origin-hub")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<Map<String, Object>> pickupAtOriginHub(
            @AuthenticationPrincipal UserPrincipal driver,
            @PathVariable String orderId) {
        return ResponseEntity.ok(b2b2cRelayService.pickupAtOriginHub(driver, orderId));
    }

    @PostMapping("/orders/{orderId}/dropoff-dest-hub")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<Map<String, Object>> dropoffAtDestHub(
            @AuthenticationPrincipal UserPrincipal driver,
            @PathVariable String orderId) {
        return ResponseEntity.ok(b2b2cRelayService.dropoffAtDestHub(driver, orderId));
    }

    @PostMapping("/orders/{orderId}/dest-inspect-stock")
    @PreAuthorize("hasAnyRole('ADMIN','OPERATIONS_STAFF')")
    public ResponseEntity<Map<String, Object>> destInspectAndStock(
            @AuthenticationPrincipal UserPrincipal staff,
            @PathVariable String orderId,
            @Valid @RequestBody B2b2cDtos.DestInspectRequest req) {
        return ResponseEntity.ok(b2b2cRelayService.destInspectAndStock(staff, orderId, req));
    }

    @PostMapping("/orders/{orderId}/dest-publish-lastmile")
    @PreAuthorize("hasAnyRole('ADMIN','OPERATIONS_STAFF')")
    public ResponseEntity<Map<String, Object>> destPublishLastMile(
            @AuthenticationPrincipal UserPrincipal staff,
            @PathVariable String orderId,
            @RequestBody(required = false) B2b2cDtos.PublishLastMileRequest req) {
        return ResponseEntity.ok(b2b2cRelayService.destPublishLastMile(
                staff, orderId, req != null ? req.driver3Id() : null
        ));
    }

    @PostMapping("/orders/{orderId}/lastmile-pickup")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<Map<String, Object>> lastMilePickup(
            @AuthenticationPrincipal UserPrincipal driver,
            @PathVariable String orderId) {
        return ResponseEntity.ok(b2b2cRelayService.lastMilePickupFromDestHub(driver, orderId));
    }

    @PostMapping("/orders/{orderId}/deliver")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<Map<String, Object>> deliver(
            @AuthenticationPrincipal UserPrincipal driver,
            @PathVariable String orderId,
            @RequestBody(required = false) B2b2cDtos.DeliverRequest req) {
        B2b2cDtos.DeliverRequest safeReq = req != null ? req : new B2b2cDtos.DeliverRequest(null, true, null, null);
        return ResponseEntity.ok(b2b2cRelayService.deliverToCustomer(driver, orderId, safeReq));
    }
}
