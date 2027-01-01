package com.superfast.delivery;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.entity.InvoiceEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.repository.CustomerProfileRepository;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.InvoiceRepository;
import com.superfast.delivery.repository.ManifestRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.SavedAddressRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.service.RateLimitService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:superfast_mobile_sync;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "app.super-admin.email=test-superadmin@superfast.vn",
        "app.super-admin.password=TestSuperAdmin@2026!"
})
class MobilePortalSyncTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private RateLimitService rateLimitService;
    @Autowired private SavedAddressRepository savedAddressRepository;
    @Autowired private InvoiceRepository invoiceRepository;
    @Autowired private CustomerProfileRepository customerProfileRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private ShipmentLegRepository legRepository;
    @Autowired private DriverProfileRepository driverProfileRepository;
    @Autowired private HubRepository hubRepository;
    @Autowired private ManifestRepository manifestRepository;
    @MockitoBean private JavaMailSender javaMailSender;

    @BeforeEach
    void clearRateLimit() {
        rateLimitService.clearAllInMemory();
    }

    private String loginJwt(String identifier, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", identifier,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).path("token").asText();
    }

    @Test
    @Order(1)
    void customerAddressesCrudAndIdorIsolation() throws Exception {
        String cust1Jwt = loginJwt("khachhang01@superfast.vn", "SfdCustomer@2026!");
        String cust2Jwt = loginJwt("khachhang02@superfast.vn", "SfdCustomer@2026!");

        mockMvc.perform(get("/api/customer/addresses")
                        .header("Authorization", "Bearer " + cust1Jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].provinceId").isNotEmpty());

        MvcResult createdRes = mockMvc.perform(post("/api/customer/addresses")
                        .header("Authorization", "Bearer " + cust1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "label", "Kho Mobile Q1",
                                "contactName", "Anh Minh",
                                "phone", "0912345678",
                                "provinceId", "prov-hcm",
                                "ward", "Phường Bến Nghé",
                                "streetAddress", "68 Nguyễn Huệ",
                                "lat", 10.7731,
                                "lng", 106.7030,
                                "defaultAddress", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.label").value("Kho Mobile Q1"))
                .andExpect(jsonPath("$.defaultAddress").value(true))
                .andReturn();
        String addrId = objectMapper.readTree(createdRes.getResponse().getContentAsString()).path("id").asText();

        mockMvc.perform(put("/api/customer/addresses/" + addrId)
                        .header("Authorization", "Bearer " + cust1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "label", "Kho Mobile Q1 Updated",
                                "contactName", "Anh Minh",
                                "phone", "0912345678",
                                "provinceId", "prov-hcm",
                                "ward", "Phường Bến Nghé",
                                "streetAddress", "72 Nguyễn Huệ",
                                "lat", 10.7735,
                                "lng", 106.7032,
                                "defaultAddress", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.streetAddress").value("72 Nguyễn Huệ"));

        // IDOR guard: Customer 2 cannot modify or delete Customer 1's address
        mockMvc.perform(delete("/api/customer/addresses/" + addrId)
                        .header("Authorization", "Bearer " + cust2Jwt))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/customer/addresses/" + addrId + "/default")
                        .header("Authorization", "Bearer " + cust2Jwt))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/customer/addresses/" + addrId)
                        .header("Authorization", "Bearer " + cust1Jwt))
                .andExpect(status().isOk());
        assertThat(savedAddressRepository.findById(addrId)).isEmpty();
    }

    @Test
    @Order(2)
    void customerWalletAndMockInvoicePaymentWithIdorGuard() throws Exception {
        String ent3Jwt = loginJwt("khachhang03@superfast.vn", "SfdCustomer@2026!");
        String cust2Jwt = loginJwt("khachhang02@superfast.vn", "SfdCustomer@2026!");

        InvoiceEntity inv = new InvoiceEntity();
        inv.setId("inv-mob-test-01");
        inv.setInvoiceCode("INV-MOB-001");
        inv.setCustomerId("user-cust-03");
        inv.setPeriodLabel("Kỳ T01/2027");
        inv.setAmount(BigDecimal.valueOf(2_500_000));
        inv.setStatus("UNPAID");
        inv.setPaymentGateway("VNPAY");
        inv.setHmacVerified(false);
        invoiceRepository.save(inv);

        mockMvc.perform(get("/api/customer/wallet")
                        .header("Authorization", "Bearer " + ent3Jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.tier").value("ENTERPRISE"))
                .andExpect(jsonPath("$.profile.maskedBankAccount").value(org.hamcrest.Matchers.containsString("*")))
                .andExpect(jsonPath("$.settlements[*].bankAccount").value(org.hamcrest.Matchers.everyItem(org.hamcrest.Matchers.containsString("*"))))
                .andExpect(jsonPath("$.invoices[?(@.id=='inv-mob-test-01')].status").value("UNPAID"));

        // Customer 2 cannot pay Customer 3's invoice
        mockMvc.perform(post("/api/customer/invoices/inv-mob-test-01/pay-mock")
                        .header("Authorization", "Bearer " + cust2Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"gateway\":\"VNPAY\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/customer/invoices/inv-mob-test-01/pay-mock")
                        .header("Authorization", "Bearer " + ent3Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"gateway\":\"VNPAY\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invoice.status").value("PAID"))
                .andExpect(jsonPath("$.invoice.hmacVerified").value(true));

        assertThat(customerProfileRepository.findByUserId("user-cust-03").orElseThrow().getCurrentDebt())
                .isEqualByComparingTo(BigDecimal.valueOf(10_000_000));
    }

    @Test
    @Order(3)
    void driverAvailabilityRouteSelectAndSyncOrderSummaries() throws Exception {
        String custJwt = loginJwt("khachhang01@superfast.vn", "SfdCustomer@2026!");
        String opsJwt = loginJwt("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String drv1Jwt = loginJwt("taixe01@superfast.vn", "SfdDriver@2026!");
        String drv2Jwt = loginJwt("taixe02@superfast.vn", "SfdDriver@2026!");

        // Create a B2B2C order & originApprove without preassigning driver (open pool)
        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("originProvinceId", "prov-hn"),
                                Map.entry("destProvinceId", "prov-dn"),
                                Map.entry("senderName", "Shop Mobile"),
                                Map.entry("senderPhone", "0912345678"),
                                Map.entry("senderAddress", "144 Xuân Thủy, Hà Nội"),
                                Map.entry("receiverName", "Khách Đà Nẵng"),
                                Map.entry("receiverPhone", "0987654321"),
                                Map.entry("receiverAddress", "99 Lê Duẩn, Đà Nẵng"),
                                Map.entry("lengthCm", 30),
                                Map.entry("widthCm", 20),
                                Map.entry("heightCm", 15),
                                Map.entry("actualWeightKg", 4.0),
                                Map.entry("cargoType", "NORMAL"),
                                Map.entry("serviceSpeed", "FAST"),
                                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                                Map.entry("feePayer", "SENDER"),
                                Map.entry("vehicleType", "VAN"),
                                Map.entry("pricingModel", "ZONE_WEIGHT"),
                                Map.entry("declaredValue", 0),
                                Map.entry("codAmount", 550000)
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String orderId = objectMapper.readTree(createRes.getResponse().getContentAsString()).path("id").asText();

        MvcResult appRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andReturn();
        String legId = objectMapper.readTree(appRes.getResponse().getContentAsString()).path("activeLeg").path("id").asText();

        // Sync snapshot returns safe orderSummaries for open leg before accept
        mockMvc.perform(get("/api/b2b2c/sync")
                        .header("Authorization", "Bearer " + drv1Jwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.orderSummaries['" + orderId + "'].senderAddress").value("144 Xuân Thủy, Hà Nội"))
                .andExpect(jsonPath("$.orderSummaries['" + orderId + "'].codAmount").value(550000));

        mockMvc.perform(patch("/api/driver/availability")
                        .header("Authorization", "Bearer " + drv1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"available\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false));

        // Driver 1 accepts leg, saves route; Driver 2 gets 403 trying to set route on Driver 1's leg
        mockMvc.perform(post("/api/b2b2c/legs/" + legId + "/accept")
                        .header("Authorization", "Bearer " + drv1Jwt))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/driver/legs/" + legId + "/route")
                        .header("Authorization", "Bearer " + drv2Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selectedRouteName\":\"Cầu Giấy - Vành đai 3\",\"selectedDistanceKm\":14.2,\"selectedEtaMinutes\":32}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/driver/legs/" + legId + "/route")
                        .header("Authorization", "Bearer " + drv1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"selectedRouteName\":\"Cầu Giấy - Vành đai 3\",\"selectedDistanceKm\":14.2,\"selectedEtaMinutes\":32}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.selectedRouteName").value("Cầu Giấy - Vành đai 3"));
    }

    @Test
    @Order(4)
    void driverFailDeliveryAndOpsRescheduleCapAndReturn() throws Exception {
        String custJwt = loginJwt("khachhang01@superfast.vn", "SfdCustomer@2026!");
        String drv1Jwt = loginJwt("taixe01@superfast.vn", "SfdDriver@2026!");
        String drv2Jwt = loginJwt("taixe02@superfast.vn", "SfdDriver@2026!");
        String opsJwt = loginJwt("nhanvien01@superfast.vn", "SfdStaff@2026!");

        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("originProvinceId", "prov-hn"),
                                Map.entry("destProvinceId", "prov-hn"),
                                Map.entry("senderName", "Shop Nội Thành"),
                                Map.entry("senderPhone", "0912345678"),
                                Map.entry("senderAddress", "12 Cầu Giấy, Hà Nội"),
                                Map.entry("receiverName", "Khách Hoàn Kiếm"),
                                Map.entry("receiverPhone", "0987654322"),
                                Map.entry("receiverAddress", "50 Hàng Bài, Hà Nội"),
                                Map.entry("lengthCm", 20),
                                Map.entry("widthCm", 15),
                                Map.entry("heightCm", 10),
                                Map.entry("actualWeightKg", 2.0),
                                Map.entry("cargoType", "NORMAL"),
                                Map.entry("serviceSpeed", "FAST"),
                                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                                Map.entry("feePayer", "SENDER"),
                                Map.entry("vehicleType", "MOTORBIKE"),
                                Map.entry("pricingModel", "ZONE_WEIGHT"),
                                Map.entry("deliveryDistanceKm", 8.0)
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        OrderEntity createdOrd = objectMapper.readValue(createRes.getResponse().getContentAsString(), OrderEntity.class);
        String orderId = createdOrd.getId();

        // Fail before dispatch / while CREATED must be blocked (400/403)
        mockMvc.perform(post("/api/driver/orders/" + orderId + "/fail")
                        .header("Authorization", "Bearer " + drv1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Thử đánh thất bại khi chưa xuất giao\"}"))
                .andExpect(status().is4xxClientError());

        // Move order into delivery and assign leg to taixe01
        mockMvc.perform(post("/api/ops/scan")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("waybillCode", createdOrd.getWaybillCode(), "mode", "INBOUND"))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/ops/scan")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("waybillCode", createdOrd.getWaybillCode(), "mode", "INBOUND"))))
                .andExpect(status().isOk());
        OrderEntity ordForDelivery = orderRepository.findById(orderId).orElseThrow();
        ordForDelivery.setStatus("OUT_FOR_DELIVERY");
        orderRepository.save(ordForDelivery);
        String drv1ProfileId = driverProfileRepository.findAll().stream()
                .filter(d -> "user-drv-01".equals(d.getUserId()))
                .findFirst().orElseThrow().getId();
        var orderLegs = legRepository.findAllByOrderIdOrderByLegSequenceAsc(orderId);
        orderLegs.get(0).setDriverId(drv1ProfileId);
        legRepository.save(orderLegs.get(0));

        // IDOR check: Driver 2 cannot fail Driver 1's order -> 403
        mockMvc.perform(post("/api/driver/orders/" + orderId + "/fail")
                        .header("Authorization", "Bearer " + drv2Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Tài xế khác bấm nhầm\"}"))
                .andExpect(status().isForbidden());

        // Fail twice (< 3) -> Ops can reschedule
        for (int i = 1; i <= 2; i++) {
            mockMvc.perform(post("/api/driver/orders/" + orderId + "/fail")
                            .header("Authorization", "Bearer " + drv1Jwt)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"reason\":\"Khách không nghe máy lần " + i + "\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.failedAttempts").value(i))
                    .andExpect(jsonPath("$.status").value("DELIVERY_FAILED"));
            if (i < 2) {
                mockMvc.perform(post("/api/ops/orders/" + orderId + "/reschedule")
                                .header("Authorization", "Bearer " + opsJwt))
                        .andExpect(status().isOk());
            }
        }

        mockMvc.perform(post("/api/ops/orders/" + orderId + "/reschedule")
                        .header("Authorization", "Bearer " + opsJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OUT_FOR_DELIVERY"));

        // 3rd failure locks reschedule AND rejects a 4th failure call
        mockMvc.perform(post("/api/driver/orders/" + orderId + "/fail")
                        .header("Authorization", "Bearer " + drv1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Khách từ chối nhận lần 3\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.failedAttempts").value(3));

        mockMvc.perform(post("/api/driver/orders/" + orderId + "/fail")
                        .header("Authorization", "Bearer " + drv1Jwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Vượt giới hạn lần 4\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/ops/orders/" + orderId + "/reschedule")
                        .header("Authorization", "Bearer " + opsJwt))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/ops/orders/" + orderId + "/return")
                        .header("Authorization", "Bearer " + opsJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RETURNING"));
    }

    @Test
    @Order(5)
    void opsGenericScanAndManifestLoadValidation() throws Exception {
        String opsJwt = loginJwt("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String custJwt = loginJwt("khachhang02@superfast.vn", "SfdCustomer@2026!");

        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("originProvinceId", "prov-hn"),
                                Map.entry("destProvinceId", "prov-dn"),
                                Map.entry("senderName", "Shop Kho Scan"),
                                Map.entry("senderPhone", "0912345679"),
                                Map.entry("senderAddress", "20 Láng Hạ, Hà Nội"),
                                Map.entry("receiverName", "Khách Scan"),
                                Map.entry("receiverPhone", "0988776655"),
                                Map.entry("receiverAddress", "10 Bạch Đằng, Đà Nẵng"),
                                Map.entry("lengthCm", 40),
                                Map.entry("widthCm", 30),
                                Map.entry("heightCm", 20),
                                Map.entry("actualWeightKg", 5.0),
                                Map.entry("cargoType", "NORMAL"),
                                Map.entry("serviceSpeed", "STANDARD"),
                                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                                Map.entry("feePayer", "SENDER"),
                                Map.entry("vehicleType", "TRUCK_2T"),
                                Map.entry("pricingModel", "ZONE_WEIGHT")
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        OrderEntity created = objectMapper.readValue(createRes.getResponse().getContentAsString(), OrderEntity.class);

        MvcResult scan1 = mockMvc.perform(post("/api/ops/scan")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", created.getWaybillCode(),
                                "mode", "INBOUND"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.status").value("IN_ORIGIN_HUB"))
                .andReturn();
        int stockAfterScan1 = objectMapper.readTree(scan1.getResponse().getContentAsString()).path("hubStockCount").asInt();

        // Duplicate INBOUND scan on already-IN_ORIGIN_HUB order must NOT inflate stock
        mockMvc.perform(post("/api/ops/scan")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", created.getWaybillCode(),
                                "mode", "INBOUND"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hubStockCount").value(stockAfterScan1));

        String truckDriverId = driverProfileRepository.findAll().stream()
                .filter(d -> "TRUCK_2T".equals(d.getVehicleType()) || "TRUCK_5T".equals(d.getVehicleType()))
                .findFirst().orElseThrow().getId();
        String originHubId = hubRepository.findAllByProvinceIdAndActiveTrue("prov-hn").get(0).getId();
        String destHubId = hubRepository.findAllByProvinceIdAndActiveTrue("prov-dn").get(0).getId();

        // Same-hub & duplicate orderIds manifest must fail 400
        mockMvc.perform(post("/api/ops/manifests")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "originHubId", originHubId,
                                "destHubId", originHubId,
                                "driverId", truckDriverId,
                                "orderIds", List.of(created.getId())
                        ))))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/ops/manifests")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "originHubId", originHubId,
                                "destHubId", destHubId,
                                "driverId", truckDriverId,
                                "orderIds", List.of(created.getId(), created.getId())
                        ))))
                .andExpect(status().isBadRequest());

        MvcResult mRes = mockMvc.perform(post("/api/ops/manifests")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "originHubId", originHubId,
                                "destHubId", destHubId,
                                "driverId", truckDriverId,
                                "orderIds", List.of(created.getId())
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.manifest.status").value("PACKING"))
                .andReturn();
        String manifestId = objectMapper.readTree(mRes.getResponse().getContentAsString()).path("manifest").path("id").asText();

        // Reject cancelled orders & motorbike drivers on manifest
        OrderEntity cancelledOrder = orderRepository.findAll().stream()
                .filter(o -> "CANCELLED".equals(o.getStatus()))
                .findFirst().orElse(null);
        if (cancelledOrder != null) {
            mockMvc.perform(post("/api/ops/manifests")
                            .header("Authorization", "Bearer " + opsJwt)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "originHubId", originHubId,
                                    "destHubId", destHubId,
                                    "driverId", truckDriverId,
                                    "orderIds", List.of(cancelledOrder.getId())
                            ))))
                    .andExpect(status().isBadRequest());
        }
        String motorbikeDriverId = driverProfileRepository.findAll().stream()
                .filter(d -> "MOTORBIKE".equals(d.getVehicleType()))
                .findFirst().orElseThrow().getId();
        mockMvc.perform(post("/api/ops/manifests")
                        .header("Authorization", "Bearer " + opsJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "originHubId", originHubId,
                                "destHubId", destHubId,
                                "driverId", motorbikeDriverId,
                                "orderIds", List.of(created.getId())
                        ))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/ops/manifests/" + manifestId + "/seal")
                        .header("Authorization", "Bearer " + opsJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.manifest.status").value("IN_TRANSIT"));
        assertThat(orderRepository.findById(created.getId()).orElseThrow().getStatus()).isEqualTo("LINEHAUL_IN_TRANSIT");

        mockMvc.perform(post("/api/ops/manifests/" + manifestId + "/arrive")
                        .header("Authorization", "Bearer " + opsJwt))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.manifest.status").value("ARRIVED"));
        assertThat(orderRepository.findById(created.getId()).orElseThrow().getStatus()).isEqualTo("IN_DEST_HUB");
    }
}
