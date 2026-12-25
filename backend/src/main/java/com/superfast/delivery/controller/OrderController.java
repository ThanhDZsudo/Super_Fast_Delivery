package com.superfast.delivery.controller;

import com.superfast.delivery.dto.OrderDtos;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.security.UserPrincipal;
import com.superfast.delivery.service.OrderService;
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
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;

    public OrderController(OrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<List<OrderEntity>> list(@AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(orderService.listOrdersForUser(principal));
    }

    @PostMapping
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<OrderEntity> createSingle(
            @AuthenticationPrincipal UserPrincipal customer,
            @Valid @RequestBody OrderDtos.CreateOrderRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(orderService.createSingleOrder(customer, req));
    }

    @PostMapping("/import")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<List<OrderEntity>> importBulk(
            @AuthenticationPrincipal UserPrincipal customer,
            @Valid @RequestBody OrderDtos.BulkImportOrdersRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(orderService.importOrders(customer, req));
    }

    @PatchMapping("/{orderId}/receiver")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<OrderEntity> updateReceiver(
            @AuthenticationPrincipal UserPrincipal customer,
            @PathVariable String orderId,
            @Valid @RequestBody OrderDtos.UpdateReceiverRequest req) {
        return ResponseEntity.ok(orderService.updateOrderReceiver(customer, orderId, req));
    }

    @PostMapping("/{orderId}/cancel")
    @PreAuthorize("hasRole('CUSTOMER')")
    public ResponseEntity<OrderEntity> cancel(
            @AuthenticationPrincipal UserPrincipal customer,
            @PathVariable String orderId) {
        return ResponseEntity.ok(orderService.cancelOrder(customer, orderId));
    }
}
