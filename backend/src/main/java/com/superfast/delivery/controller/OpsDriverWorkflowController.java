package com.superfast.delivery.controller;

import com.superfast.delivery.dto.OpsDriverDtos;
import com.superfast.delivery.entity.DriverProfileEntity;
import com.superfast.delivery.entity.ManifestEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.ShipmentLegEntity;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.OpsDriverWorkflowService;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
public class OpsDriverWorkflowController {

    private final OpsDriverWorkflowService workflowService;

    public OpsDriverWorkflowController(OpsDriverWorkflowService workflowService) {
        this.workflowService = workflowService;
    }

    @PatchMapping("/api/driver/availability")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<DriverProfileEntity> setAvailability(
            @AuthenticationPrincipal UserPrincipal driver,
            @Valid @RequestBody OpsDriverDtos.AvailabilityRequest req) {
        return ResponseEntity.ok(workflowService.setAvailability(driver, req.available()));
    }

    @PostMapping("/api/driver/legs/{legId}/route")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<ShipmentLegEntity> selectRoute(
            @AuthenticationPrincipal UserPrincipal driver,
            @PathVariable String legId,
            @Valid @RequestBody OpsDriverDtos.SelectRouteRequest req) {
        return ResponseEntity.ok(workflowService.selectLegRoute(driver, legId, req));
    }

    @PostMapping("/api/driver/orders/{orderId}/fail")
    @PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
    public ResponseEntity<OrderEntity> markFailed(
            @AuthenticationPrincipal UserPrincipal driver,
            @PathVariable String orderId,
            @Valid @RequestBody OpsDriverDtos.DriverFailRequest req) {
        return ResponseEntity.ok(workflowService.markDeliveryFailed(driver, orderId, req));
    }

    @PostMapping("/api/ops/scan")
    @PreAuthorize("hasAnyRole('OPERATIONS_STAFF','ADMIN')")
    public ResponseEntity<Map<String, Object>> scanOrder(
            @AuthenticationPrincipal UserPrincipal staff,
            @Valid @RequestBody OpsDriverDtos.OpsScanRequest req) {
        return ResponseEntity.ok(workflowService.scanOrderInOut(staff, req));
    }

    @GetMapping("/api/ops/manifests")
    @PreAuthorize("hasAnyRole('OPERATIONS_STAFF','ADMIN')")
    public ResponseEntity<List<ManifestEntity>> listManifests() {
        return ResponseEntity.ok(workflowService.listManifests());
    }

    @PostMapping("/api/ops/manifests")
    @PreAuthorize("hasAnyRole('OPERATIONS_STAFF','ADMIN')")
    public ResponseEntity<Map<String, Object>> createManifest(
            @AuthenticationPrincipal UserPrincipal staff,
            @Valid @RequestBody OpsDriverDtos.CreateManifestRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.createManifest(staff, req));
    }

    @PostMapping("/api/ops/manifests/{id}/seal")
    @PreAuthorize("hasAnyRole('OPERATIONS_STAFF','ADMIN')")
    public ResponseEntity<Map<String, Object>> sealManifest(
            @AuthenticationPrincipal UserPrincipal staff,
            @PathVariable String id) {
        return ResponseEntity.ok(workflowService.sealManifest(staff, id));
    }

    @PostMapping("/api/ops/manifests/{id}/arrive")
    @PreAuthorize("hasAnyRole('OPERATIONS_STAFF','ADMIN')")
    public ResponseEntity<Map<String, Object>> arriveManifest(
            @AuthenticationPrincipal UserPrincipal staff,
            @PathVariable String id) {
        return ResponseEntity.ok(workflowService.arriveManifest(staff, id));
    }

    @PostMapping("/api/ops/orders/{orderId}/reschedule")
    @PreAuthorize("hasAnyRole('OPERATIONS_STAFF','ADMIN')")
    public ResponseEntity<OrderEntity> rescheduleOrder(
            @AuthenticationPrincipal UserPrincipal staff,
            @PathVariable String orderId) {
        return ResponseEntity.ok(workflowService.rescheduleFailedOrder(staff, orderId));
    }

    @PostMapping("/api/ops/orders/{orderId}/return")
    @PreAuthorize("hasAnyRole('OPERATIONS_STAFF','ADMIN')")
    public ResponseEntity<OrderEntity> returnOrder(
            @AuthenticationPrincipal UserPrincipal staff,
            @PathVariable String orderId) {
        return ResponseEntity.ok(workflowService.triggerReturnOrder(staff, orderId));
    }
}
