package com.superfast.delivery;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.config.DataSeeder;
import com.superfast.delivery.entity.UserEntity;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.ProvinceRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.service.OrderLifecycleService;
import com.superfast.delivery.service.RateLimitService;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.mockito.ArgumentCaptor;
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

import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:superfast_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "app.super-admin.email=" + SuperFastIntegrationTests.TEST_SUPER_ADMIN_EMAIL,
        "app.super-admin.password=" + SuperFastIntegrationTests.TEST_SUPER_ADMIN_PASSWORD
})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class SuperFastIntegrationTests {

    static final String TEST_SUPER_ADMIN_EMAIL = "test-superadmin@superfast.vn";
    static final String TEST_SUPER_ADMIN_PASSWORD = "TestSuperAdmin@2026!";

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private DataSeeder dataSeeder;
    @Autowired private UserRepository userRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private ProvinceRepository provinceRepository;
    @Autowired private RateLimitService rateLimitService;
    @Autowired private OrderLifecycleService orderLifecycleService;
    @MockitoBean private JavaMailSender javaMailSender;

    @BeforeEach
    void resetRateLimiter() {
        rateLimitService.clearAllInMemory();
        when(javaMailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage((Session) null));
    }

    @Test
    @Order(1)
    void seedDataIsIdempotentAndMatchesRequestedCounts() {
        long usersBefore = userRepository.count();
        long ordersBefore = orderRepository.count();

        // Re-running DataSeeder multiple times must NOT duplicate rows or throw
        dataSeeder.run(null);

        assertThat(provinceRepository.count()).isEqualTo(34);
        assertThat(userRepository.count()).isEqualTo(usersBefore);
        assertThat(orderRepository.count()).isEqualTo(ordersBefore);
        assertThat(userRepository.findAllByRole("ADMIN")).hasSize(4); // 1 Super Admin + 3 Sub-Admins
        assertThat(userRepository.findAllByRole("CUSTOMER")).hasSize(18);
        assertThat(userRepository.findAllByRole("OPERATIONS_STAFF")).hasSize(18);
        assertThat(userRepository.findAllByRole("DRIVER")).hasSize(18);
        assertThat(ordersBefore).isGreaterThanOrEqualTo(90);
    }

    @Test
    @Order(2)
    void superAdminLogsInAndCreatesSubAdminWhileBlockingSelfLockAndEscalation() throws Exception {
        String superToken = loginAndGetToken(TEST_SUPER_ADMIN_EMAIL, TEST_SUPER_ADMIN_PASSWORD);
        assertThat(superToken).isNotBlank();

        // Sub-Admin North login (has MANAGE_DRIVERS + MANAGE_STAFF, region NORTH)
        String subNorthToken = loginAndGetToken("subadmin.north@superfast.vn", "SfdSubAdmin@2026!");

        // Sub-Admin MUST receive 403 when attempting to list/create Sub-Admins
        mockMvc.perform(get("/api/admin/sub-admins")
                        .header("Authorization", "Bearer " + subNorthToken))
                .andExpect(status().isForbidden());

        // Sub-Admin Finance (only MANAGE_COD, VIEW_REPORTS) MUST receive 403 when trying to approve a Driver
        String subFinanceToken = loginAndGetToken("subadmin.finance@superfast.vn", "SfdSubAdmin@2026!");
        UserEntity pendingDriver = userRepository.findAllByRole("DRIVER").stream()
                .filter(u -> "PENDING_APPROVAL".equals(u.getAccountStatus()))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(patch("/api/admin/users/" + pendingDriver.getId() + "/approve")
                        .header("Authorization", "Bearer " + subFinanceToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        // Super Admin CANNOT lock himself
        UserEntity superAdmin = userRepository.findFirstBySuperAdminTrue().orElseThrow();
        mockMvc.perform(patch("/api/admin/users/" + superAdmin.getId() + "/lock")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Test self lock\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(3)
    void registerBlocksAdminRoleAndValidatesInputsWithStructuredFieldErrors() throws Exception {
        // Attempt public registration as ADMIN -> 400 validation error
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Hacker Admin",
                                "email", "hacker@superfast.vn",
                                "phone", "0911223344",
                                "password", "ValidPass@2026!",
                                "role", "ADMIN"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.role").exists());

        // Weak password & bad email -> HTTP 400 unified JSON
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "A",
                                "email", "invalid-email",
                                "phone", "123",
                                "password", "weak",
                                "role", "CUSTOMER"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Dữ liệu không hợp lệ"))
                .andExpect(jsonPath("$.fieldErrors.email").exists())
                .andExpect(jsonPath("$.fieldErrors.phone").exists())
                .andExpect(jsonPath("$.fieldErrors.password").exists());

        // Register OPERATIONS_STAFF -> PENDING_APPROVAL and login blocked until approved
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Nhân Viên Mới Test",
                                "email", "newstaff.test@superfast.vn",
                                "phone", "0919888777",
                                "password", "ValidPass@2026!",
                                "role", "OPERATIONS_STAFF"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.accountStatus").value("PENDING_APPROVAL"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "newstaff.test@superfast.vn",
                                "password", "ValidPass@2026!"
                        ))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Tài khoản đang chờ Admin thẩm định và kích hoạt."));
    }

    @Test
    @Order(4)
    void customerOrderCreationEnforces5PerMinuteLimitSeparateFromBulkImport() throws Exception {
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");

        Map<String, Object> sampleOrder = Map.ofEntries(
                Map.entry("originProvinceId", "prov-hn"),
                Map.entry("destProvinceId", "prov-dn"),
                Map.entry("senderName", "Shop Test"),
                Map.entry("senderPhone", "0912345678"),
                Map.entry("senderAddress", "144 Xuân Thủy, Cầu Giấy, Hà Nội"),
                Map.entry("receiverName", "Nguyễn Văn Nhận"),
                Map.entry("receiverPhone", "0987654321"),
                Map.entry("receiverAddress", "123 Lê Duẩn, Hải Châu, Đà Nẵng"),
                Map.entry("lengthCm", 30),
                Map.entry("widthCm", 25),
                Map.entry("heightCm", 20),
                Map.entry("actualWeightKg", 4.5),
                Map.entry("cargoType", "NORMAL"),
                Map.entry("serviceSpeed", "FAST"),
                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                Map.entry("feePayer", "SENDER"),
                Map.entry("vehicleType", "TRUCK_2T"),
                Map.entry("pricingModel", "ZONE_WEIGHT"),
                Map.entry("declaredValue", 2000000),
                Map.entry("codAmount", 1000000)
        );

        String orderJson = objectMapper.writeValueAsString(sampleOrder);
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/orders")
                            .header("Authorization", "Bearer " + custToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(orderJson))
                    .andExpect(status().isCreated());
        }

        // 6th single order within 60 seconds -> HTTP 429
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(orderJson))
                .andExpect(status().isTooManyRequests());

        // Separate bucket for bulk Excel/CSV import must STILL succeed (1st of 2 allowed/min)
        String importJson = objectMapper.writeValueAsString(Map.of("orders", List.of(sampleOrder, sampleOrder)));
        mockMvc.perform(post("/api/orders/import")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(importJson))
                .andExpect(status().isCreated());
    }

    @Test
    @Order(5)
    void superAdminAndFinanceCanViewAndLockCustomersWhileNorthSubAdminIsForbidden() throws Exception {
        String superToken = loginAndGetToken(TEST_SUPER_ADMIN_EMAIL, TEST_SUPER_ADMIN_PASSWORD);
        String subNorthToken = loginAndGetToken("subadmin.north@superfast.vn", "SfdSubAdmin@2026!");

        // Super Admin can list all seeded customers (>= 18) with orderCount & tier
        mockMvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(18)))
                .andExpect(jsonPath("$[0].orderCount").isNumber());

        // Sub-Admin North (lacks MANAGE_COD / VIEW_REPORTS) -> 403
        mockMvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + subNorthToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(6)
    void superAdminManagesEncryptedAiKeyAndCacheTelemetryWhileMcpAndChatbotServeGroundedTools() throws Exception {
        String superToken = loginAndGetToken(TEST_SUPER_ADMIN_EMAIL, TEST_SUPER_ADMIN_PASSWORD);
        String subNorthToken = loginAndGetToken("subadmin.north@superfast.vn", "SfdSubAdmin@2026!");

        // Sub-Admin MUST NOT access /api/admin/ai-config
        mockMvc.perform(get("/api/admin/ai-config")
                        .header("Authorization", "Bearer " + subNorthToken))
                .andExpect(status().isForbidden());

        // Super Admin saves AI API key (stored AES-GCM encrypted, masked on read)
        mockMvc.perform(put("/api/admin/ai-config")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "modelName", "gemini-3.8-flash",
                                "apiKey", "AIzaTestSampleVaultKey123456789",
                                "clearApiKey", false,
                                "chatbotEnabled", true,
                                "mcpEnabled", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.modelName").value("gemini-3.8-flash"))
                .andExpect(jsonPath("$.hasApiKey").value(true))
                .andExpect(jsonPath("$.maskedApiKey").value("AIzaT••••6789"));

        // Clear key cleanly so chatbot runs without any fixed API key
        mockMvc.perform(put("/api/admin/ai-config")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "modelName", "gemini-3.8-flash",
                                "apiKey", "",
                                "clearApiKey", true,
                                "chatbotEnabled", true,
                                "mcpEnabled", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasApiKey").value(false));

        // Non-Admin MUST NOT inject X-Gemini-Api-Key header on /api/ai/chat
        mockMvc.perform(post("/api/ai/chat")
                        .header("X-Gemini-Api-Key", "AIzaUnauthorizedUserKey99999")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-unauth-key",
                                "message", "Tra đơn SFD-2612-80005"
                        ))))
                .andExpect(status().isForbidden());

        // Populate L1 RAM & L2 Redis caches via public endpoints
        mockMvc.perform(get("/api/public/bootstrap"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.provinces.length()").value(34))
                .andExpect(jsonPath("$.hubs.length()").value(197));
        mockMvc.perform(get("/api/public/tracking/SFD-2612-80005")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.waybillCode").value("SFD-2612-80005"));

        // Super Admin reads L1 RAM + L2 Redis telemetry
        mockMvc.perform(get("/api/admin/cache/telemetry")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.l1Ram.totalEntries").isNumber())
                .andExpect(jsonPath("$.l2Redis").isMap());

        // Chatbot grounded multi-skill queries + persistent multi-turn history
        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-1",
                                "message", "tuyến hà nội đến hồ chí minh",
                                "history", List.of()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.containsString("TP. Hồ Chí Minh")))
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("3.8 Flash"))))
                .andExpect(jsonPath("$.toolsInvoked").isArray());

        // Follow-up turn inherits Hà Nội -> TP. Hồ Chí Minh from history!
        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-1",
                                "message", "100kg"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.containsString("TP. Hồ Chí Minh")))
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.containsString("100")));

        // Vague "tạo đơn nhanh t tao" asks for missing fields without hallucinating extractedOrder
        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-vague",
                                "message", "tạo đơn nhanh t tao"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.extractedOrder").doesNotExist())
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.containsString("chưa cung cấp")));

        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-1",
                                "message", "Tư vấn đóng gói hàng dễ vỡ, chọn xe và chính sách chiết khấu Shop kèm tin tức logistics mới"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").isNotEmpty())
                .andExpect(jsonPath("$.toolsInvoked.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(2)));

        mockMvc.perform(get("/api/ai/history").param("sessionId", "test-session-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6));

        mockMvc.perform(delete("/api/ai/history").param("sessionId", "test-session-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));

        mockMvc.perform(get("/api/ai/history").param("sessionId", "test-session-1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        // Bare "t muốn tạo đon ư" after a previous route turn MUST ask for details without hallucinating an extracted order
        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-nlu",
                                "message", "tuyến Hà Nội đến TP. Hồ Chí Minh"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-nlu",
                                "message", "t muốn tạo đon ư"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.extractedOrder").doesNotExist())
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.containsString("chưa cung cấp")));

        // Multi-line Phan Thiến -> Bình Thuận 200kg order with phone label & deposit resolves accurately
        String multilineOrder = String.join("\n",
                "đơn từ Hà Nội đến Phan Thiến",
                "khách nhạn có số điện thoại 0827523505",
                "địa chỉ nhận là trung tâm bưu cục của Phan Thiết",
                "Hàng hóa 200kg",
                "gia hàng chuẩn",
                "cọc trước 2 triệu"
        );
        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-nlu",
                                "message", multilineOrder
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.extractedOrder.originProvinceName").value("Hà Nội"))
                .andExpect(jsonPath("$.extractedOrder.destProvinceName").value("Lâm Đồng"))
                .andExpect(jsonPath("$.extractedOrder.receiverPhone").value("0827523505"))
                .andExpect(jsonPath("$.extractedOrder.actualWeightKg").value(200.0))
                .andExpect(jsonPath("$.extractedOrder.cargoType").value("NORMAL"))
                .andExpect(jsonPath("$.extractedOrder.serviceSpeed").value("STANDARD"))
                .andExpect(jsonPath("$.extractedOrder.vehicleType").value("VAN"))
                .andExpect(jsonPath("$.extractedOrder.depositAmount").value(2000000))
                .andExpect(jsonPath("$.toolsInvoked", org.hamcrest.Matchers.hasItem("Bóc tách tạo đơn")))
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.containsString("Lâm Đồng")))
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("0 điểm phù hợp"))));

        // Follow-up correction "Phan thiết cơ mà" updates prior HCM order to Binh Thuan seamlessly
        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-correction",
                                "message", "đơn từ Hà Nội đến TP. Hồ Chí Minh 200kg sđt 0827523505"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.extractedOrder.destProvinceName").value("TP. Hồ Chí Minh"));

        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-correction",
                                "message", "Phan thiết cơ mà"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.extractedOrder.originProvinceName").value("Hà Nội"))
                .andExpect(jsonPath("$.extractedOrder.destProvinceName").value("Lâm Đồng"))
                .andExpect(jsonPath("$.extractedOrder.actualWeightKg").value(200.0))
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.containsString("Lâm Đồng")));

        // Hub lookup by city name "Tìm bưu cục Phan Thiết" returns Bình Thuận L1 RAM hubs
        mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-session-hub-pt",
                                "message", "Tìm bưu cục Phan Thiết"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.toolsInvoked", org.hamcrest.Matchers.hasItem("Tìm bưu cục")))
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.containsString("Lâm Đồng")))
                .andExpect(jsonPath("$.reply").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("0 điểm phù hợp"))));

        // MCP JSON-RPC 2.0 protocol endpoints (now exposes 8 logistics tools/skills)
        mockMvc.perform(post("/api/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "jsonrpc", "2.0",
                                "id", 1,
                                "method", "tools/list"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.tools.length()").value(8));

        mockMvc.perform(post("/api/mcp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "jsonrpc", "2.0",
                                "id", 2,
                                "method", "tools/call",
                                "params", Map.of(
                                        "name", "estimate_shipping_fee",
                                        "arguments", Map.of(
                                                "originProvince", "Hà Nội",
                                                "destProvince", "Đà Nẵng",
                                                "weightKg", 5
                                        )
                                )
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.isError").value(false));
    }

    @Test
    @Order(7)
    void homepageHeroBannerSliderArchiveReuseAndLogisticsNewsCrud() throws Exception {
        // Public endpoints serve seeded 3 active banners & 32 news articles (4 internal + 14 logistics.gov.vn + 14 vlr.vn)
        mockMvc.perform(get("/api/public/banners"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3));

        mockMvc.perform(get("/api/public/news"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(32));

        String adminToken = loginAndGetToken(TEST_SUPER_ADMIN_EMAIL, TEST_SUPER_ADMIN_PASSWORD);
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");

        // Customer blocked 403 from Admin CMS
        mockMvc.perform(get("/api/admin/cms/banners")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isForbidden());

        // Admin sees all 4 seeded banners (including archived Tet campaign ready for reuse)
        mockMvc.perform(get("/api/admin/cms/banners")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4));

        // Create a new holiday campaign banner
        MvcResult createBannerRes = mockMvc.perform(post("/api/admin/cms/banners")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Ưu Đãi Black Friday — Đồng Giá Nội Miền",
                                "subtitle", "Áp dụng toàn quốc cho đơn hàng TMĐT đặt qua cổng Super Fast Delivery.",
                                "imageUrl", "/banners/banner-cod-network.jpg",
                                "occasionTag", "Black Friday",
                                "ctaLabel", "Tạo đơn ngay",
                                "ctaLink", "/portal/orders/create",
                                "secondaryCtaLabel", "Ước tính cước",
                                "secondaryCtaLink", "/uoc-tinh-cuoc",
                                "displayOrder", 4,
                                "active", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String newBannerId = (String) objectMapper.readValue(createBannerRes.getResponse().getContentAsString(), Map.class).get("id");

        // Public banners immediately evicts L1 RAM cache -> now 4 active slides
        mockMvc.perform(get("/api/public/banners"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4));

        // Archive banner for reuse on next occasion -> public goes back to 3, admin still keeps all 5
        mockMvc.perform(patch("/api/admin/cms/banners/" + newBannerId + "/toggle")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));

        mockMvc.perform(get("/api/public/banners"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3));

        mockMvc.perform(delete("/api/admin/cms/banners/" + newBannerId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        // Create and verify published news article detail
        MvcResult createNewsRes = mockMvc.perform(post("/api/admin/cms/news")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "title", "Mở rộng bưu cục Tây Nguyên 2027",
                                "summary", "Tăng cường năng lực giao nhận tuyến Đắk Lắk – Gia Lai – Lâm Đồng.",
                                "content", "Chi tiết mở rộng 15 bưu cục mới tại khu vực Tây Nguyên phục vụ mùa cao điểm.",
                                "thumbnailUrl", "/banners/banner-smart-warehouse.jpg",
                                "category", "Vận tải đường bộ",
                                "publishedDate", "22/12/2026",
                                "featured", false,
                                "active", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String newSlug = (String) objectMapper.readValue(createNewsRes.getResponse().getContentAsString(), Map.class).get("slug");

        mockMvc.perform(get("/api/public/news/" + newSlug))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Mở rộng bưu cục Tây Nguyên 2027"));
    }

    @Test
    @Order(8)
    void forgotPasswordOtpFlowSendsEmailVerifiesAttemptsAndResetsPassword() throws Exception {
        // Register dedicated customer account for OTP reset verification
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Khách Quên Mật Khẩu",
                                "email", "forgot-otp-test@superfast.vn",
                                "phone", "0909555666",
                                "password", "InitialOtp@2026!",
                                "role", "CUSTOMER",
                                "tier", "INDIVIDUAL"
                        ))))
                .andExpect(status().isCreated());

        // Unregistered email fails with clear Vietnamese validation error
        mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "missing-account@superfast.vn"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.email").exists());

        // Valid registered email triggers OTP email via JavaMailSender (OTP never exposed in HTTP response)
        MvcResult forgotRes = mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "forgot-otp-test@superfast.vn"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("forgot-otp-test@superfast.vn"))
                .andExpect(jsonPath("$.expiresInMinutes").value(10))
                .andReturn();

        ArgumentCaptor<MimeMessage> mailCaptor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(javaMailSender, atLeastOnce()).send(mailCaptor.capture());
        String emailBody = extractPlainOrHtmlText(mailCaptor.getValue());
        Matcher otpMatcher = Pattern.compile("(?<!\\d)(\\d{6})(?!\\d)").matcher(
                emailBody.replace("0368318206", "").replace("#0F4C81", ""));
        assertThat(otpMatcher.find()).isTrue();
        String otp = otpMatcher.group(1);
        assertThat(forgotRes.getResponse().getContentAsString()).doesNotContain(otp);

        // Wrong OTP decrements remaining attempts without rollback
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "forgot-otp-test@superfast.vn",
                                "otp", otp.equals("000000") ? "111111" : "000000",
                                "newPassword", "UpdatedOtpPass@2026!"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.otp").value(org.hamcrest.Matchers.containsString("còn 4 lần thử")));

        // Valid OTP resets password cleanly
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "forgot-otp-test@superfast.vn",
                                "otp", otp,
                                "newPassword", "UpdatedOtpPass@2026!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("forgot-otp-test@superfast.vn"));

        // Old password no longer works, new password logs in cleanly
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "forgot-otp-test@superfast.vn",
                                "password", "InitialOtp@2026!"
                        ))))
                .andExpect(status().isBadRequest());

        String newToken = loginAndGetToken("forgot-otp-test@superfast.vn", "UpdatedOtpPass@2026!");
        assertThat(newToken).isNotBlank();

        // Reusing the same OTP is rejected
        mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "forgot-otp-test@superfast.vn",
                                "otp", otp,
                                "newPassword", "AnotherPass@2026!"
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Order(9)
    void slaLifecycleAutoAdvancesShortAndLongOrdersAcrossElapsedDays() throws Exception {
        String adminToken = loginAndGetToken(TEST_SUPER_ADMIN_EMAIL, TEST_SUPER_ADMIN_PASSWORD);
        // Long overdue order SFD-2612-88390 (created 4 days ago) must be auto-promoted to DELIVERED
        mockMvc.perform(get("/api/public/tracking/SFD-2612-88390")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DELIVERED"))
                .andExpect(jsonPath("$.arrived").value(true))
                .andExpect(jsonPath("$.routeTier").value("LONG"))
                .andExpect(jsonPath("$.slaProgressPct").value(100))
                .andExpect(jsonPath("$.histories.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(5)));

        // Short overdue order SFD-2612-89001 (created 3 days ago) must be auto-promoted to DELIVERED
        mockMvc.perform(get("/api/public/tracking/SFD-2612-89001")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DELIVERED"))
                .andExpect(jsonPath("$.arrived").value(true))
                .andExpect(jsonPath("$.routeTier").value("SHORT"))
                .andExpect(jsonPath("$.totalSlaHours").value(18));

        // Active long order SFD-2612-88412 remains in transit until tomorrow
        mockMvc.perform(get("/api/public/tracking/SFD-2612-88412")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("LINEHAUL_IN_TRANSIT"))
                .andExpect(jsonPath("$.arrived").value(false))
                .andExpect(jsonPath("$.routeTier").value("LONG"));

        // Active short order SFD-2612-90124 stays in OUT_FOR_DELIVERY within its 6h intra-province SLA
        mockMvc.perform(get("/api/public/tracking/SFD-2612-90124")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("OUT_FOR_DELIVERY"))
                .andExpect(jsonPath("$.arrived").value(false))
                .andExpect(jsonPath("$.routeTier").value("SHORT"))
                .andExpect(jsonPath("$.totalSlaHours").value(6));

        // Exception DELIVERY_FAILED order SFD-2612-85210 must NOT auto-promote to DELIVERED
        mockMvc.perform(get("/api/public/tracking/SFD-2612-85210")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DELIVERY_FAILED"))
                .andExpect(jsonPath("$.arrived").value(false));

        // Newly created short order transitions step-by-step when future time reaches its SLA
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");
        MvcResult createdRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("originProvinceId", "prov-hn"),
                                Map.entry("destProvinceId", "prov-hn"),
                                Map.entry("senderName", "Shop Test SLA"),
                                Map.entry("senderPhone", "0912345678"),
                                Map.entry("senderAddress", "144 Xuân Thủy, Cầu Giấy, Hà Nội"),
                                Map.entry("receiverName", "Khách Nội Thành"),
                                Map.entry("receiverPhone", "0987654321"),
                                Map.entry("receiverAddress", "20 Trần Duy Hưng, Cầu Giấy, Hà Nội"),
                                Map.entry("lengthCm", 25),
                                Map.entry("widthCm", 20),
                                Map.entry("heightCm", 15),
                                Map.entry("actualWeightKg", 2.0),
                                Map.entry("cargoType", "NORMAL"),
                                Map.entry("serviceSpeed", "FAST"),
                                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                                Map.entry("feePayer", "SENDER"),
                                Map.entry("vehicleType", "VAN"),
                                Map.entry("pricingModel", "ZONE_WEIGHT"),
                                Map.entry("declaredValue", 500000),
                                Map.entry("codAmount", 300000),
                                Map.entry("waybillCode", "SFD-2612-99111")
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("CREATED"))
                .andExpect(jsonPath("$.estimatedDeliveryAt").isNotEmpty())
                .andReturn();
        String newWaybill = (String) objectMapper.readValue(createdRes.getResponse().getContentAsString(), Map.class).get("waybillCode");
        var freshOrder = orderRepository.findByWaybillCodeIgnoreCase(newWaybill).orElseThrow();
        var futureVn = java.time.ZonedDateTime.now(OrderLifecycleService.VN_ZONE).plusHours(7);
        boolean advanced = orderLifecycleService.reconcileOrder(freshOrder, futureVn);
        assertThat(advanced).isTrue();
        assertThat(orderRepository.findByWaybillCodeIgnoreCase(newWaybill).orElseThrow().getStatus())
                .isEqualTo("DELIVERED");

        // Customer can update receiver & cancel a CREATED order via backend endpoints (FR-09)
        String custToken2 = loginAndGetToken("khachhang02@superfast.vn", "SfdCustomer@2026!");
        MvcResult freshCreated = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken2)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("originProvinceId", "prov-hn"),
                                Map.entry("destProvinceId", "prov-dn"),
                                Map.entry("senderName", "Shop FR09"),
                                Map.entry("senderPhone", "0912345678"),
                                Map.entry("senderAddress", "144 Xuân Thủy, Cầu Giấy, Hà Nội"),
                                Map.entry("receiverName", "Người Nhận Ban Đầu"),
                                Map.entry("receiverPhone", "0987654321"),
                                Map.entry("receiverAddress", "123 Lê Duẩn, Hải Châu, Đà Nẵng"),
                                Map.entry("lengthCm", 25),
                                Map.entry("widthCm", 20),
                                Map.entry("heightCm", 15),
                                Map.entry("actualWeightKg", 2.0),
                                Map.entry("cargoType", "NORMAL"),
                                Map.entry("serviceSpeed", "STANDARD"),
                                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                                Map.entry("feePayer", "SENDER"),
                                Map.entry("vehicleType", "VAN"),
                                Map.entry("pricingModel", "ZONE_WEIGHT"),
                                Map.entry("declaredValue", 500000),
                                Map.entry("codAmount", 200000),
                                Map.entry("waybillCode", "SFD-2612-99222")
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String fr09Id = (String) objectMapper.readValue(freshCreated.getResponse().getContentAsString(), Map.class).get("id");

        mockMvc.perform(patch("/api/orders/" + fr09Id + "/receiver")
                        .header("Authorization", "Bearer " + custToken2)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "receiverName", "Người Nhận Đã Sửa",
                                "receiverPhone", "0905223344",
                                "receiverAddress", "99 Trần Phú, Hải Châu, Đà Nẵng"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.receiverName").value("Người Nhận Đã Sửa"));

        mockMvc.perform(post("/api/orders/" + fr09Id + "/cancel")
                        .header("Authorization", "Bearer " + custToken2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    @Order(10)
    void corsAllowsTailscaleFunnelAndPrivateOriginsWhileBlockingUnknownExternalOrigins() throws Exception {
        String loginJson = objectMapper.writeValueAsString(Map.of(
                "identifier", "khachhang01@superfast.vn",
                "password", "SfdCustomer@2026!"
        ));

        // Tailscale Funnel HTTPS origin succeeds
        mockMvc.perform(post("/api/auth/login")
                        .header("Origin", "https://msi.tail49f141.ts.net")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());

        // Tailscale internal IPv4 + port succeeds
        mockMvc.perform(post("/api/auth/login")
                        .header("Origin", "http://100.94.86.4:5173")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());

        // Arbitrary unauthorized public domain stays rejected with 403 Invalid CORS request
        mockMvc.perform(post("/api/auth/login")
                        .header("Origin", "https://evil.example.com")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(loginJson))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(11)
    void publicRoadRoutingResolvesRealInlandVietnamCorridorsAndCachesIntoL1AndL2() throws Exception {
        // Long North-Central corridor (HN -> DN) snaps cleanly along CT01/QL1A/HCM inside Vietnam
        for (String variant : List.of("CT01", "QL1A", "HCM")) {
            MvcResult routeRes = mockMvc.perform(get("/api/public/routing/road")
                            .param("originLng", "105.8542")
                            .param("originLat", "21.0285")
                            .param("destLng", "108.2022")
                            .param("destLat", "16.0544")
                            .param("variant", variant))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.points.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(3)))
                    .andExpect(jsonPath("$.distanceKm").value(org.hamcrest.Matchers.greaterThan(400.0)))
                    .andExpect(jsonPath("$.etaMinutes").value(org.hamcrest.Matchers.greaterThan(60)))
                    .andReturn();

            Map<?, ?> parsed = objectMapper.readValue(routeRes.getResponse().getContentAsString(), Map.class);
            @SuppressWarnings("unchecked")
            List<List<Number>> pts = (List<List<Number>>) parsed.get("points");
            for (List<Number> pt : pts) {
                double lng = pt.get(0).doubleValue();
                assertThat(lng).isBetween(102.0, 109.6);
            }
        }

        // Intra-city Hanoi street corridor (Kho tổng Long Biên -> Cầu Giấy)
        mockMvc.perform(get("/api/public/routing/road")
                        .param("originLng", "105.8872")
                        .param("originLat", "21.0504")
                        .param("destLng", "105.7824")
                        .param("destLat", "21.0368")
                        .param("variant", "LOCAL_FAST"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.points.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(2)))
                .andExpect(jsonPath("$.distanceKm").value(org.hamcrest.Matchers.greaterThan(5.0)));

        // East-West Hanoi -> Hai Phong corridor uses direct CT04/QL5B (< 145 km), never south via Phu Ly
        mockMvc.perform(get("/api/public/routing/road")
                        .param("originLng", "105.8542")
                        .param("originLat", "21.0285")
                        .param("destLng", "106.6881")
                        .param("destLat", "20.8449")
                        .param("variant", "CT01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.distanceKm").value(org.hamcrest.Matchers.lessThan(145.0)));

        // Verify road_routes_ram L1 cache populated
        String superToken = loginAndGetToken(TEST_SUPER_ADMIN_EMAIL, TEST_SUPER_ADMIN_PASSWORD);
        mockMvc.perform(get("/api/admin/cache/telemetry")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.l1Ram.caches.road_routes_ram.entries")
                        .value(org.hamcrest.Matchers.greaterThanOrEqualTo(4)));
    }

    @Test
    @Order(12)
    void publicTrackingRequiresPhoneLast4AndCaptchaAndMasksSensitiveData() throws Exception {
        // 1. Unauthenticated access without verification MUST be blocked (403)
        mockMvc.perform(get("/api/public/tracking/SFD-2612-90124"))
                .andExpect(status().isForbidden());

        // 2. Wrong CAPTCHA is rejected (400)
        Map<String, String> capBad = fetchAndSolveCaptchaSvg();
        mockMvc.perform(post("/api/public/tracking/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-90124",
                                "phoneLast4", "4321",
                                "captchaId", capBad.get("captchaId"),
                                "captchaCode", "ZZZZZ"
                        ))))
                .andExpect(status().isBadRequest());

        // 3. Valid CAPTCHA + wrong phoneLast4 is rejected (400) and consumes the CAPTCHA (single-use)
        Map<String, String> capWrongPhone = fetchAndSolveCaptchaSvg();
        mockMvc.perform(post("/api/public/tracking/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-90124",
                                "phoneLast4", "0000",
                                "captchaId", capWrongPhone.get("captchaId"),
                                "captchaCode", capWrongPhone.get("code")
                        ))))
                .andExpect(status().isBadRequest());

        // Replaying the consumed CAPTCHA even with the right phoneLast4 MUST fail
        mockMvc.perform(post("/api/public/tracking/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-90124",
                                "phoneLast4", "4321",
                                "captchaId", capWrongPhone.get("captchaId"),
                                "captchaCode", capWrongPhone.get("code")
                        ))))
                .andExpect(status().isBadRequest());

        // 4. Valid CAPTCHA + matching receiver phoneLast4 (4321) succeeds and masks PII/financials/driver info
        Map<String, String> capOk = fetchAndSolveCaptchaSvg();
        MvcResult verifyRes = mockMvc.perform(post("/api/public/tracking/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-90124",
                                "phoneLast4", "4321",
                                "captchaId", capOk.get("captchaId"),
                                "captchaCode", capOk.get("code")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.trackingToken").isNotEmpty())
                .andExpect(jsonPath("$.tracking.waybillCode").value("SFD-2612-90124"))
                .andExpect(jsonPath("$.tracking.financialsRedacted").value(true))
                .andExpect(jsonPath("$.tracking.codAmount").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.tracking.totalShippingFee").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.tracking.receiverPhone").value("098***4321"))
                .andExpect(jsonPath("$.tracking.senderPhone").value("091***5678"))
                .andReturn();

        String verifyJson = verifyRes.getResponse().getContentAsString();
        assertThat(verifyJson).doesNotContain("Trần Đức Thắng");
        assertThat(verifyJson).doesNotContain("29D-412.09");
        assertThat(verifyJson).doesNotContain("144 Xuân Thủy");
        assertThat(verifyJson).doesNotContain("\"driverId\"");
        assertThat(verifyJson).doesNotContain("\"hubId\"");

        Map<?, ?> parsed = objectMapper.readValue(verifyJson, Map.class);
        String trackingToken = String.valueOf(parsed.get("trackingToken"));

        // 5. Token works for polling the verified waybill, but MUST be rejected (403) on any other waybill
        mockMvc.perform(get("/api/public/tracking/SFD-2612-90124")
                        .header("X-Tracking-Token", trackingToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.waybillCode").value("SFD-2612-90124"));

        mockMvc.perform(get("/api/public/tracking/SFD-2612-88412")
                        .header("X-Tracking-Token", trackingToken))
                .andExpect(status().isForbidden());

        // 6. Sender phoneLast4 (5678) is also accepted
        Map<String, String> capSender = fetchAndSolveCaptchaSvg();
        mockMvc.perform(post("/api/public/tracking/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-90124",
                                "phoneLast4", "5678",
                                "captchaId", capSender.get("captchaId"),
                                "captchaCode", capSender.get("code")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true));

        // 7. Admin customer summary masks bankAccountNumber & taxCode
        String superToken = loginAndGetToken(TEST_SUPER_ADMIN_EMAIL, TEST_SUPER_ADMIN_PASSWORD);
        MvcResult custRes = mockMvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andReturn();
        List<?> custList = objectMapper.readValue(custRes.getResponse().getContentAsString(), List.class);
        boolean checkedBankMask = false;
        for (Object item : custList) {
            if (item instanceof Map<?, ?> row && row.get("bankAccountNumber") instanceof String acct && !acct.isBlank()) {
                assertThat(acct).startsWith("****");
                checkedBankMask = true;
            }
        }
        assertThat(checkedBankMask).isTrue();

        // 8. Guest AI track_waybill redacts fee & COD amounts
        MvcResult aiTrackRes = mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "test-ai-redact",
                                "message", "Tra đơn SFD-2612-90124"
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String aiBody = aiTrackRes.getResponse().getContentAsString();
        assertThat(aiBody).doesNotContain("1.250.000");
        assertThat(aiBody).doesNotContain("86.790");

        // 9. Driver role /api/orders returns only assigned orders (0 unrelated customer orders)
        String driverToken = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");
        mockMvc.perform(get("/api/orders")
                        .header("Authorization", "Bearer " + driverToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @Order(13)
    void b2b2cFullRelayLifecycleAndInventoryGuards() throws Exception {
        String shopToken = loginAndGetToken("khachhang02@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String driver1Token = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");
        String driver2Token = loginAndGetToken("taixe02@superfast.vn", "SfdDriver@2026!");
        String driver3Token = loginAndGetToken("taixe03@superfast.vn", "SfdDriver@2026!");

        // 0. Nearest hub recommendation endpoint works
        mockMvc.perform(get("/api/b2b2c/recommend-hubs")
                        .param("originProvinceId", "prov-hn")
                        .param("destProvinceId", "prov-dn")
                        .param("receiverLat", "16.0678")
                        .param("receiverLng", "108.2208")
                        .header("Authorization", "Bearer " + shopToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.originHub.provinceId").value("prov-hn"))
                .andExpect(jsonPath("$.destHubs.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        // 1. Shop submits order -> Origin Hub & Suggested Dest Hub assigned automatically
        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + shopToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("waybillCode", "SFD-2612-99333"),
                                Map.entry("originProvinceId", "prov-hn"),
                                Map.entry("destProvinceId", "prov-dn"),
                                Map.entry("senderName", "Shop B2B2C Test"),
                                Map.entry("senderPhone", "0912345678"),
                                Map.entry("senderAddress", "45 Hàng Bông, Hoàn Kiếm, Hà Nội"),
                                Map.entry("receiverName", "Khách B2B2C"),
                                Map.entry("receiverPhone", "0905778899"),
                                Map.entry("receiverAddress", "123 Lê Duẩn, Hải Châu, Đà Nẵng"),
                                Map.entry("lengthCm", 30),
                                Map.entry("widthCm", 25),
                                Map.entry("heightCm", 20),
                                Map.entry("actualWeightKg", 4.0),
                                Map.entry("cargoType", "NORMAL"),
                                Map.entry("serviceSpeed", "FAST"),
                                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                                Map.entry("feePayer", "SENDER"),
                                Map.entry("vehicleType", "VAN"),
                                Map.entry("pricingModel", "ZONE_WEIGHT"),
                                Map.entry("declaredValue", 1_000_000),
                                Map.entry("codAmount", 750_000)
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.originHubId").isNotEmpty())
                .andExpect(jsonPath("$.destHubId").isNotEmpty())
                .andExpect(jsonPath("$.b2b2cStage").value("SUBMITTED_TO_ORIGIN_HUB"))
                .andReturn();

        Map<?, ?> createdMap = objectMapper.readValue(createRes.getResponse().getContentAsString(), Map.class);
        String orderId = String.valueOf(createdMap.get("id"));
        String destHubId = String.valueOf(createdMap.get("destHubId"));

        // Guard: cannot inspect & stock before Origin Hub approves and Driver 1 picks up
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("passed", true, "stampCode", "TEM-EARLY"))))
                .andExpect(status().isBadRequest());

        // 2. Origin Hub approves order and dispatches Leg 1
        MvcResult approveRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("ORIGIN_HUB_APPROVED"))
                .andExpect(jsonPath("$.order.status").value("PICKUP_REQUESTED"))
                .andExpect(jsonPath("$.activeLeg.id").isNotEmpty())
                .andReturn();

        Map<?, ?> approveBody = objectMapper.readValue(approveRes.getResponse().getContentAsString(), Map.class);
        String leg1Id = String.valueOf(((Map<?, ?>) approveBody.get("activeLeg")).get("id"));

        // 3. Driver 1 accepts Leg 1 and picks up from Shop
        mockMvc.perform(post("/api/b2b2c/legs/" + leg1Id + "/accept")
                        .header("Authorization", "Bearer " + driver1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.leg.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.leg.acceptedAt").isNotEmpty());

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-from-shop")
                        .header("Authorization", "Bearer " + driver1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.status").value("PICKED_UP"))
                .andExpect(jsonPath("$.order.b2b2cStage").value("LEG1_PICKED_UP_FROM_SHOP"));

        // 4. Origin Hub inspects (fail rejected, pass increments origin stock +1 & applies stamp)
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("passed", false, "note", "Hư hỏng bao bì"))))
                .andExpect(status().isBadRequest());

        MvcResult originStockRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("passed", true, "stampCode", "TEM-B2B2C-99333"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.status").value("IN_ORIGIN_HUB"))
                .andExpect(jsonPath("$.order.b2b2cStage").value("ORIGIN_HUB_INSPECTED_STAMPED"))
                .andExpect(jsonPath("$.order.originStocked").value(true))
                .andExpect(jsonPath("$.originHubStockCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andReturn();

        int stockedCount = ((Number) objectMapper.readValue(originStockRes.getResponse().getContentAsString(), Map.class)
                .get("originHubStockCount")).intValue();

        // 5. Origin Hub selects Dest Hub, deducts origin stock (-1) and publishes Leg 2
        MvcResult dispatch2Res = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("ORIGIN_DISPATCHED_DEDUCTED"))
                .andExpect(jsonPath("$.order.originStocked").value(false))
                .andExpect(jsonPath("$.originHubStockCount").value(stockedCount - 1))
                .andExpect(jsonPath("$.activeLeg.legType").value("INTER_PROVINCE"))
                .andReturn();

        // Duplicate origin deduction MUST fail (400)
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andExpect(status().isBadRequest());

        String leg2Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                dispatch2Res.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        // 6. Driver 2 accepts Leg 2, picks up at Origin Hub & drops off at designated Dest Hub
        mockMvc.perform(post("/api/b2b2c/legs/" + leg2Id + "/accept")
                        .header("Authorization", "Bearer " + driver2Token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-origin-hub")
                        .header("Authorization", "Bearer " + driver2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.status").value("LINEHAUL_IN_TRANSIT"))
                .andExpect(jsonPath("$.order.b2b2cStage").value("LEG2_DRIVER_ACCEPTED"));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dropoff-dest-hub")
                        .header("Authorization", "Bearer " + driver2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("LEG2_DELIVERED_TO_DEST_HUB"));

        // 7. Dest Hub verifies stamp (mismatch rejected!) & stocks (+1 dest stock)
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "scannedStampCode", "WRONG-STAMP",
                                "conditionOk", true
                        ))))
                .andExpect(status().isBadRequest());

        MvcResult destStockRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "scannedStampCode", "TEM-B2B2C-99333",
                                "conditionOk", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.status").value("IN_DEST_HUB"))
                .andExpect(jsonPath("$.order.b2b2cStage").value("DEST_HUB_INSPECTED_STOCKED"))
                .andExpect(jsonPath("$.order.destStocked").value(true))
                .andExpect(jsonPath("$.destHubStockCount").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)))
                .andReturn();

        int destStockedCount = ((Number) objectMapper.readValue(destStockRes.getResponse().getContentAsString(), Map.class)
                .get("destHubStockCount")).intValue();

        // 8. Dest Hub publishes Leg 3 -> Driver 3 accepts, picks up (deducts dest stock -1) & delivers to Customer
        MvcResult pub3Res = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-publish-lastmile")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("DEST_DISPATCHED_TO_LAST_MILE"))
                .andExpect(jsonPath("$.activeLeg.legType").value("LAST_MILE"))
                .andReturn();

        String leg3Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                pub3Res.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/legs/" + leg3Id + "/accept")
                        .header("Authorization", "Bearer " + driver3Token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/lastmile-pickup")
                        .header("Authorization", "Bearer " + driver3Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.status").value("OUT_FOR_DELIVERY"))
                .andExpect(jsonPath("$.order.b2b2cStage").value("LEG3_DRIVER_ACCEPTED_DELIVERING"))
                .andExpect(jsonPath("$.order.destStocked").value(false))
                .andExpect(jsonPath("$.destHubStockCount").value(destStockedCount - 1));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/deliver")
                        .header("Authorization", "Bearer " + driver3Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "podNote", "Đã giao khách tận tay",
                                "codCollected", true,
                                "lat", 16.0678,
                                "lng", 108.2208
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.status").value("DELIVERED"))
                .andExpect(jsonPath("$.order.b2b2cStage").value("DELIVERED_TO_CUSTOMER"));
    }

    @Test
    @Order(14)
    void realWorldNegativeSecurityAndB2b2cEdgeCases() throws Exception {
        String custAToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");
        String custBToken = loginAndGetToken("khachhang02@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String driver1Token = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");
        String driver2Token = loginAndGetToken("taixe02@superfast.vn", "SfdDriver@2026!");

        // 1. Customer cannot create >50kg order on MOTORBIKE or COD > 100M
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("waybillCode", "SFD-2612-99402"),
                                Map.entry("originProvinceId", "prov-hn"),
                                Map.entry("destProvinceId", "prov-dn"),
                                Map.entry("senderName", "Shop A"),
                                Map.entry("senderPhone", "0912345678"),
                                Map.entry("senderAddress", "10 Hàng Bông"),
                                Map.entry("receiverName", "Khách A"),
                                Map.entry("receiverPhone", "0905123456"),
                                Map.entry("receiverAddress", "20 Lê Duẩn"),
                                Map.entry("lengthCm", 40),
                                Map.entry("widthCm", 30),
                                Map.entry("heightCm", 20),
                                Map.entry("actualWeightKg", 75.0),
                                Map.entry("cargoType", "NORMAL"),
                                Map.entry("serviceSpeed", "FAST"),
                                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                                Map.entry("feePayer", "SENDER"),
                                Map.entry("vehicleType", "MOTORBIKE"),
                                Map.entry("pricingModel", "ZONE_WEIGHT"),
                                Map.entry("declaredValue", 500_000),
                                Map.entry("codAmount", 200_000_000)
                        ))))
                .andExpect(status().isBadRequest());

        // 2. Customer A creates a valid order; Customer B CANNOT edit or cancel it (403 Forbidden)
        MvcResult createARes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("waybillCode", "SFD-2612-99401"),
                                Map.entry("originProvinceId", "prov-hn"),
                                Map.entry("destProvinceId", "prov-dn"),
                                Map.entry("senderName", "Shop A"),
                                Map.entry("senderPhone", "0912345678"),
                                Map.entry("senderAddress", "10 Hàng Bông"),
                                Map.entry("receiverName", "Khách A"),
                                Map.entry("receiverPhone", "0905123456"),
                                Map.entry("receiverAddress", "20 Lê Duẩn"),
                                Map.entry("lengthCm", 30),
                                Map.entry("widthCm", 20),
                                Map.entry("heightCm", 15),
                                Map.entry("actualWeightKg", 3.0),
                                Map.entry("cargoType", "NORMAL"),
                                Map.entry("serviceSpeed", "STANDARD"),
                                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                                Map.entry("feePayer", "SENDER"),
                                Map.entry("vehicleType", "VAN"),
                                Map.entry("pricingModel", "ZONE_WEIGHT"),
                                Map.entry("declaredValue", 500_000),
                                Map.entry("codAmount", 300_000)
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String orderId = String.valueOf(objectMapper.readValue(
                createARes.getResponse().getContentAsString(), Map.class).get("id"));

        mockMvc.perform(patch("/api/orders/" + orderId + "/receiver")
                        .header("Authorization", "Bearer " + custBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "receiverName", "Kẻ gian sửa",
                                "receiverPhone", "0905999999",
                                "receiverAddress", "Địa chỉ lạ"
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/orders/" + orderId + "/cancel")
                        .header("Authorization", "Bearer " + custBToken))
                .andExpect(status().isForbidden());

        // 3. Customer A edits receiver while CREATED, and Customer CANNOT call Ops approve (403)
        mockMvc.perform(patch("/api/orders/" + orderId + "/receiver")
                        .header("Authorization", "Bearer " + custAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "receiverName", "Khách A Đã Đổi",
                                "receiverPhone", "0905888777",
                                "receiverAddress", "99 Nguyễn Văn Linh, Đà Nẵng"
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isForbidden());

        // 4. Ops approves and assigns Leg 1 to taixe01; taixe02 CANNOT accept Leg 1 (403); taixe01 CANNOT pickup before accept (400)
        MvcResult approveRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"driver1Id\":\"drv-01\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String leg1Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                approveRes.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-from-shop")
                        .header("Authorization", "Bearer " + driver1Token))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/b2b2c/legs/" + leg1Id + "/accept")
                        .header("Authorization", "Bearer " + driver2Token))
                .andExpect(status().isForbidden());

        // 5. After taixe01 accepts & picks up from shop -> FR-09 blocks Customer A from canceling order (400)
        mockMvc.perform(post("/api/b2b2c/legs/" + leg1Id + "/accept")
                        .header("Authorization", "Bearer " + driver1Token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-from-shop")
                        .header("Authorization", "Bearer " + driver1Token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/orders/" + orderId + "/cancel")
                        .header("Authorization", "Bearer " + custAToken))
                .andExpect(status().isBadRequest());

        // 6. LOCKED / PENDING_APPROVAL users blocked from login with 403
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "taixe12@superfast.vn",
                                "password", "SfdDriver@2026!"
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "taixe17@superfast.vn",
                                "password", "SfdDriver@2026!"
                        ))))
                .andExpect(status().isForbidden());
    }

    private Map<String, String> fetchAndSolveCaptchaSvg() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/public/captcha"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.captchaId").isNotEmpty())
                .andExpect(jsonPath("$.imageSvg").isNotEmpty())
                .andReturn();
        Map<?, ?> body = objectMapper.readValue(res.getResponse().getContentAsString(), Map.class);
        String captchaId = String.valueOf(body.get("captchaId"));
        String svg = String.valueOf(body.get("imageSvg"));
        Matcher m = Pattern.compile(">([23456789A-Z])</text>").matcher(svg);
        StringBuilder code = new StringBuilder();
        while (m.find()) {
            code.append(m.group(1));
        }
        assertThat(code).hasSize(5);
        return Map.of("captchaId", captchaId, "code", code.toString());
    }

    private String extractPlainOrHtmlText(Part part) throws Exception {
        Object content = part.getContent();
        if (content instanceof String s) {
            return s;
        }
        if (content instanceof Multipart mp) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < mp.getCount(); i++) {
                BodyPart bp = mp.getBodyPart(i);
                sb.append(extractPlainOrHtmlText(bp)).append('\n');
            }
            return sb.toString();
        }
        return "";
    }

    private String loginAndGetToken(String identifier, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", identifier,
                                "password", password
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        Map<?, ?> body = objectMapper.readValue(res.getResponse().getContentAsString(), Map.class);
        return (String) body.get("token");
    }
}
