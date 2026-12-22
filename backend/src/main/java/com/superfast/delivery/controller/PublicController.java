package com.superfast.delivery.controller;

import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.PricingRuleRepository;
import com.superfast.delivery.repository.ProvinceRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.repository.SurchargeConfigRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api/public")
public class PublicController {

    private final ProvinceRepository provinceRepository;
    private final HubRepository hubRepository;
    private final PricingRuleRepository pricingRuleRepository;
    private final SurchargeConfigRepository surchargeConfigRepository;
    private final OrderRepository orderRepository;
    private final ShipmentLegRepository legRepository;
    private final OrderStatusHistoryRepository historyRepository;

    public PublicController(
            ProvinceRepository provinceRepository,
            HubRepository hubRepository,
            PricingRuleRepository pricingRuleRepository,
            SurchargeConfigRepository surchargeConfigRepository,
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository) {
        this.provinceRepository = provinceRepository;
        this.hubRepository = hubRepository;
        this.pricingRuleRepository = pricingRuleRepository;
        this.surchargeConfigRepository = surchargeConfigRepository;
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
    }

    @GetMapping("/bootstrap")
    public ResponseEntity<Map<String, Object>> bootstrap() {
        return ResponseEntity.ok(Map.of(
                "brand", "Super Fast Delivery",
                "provinces", provinceRepository.findAll(),
                "hubs", hubRepository.findAll(),
                "pricingRules", pricingRuleRepository.findAll(),
                "surchargeConfigs", surchargeConfigRepository.findAll()
        ));
    }

    @GetMapping("/tracking/{waybillCode}")
    public ResponseEntity<Map<String, Object>> trackWaybill(@PathVariable String waybillCode) {
        OrderEntity ord = orderRepository.findByWaybillCodeIgnoreCase(waybillCode.trim())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy mã vận đơn: " + waybillCode));

        return ResponseEntity.ok(Map.of(
                "waybillCode", ord.getWaybillCode(),
                "status", ord.getStatus(),
                "senderName", ord.getSenderName(),
                "senderPhone", maskPhone(ord.getSenderPhone()),
                "receiverName", ord.getReceiverName(),
                "receiverPhone", maskPhone(ord.getReceiverPhone()),
                "etaLabel", ord.getEtaLabel(),
                "legs", legRepository.findAllByOrderIdOrderByLegSequenceAsc(ord.getId()),
                "histories", historyRepository.findAllByOrderIdOrderByCreatedAtDesc(ord.getId())
        ));
    }

    private static String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) return "***";
        return phone.substring(0, 3) + "***" + phone.substring(phone.length() - 4);
    }
}
