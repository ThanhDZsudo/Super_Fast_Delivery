package com.superfast.delivery;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.superfast.delivery.dto.ValidationRules;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.PasswordResetTokenEntity;
import com.superfast.delivery.entity.PricingRuleEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.SurchargeConfigEntity;
import com.superfast.delivery.entity.UserEntity;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.PasswordResetTokenRepository;
import com.superfast.delivery.repository.PricingRuleRepository;
import com.superfast.delivery.repository.ProvinceRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.repository.SurchargeConfigRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.service.DynamicRedisCacheService;
import com.superfast.delivery.service.RateLimitService;
import com.superfast.delivery.service.ReferenceCatalogService;
import com.superfast.delivery.service.RoadRoutingService;
import io.github.cdimascio.dotenv.Dotenv;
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
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.io.OutputStream;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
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

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:superfast_acceptance_25;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1"
})
class UserJourneyAcceptanceTests {

    @DynamicPropertySource
    static void configureSuperAdminProperties(DynamicPropertyRegistry registry) {
        String envEmail = firstNonBlank(
                System.getProperty("SUPER_ADMIN_EMAIL"),
                System.getenv("SUPER_ADMIN_EMAIL"),
                readDotEnv("SUPER_ADMIN_EMAIL"),
                "test-superadmin@superfast.vn"
        );
        String envPassword = firstNonBlank(
                System.getProperty("SUPER_ADMIN_PASSWORD"),
                System.getenv("SUPER_ADMIN_PASSWORD"),
                readDotEnv("SUPER_ADMIN_PASSWORD"),
                "TestSuperAdmin@2026!"
        );
        registry.add("app.super-admin.email", () -> envEmail);
        registry.add("app.super-admin.password", () -> envPassword);
    }

    private static String firstNonBlank(String... candidates) {
        for (String c : candidates) {
            if (c != null && !c.isBlank()) {
                return c.trim();
            }
        }
        return "";
    }

    private static String readDotEnv(String key) {
        for (Path candidate : new Path[]{Path.of(".env"), Path.of("../.env")}) {
            if (Files.isRegularFile(candidate)) {
                Dotenv dotenv = Dotenv.configure()
                        .directory(candidate.toAbsolutePath().getParent().toString())
                        .ignoreIfMissing()
                        .load();
                String val = dotenv.get(key);
                if (val != null && !val.isBlank()) {
                    return val.trim();
                }
            }
        }
        return null;
    }

    @Value("${app.super-admin.email}")
    private String superAdminEmail;

    @Value("${app.super-admin.password}")
    private String superAdminPassword;

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private DriverProfileRepository driverProfileRepository;
    @Autowired private OrderRepository orderRepository;
    @Autowired private HubRepository hubRepository;
    @Autowired private ProvinceRepository provinceRepository;
    @Autowired private PricingRuleRepository pricingRuleRepository;
    @Autowired private SurchargeConfigRepository surchargeConfigRepository;
    @Autowired private ShipmentLegRepository legRepository;
    @Autowired private OrderStatusHistoryRepository historyRepository;
    @Autowired private PasswordResetTokenRepository passwordResetTokenRepository;
    @Autowired private DynamicRedisCacheService dynamicRedisCacheService;
    @Autowired private RateLimitService rateLimitService;
    @Autowired private ReferenceCatalogService referenceCatalogService;
    @MockitoBean private JavaMailSender javaMailSender;

    @BeforeEach
    void setupIsolation() {
        rateLimitService.clearAllInMemory();
        when(javaMailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage((Session) null));
    }

    @Test
    @Order(1)
    void tc01_customerRegistersShopUsesImmediatelyAndFetchesProfile() throws Exception {
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Shop Kiểm Thử TC01",
                                "email", "tc01.shop@superfast.vn",
                                "phone", "0911000101",
                                "password", "Test@2026!",
                                "role", "CUSTOMER",
                                "tier", "SHOP"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.accountStatus").value("ACTIVE"))
                .andExpect(jsonPath("$.user.customerTier").value("SHOP"))
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();

        String token = String.valueOf(objectMapper.readValue(regRes.getResponse().getContentAsString(), Map.class).get("token"));
        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("tc01.shop@superfast.vn"))
                .andExpect(jsonPath("$.customerTier").value("SHOP"));
    }

    @Test
    @Order(2)
    void tc02_driverAndOpsStaffRegisterPendingApprovalAndLoginBlocked403() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("fullName", "Tài Xế TC02"),
                                Map.entry("email", "tc02.driver@superfast.vn"),
                                Map.entry("phone", "0911000102"),
                                Map.entry("password", "Test@2026!"),
                                Map.entry("role", "DRIVER"),
                                Map.entry("plateNumber", "29H-123.45"),
                                Map.entry("licenseNumber", "010199001122")
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.accountStatus").value("PENDING_APPROVAL"))
                .andExpect(jsonPath("$.token").isEmpty());

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Nhân Viên Kho TC02",
                                "email", "tc02.staff@superfast.vn",
                                "phone", "0911000103",
                                "password", "Test@2026!",
                                "role", "OPERATIONS_STAFF"
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.accountStatus").value("PENDING_APPROVAL"))
                .andExpect(jsonPath("$.token").isEmpty());

        for (String email : List.of("tc02.driver@superfast.vn", "tc02.staff@superfast.vn")) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "identifier", email,
                                    "password", "Test@2026!"
                            ))))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("chờ Admin thẩm định và kích hoạt")));
        }
    }

    @Test
    @Order(3)
    void tc03_backendDtoValidationReturnsFieldErrorsAndProbesWhitespacePasswordBoundary() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "A",
                                "email", "bad-email",
                                "phone", "09123456",
                                "password", "123456",
                                "role", "CUSTOMER"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Dữ liệu không hợp lệ"))
                .andExpect(jsonPath("$.fieldErrors.fullName").exists())
                .andExpect(jsonPath("$.fieldErrors.email").exists())
                .andExpect(jsonPath("$.fieldErrors.phone").exists())
                .andExpect(jsonPath("$.fieldErrors.password").exists());

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Space Pass Probe",
                                "email", "tc03.space@superfast.vn",
                                "phone", "0911000104",
                                "password", "Abc 123@",
                                "role", "CUSTOMER"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.password").exists());

        assertThat(ValidationRules.PASSWORD_REGEX).contains("\\S");
        assertThat(ValidationRules.PASSWORD_MESSAGE).containsIgnoringCase("không chứa khoảng trắng");
    }

    @Test
    @Order(4)
    void tc04_forgotPasswordOtpLocksAfter5WrongAttemptsAndEnforcesRateLimit() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Khách OTP TC04",
                                "email", "tc04.otp@superfast.vn",
                                "phone", "0911000105",
                                "password", "InitPass@2026!",
                                "role", "CUSTOMER"
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/forgot-password")
                        .header("X-Forwarded-For", "10.0.4.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "tc04.otp@superfast.vn"))))
                .andExpect(status().isOk());

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(javaMailSender, atLeastOnce()).send(captor.capture());
        String body = extractPlainOrHtmlText(captor.getValue());
        Matcher m = Pattern.compile("(?<!\\d)(\\d{6})(?!\\d)").matcher(
                body.replace("0368318206", "").replace("#0F4C81", ""));
        assertThat(m.find()).isTrue();
        String realOtp = m.group(1);
        String wrongOtp = realOtp.equals("000000") ? "111111" : "000000";

        // Use different X-Forwarded-For on the 6th attempt so we directly prove OTP token invalidation (not only 429)
        for (int attempt = 1; attempt <= 5; attempt++) {
            mockMvc.perform(post("/api/auth/reset-password")
                            .header("X-Forwarded-For", "10.0.4." + (10 + attempt))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "email", "tc04.otp@superfast.vn",
                                    "otp", wrongOtp,
                                    "newPassword", "NewPass@2026!"
                            ))))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.otp").exists());
        }

        // 6th call even with the PREVIOUSLY VALID OTP MUST be rejected
        mockMvc.perform(post("/api/auth/reset-password")
                        .header("X-Forwarded-For", "10.0.4.99")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "tc04.otp@superfast.vn",
                                "otp", realOtp,
                                "newPassword", "NewPass@2026!"
                        ))))
                .andExpect(status().isBadRequest());

        // Check forgot-password 5 req/min rate limit -> 6th request returns HTTP 429
        rateLimitService.clearAllInMemory();
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/auth/forgot-password")
                            .header("X-Forwarded-For", "10.0.4.200")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("email", "tc04.otp@superfast.vn"))))
                    .andExpect(status().isOk());
        }
        mockMvc.perform(post("/api/auth/forgot-password")
                        .header("X-Forwarded-For", "10.0.4.200")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "tc04.otp@superfast.vn"))))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    @Order(5)
    void tc05_northSubAdminBlocked403FromSuperAdminAndCrossScopeEndpoints() throws Exception {
        String subNorthToken = loginAndGetToken("subadmin.north@superfast.vn", "SfdSubAdmin@2026!");
        UserEntity superAdmin = userRepository.findFirstBySuperAdminTrue().orElseThrow();

        mockMvc.perform(get("/api/admin/sub-admins")
                        .header("Authorization", "Bearer " + subNorthToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/sub-admins")
                        .header("Authorization", "Bearer " + subNorthToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Escalated SubAdmin",
                                "email", "escalate@superfast.vn",
                                "phone", "0911000199",
                                "password", "ValidPass@2026!",
                                "managedRegion", "ALL",
                                "permissions", List.of("MANAGE_COD")
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/ai-config")
                        .header("Authorization", "Bearer " + subNorthToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/admin/cache/clear")
                        .header("Authorization", "Bearer " + subNorthToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/admin/users/" + superAdmin.getId() + "/lock")
                        .header("Authorization", "Bearer " + subNorthToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Lock Super Admin\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(6)
    void tc06_publicRegisterBlocksAdminRoleAndDoesNotCreateAdminInDb() throws Exception {
        long adminsBefore = userRepository.findAllByRole("ADMIN").size();

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Rogue Admin",
                                "email", "tc06.rogue@superfast.vn",
                                "phone", "0911000106",
                                "password", "Test@2026!",
                                "role", "ADMIN"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.role").exists());

        assertThat(userRepository.findByEmailIgnoreCase("tc06.rogue@superfast.vn")).isEmpty();
        assertThat(userRepository.findAllByRole("ADMIN")).hasSize((int) adminsBefore);
    }

    @Test
    @Order(7)
    void tc07_publicTrackingVerifiesCaptchaAndPhoneLast4MasksPiiAndRedactsFinancials() throws Exception {
        OrderEntity seeded = orderRepository.findByWaybillCodeIgnoreCase("SFD-2612-88412").orElseThrow();
        String last4 = seeded.getReceiverPhone().substring(seeded.getReceiverPhone().length() - 4);
        Map<String, String> cap = fetchAndSolveCaptchaSvg();

        MvcResult verifyRes = mockMvc.perform(post("/api/public/tracking/verify")
                        .header("X-Forwarded-For", "10.0.7.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-88412",
                                "phoneLast4", last4,
                                "captchaId", cap.get("captchaId"),
                                "captchaCode", cap.get("code")
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.verified").value(true))
                .andExpect(jsonPath("$.expiresInSeconds").value(900))
                .andExpect(jsonPath("$.trackingToken").isNotEmpty())
                .andReturn();

        String trackingToken = String.valueOf(objectMapper.readValue(verifyRes.getResponse().getContentAsString(), Map.class)
                .get("trackingToken"));

        mockMvc.perform(get("/api/public/tracking/SFD-2612-88412")
                        .header("X-Tracking-Token", trackingToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.financialsRedacted").value(true))
                .andExpect(jsonPath("$.codAmount").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.totalShippingFee").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.receiverPhone").value("098***" + last4));
    }

    @Test
    @Order(8)
    void tc08_wrongPhoneLast4ConsumesCaptchaPreventingReplay() throws Exception {
        Map<String, String> cap = fetchAndSolveCaptchaSvg();

        mockMvc.perform(post("/api/public/tracking/verify")
                        .header("X-Forwarded-For", "10.0.8.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-88412",
                                "phoneLast4", "0000",
                                "captchaId", cap.get("captchaId"),
                                "captchaCode", cap.get("code")
                        ))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/public/tracking/verify")
                        .header("X-Forwarded-For", "10.0.8.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-88412",
                                "phoneLast4", "4321",
                                "captchaId", cap.get("captchaId"),
                                "captchaCode", cap.get("code")
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Order(9)
    void tc09_publicTrackingVerifyEnforces20RequestsPerMinuteRateLimit() throws Exception {
        for (int i = 1; i <= 20; i++) {
            Map<String, String> cap = fetchAndSolveCaptchaSvg();
            mockMvc.perform(post("/api/public/tracking/verify")
                            .header("X-Forwarded-For", "10.0.9.50")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "waybillCode", "SFD-2612-88412",
                                    "phoneLast4", "4321",
                                    "captchaId", cap.get("captchaId"),
                                    "captchaCode", cap.get("code")
                            ))))
                    .andExpect(status().isOk());
        }

        Map<String, String> cap21 = fetchAndSolveCaptchaSvg();
        mockMvc.perform(post("/api/public/tracking/verify")
                        .header("X-Forwarded-For", "10.0.9.50")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "waybillCode", "SFD-2612-88412",
                                "phoneLast4", "4321",
                                "captchaId", cap21.get("captchaId"),
                                "captchaCode", cap21.get("code")
                        ))))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    @Order(10)
    void tc10_blocksMotorbikeForBulkyHeavyAndOversizedCargo() throws Exception {
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");

        for (Map<String, Object> badCase : List.of(
                buildOrderPayload("MOTORBIKE", "BULKY", 10.0, 30, 20, 15, "FAST", 100_000),
                buildOrderPayload("MOTORBIKE", "NORMAL", 60.0, 40, 30, 20, "FAST", 100_000),
                buildOrderPayload("MOTORBIKE", "NORMAL", 15.0, 100, 30, 20, "FAST", 100_000)
        )) {
            mockMvc.perform(post("/api/orders")
                            .header("Authorization", "Bearer " + custToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(badCase)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.vehicleType").exists());
        }
    }

    @Test
    @Order(11)
    void tc11_singleOrderQuoteMatchesFrontendPricingEngine() throws Exception {
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");
        Map<String, Object> payload = buildOrderPayload("TRUCK_2T", "FRAGILE", 5.0, 40, 30, 20, "FAST", 1_250_000);

        MvcResult res = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(payload)))
                .andExpect(status().isCreated())
                .andReturn();

        BigDecimal backendFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(res.getResponse().getContentAsString(), Map.class).get("totalShippingFee")));
        long frontendExpectedFee = calculateFrontendEquivalentFee("prov-hn", "prov-dn", "ZONE_WEIGHT", "TRUCK_2T",
                "FRAGILE", "FAST", "INDIVIDUAL", 40, 30, 20, 5.0, 0, 1_250_000);

        System.out.println("TC-11 FEE COMPARISON: backend=" + backendFee + " | frontend(pricing.ts)=" + frontendExpectedFee);
        assertThat(backendFee.longValue()).isEqualTo(frontendExpectedFee);
    }

    @Test
    @Order(12)
    void tc12_singleOrderCreationBlocks6thOrderWithin60Seconds() throws Exception {
        String custToken = loginAndGetToken("khachhang02@superfast.vn", "SfdCustomer@2026!");
        String orderJson = objectMapper.writeValueAsString(
                buildOrderPayload("VAN", "NORMAL", 4.0, 30, 20, 15, "STANDARD", 500_000));

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/orders")
                            .header("Authorization", "Bearer " + custToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(orderJson))
                    .andExpect(status().isCreated());
        }

        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(orderJson))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    @Order(13)
    void tc13_bulkImportUsesSeparateBucketFromSingleOrdersAndEnforces2PerMinLimit() throws Exception {
        String custToken = loginAndGetToken("khachhang03@superfast.vn", "SfdCustomer@2026!");
        Map<String, Object> single = buildOrderPayload("VAN", "NORMAL", 3.0, 30, 20, 15, "STANDARD", 400_000);
        String singleJson = objectMapper.writeValueAsString(single);

        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/orders")
                            .header("Authorization", "Bearer " + custToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(singleJson))
                    .andExpect(status().isCreated());
        }
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(singleJson))
                .andExpect(status().isTooManyRequests());

        String importJson = objectMapper.writeValueAsString(Map.of("orders", List.of(single, single)));
        mockMvc.perform(post("/api/orders/import")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(importJson))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/orders/import")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(importJson))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/orders/import")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(importJson))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    @Order(14)
    void tc14_bulkImportExceeding500RowsRejected400() throws Exception {
        String custToken = loginAndGetToken("khachhang03@superfast.vn", "SfdCustomer@2026!");
        Map<String, Object> single = buildOrderPayload("VAN", "NORMAL", 2.0, 20, 20, 20, "STANDARD", 0);
        List<Map<String, Object>> orders501 = new ArrayList<>(501);
        for (int i = 0; i < 501; i++) {
            orders501.add(single);
        }

        mockMvc.perform(post("/api/orders/import")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("orders", orders501))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.orders").exists());
    }

    @Test
    @Order(15)
    void tc15_customerUpdatesReceiverAndCancelsCreatedOrderRecordingHistory() throws Exception {
        String custToken = loginAndGetToken("khachhang04@superfast.vn", "SfdCustomer@2026!");
        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 3.0, 30, 20, 15, "STANDARD", 300_000))))
                .andExpect(status().isCreated())
                .andReturn();
        String orderId = String.valueOf(objectMapper.readValue(createRes.getResponse().getContentAsString(), Map.class).get("id"));

        mockMvc.perform(patch("/api/orders/" + orderId + "/receiver")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "receiverName", "Người Nhận TC15",
                                "receiverPhone", "0905112233",
                                "receiverAddress", "88 Nguyễn Văn Linh, Hải Châu, Đà Nẵng"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.receiverName").value("Người Nhận TC15"));

        long histBefore = historyRepository.findAllByOrderIdOrderByCreatedAtDesc(orderId).size();

        mockMvc.perform(post("/api/orders/" + orderId + "/cancel")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        var histories = historyRepository.findAllByOrderIdOrderByCreatedAtDesc(orderId);
        assertThat(histories).hasSize((int) histBefore + 1);
        assertThat(histories.get(0).getStatus()).isEqualTo("CANCELLED");
    }

    @Test
    @Order(16)
    void tc16_customerBlockedFromCancellingOrderAfterLinehaulOrPickup() throws Exception {
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");

        mockMvc.perform(post("/api/orders/SFD-2612-88412/cancel")
                        .header("Authorization", "Bearer " + custToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Order(17)
    void tc17_blocksIdorEditAndCancelBetweenCustomers() throws Exception {
        String cust1Token = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");
        String cust2Token = loginAndGetToken("khachhang02@superfast.vn", "SfdCustomer@2026!");

        MvcResult res2 = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + cust2Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 2.0, 25, 20, 15, "STANDARD", 200_000))))
                .andExpect(status().isCreated())
                .andReturn();
        String orderIdOfCust2 = String.valueOf(objectMapper.readValue(res2.getResponse().getContentAsString(), Map.class).get("id"));

        mockMvc.perform(patch("/api/orders/" + orderIdOfCust2 + "/receiver")
                        .header("Authorization", "Bearer " + cust1Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "receiverName", "IDOR Attacker",
                                "receiverPhone", "0905999999",
                                "receiverAddress", "Địa chỉ trái phép"
                        ))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/orders/" + orderIdOfCust2 + "/cancel")
                        .header("Authorization", "Bearer " + cust1Token))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(18)
    void tc18_b2b2cFull12StepRelayPreservesOriginAndDestHubStockInvariants() throws Exception {
        String shopToken = loginAndGetToken("khachhang05@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String driver1Token = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");
        String driver2Token = loginAndGetToken("taixe02@superfast.vn", "SfdDriver@2026!");
        String driver3Token = loginAndGetToken("taixe03@superfast.vn", "SfdDriver@2026!");

        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + shopToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 4.0, 30, 25, 20, "FAST", 750_000))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.b2b2cStage").value("SUBMITTED_TO_ORIGIN_HUB"))
                .andReturn();
        Map<?, ?> created = objectMapper.readValue(createRes.getResponse().getContentAsString(), Map.class);
        String orderId = String.valueOf(created.get("id"));
        String originHubId = String.valueOf(created.get("originHubId"));
        String destHubId = String.valueOf(created.get("destHubId"));

        int initialOriginStock = hubRepository.findById(originHubId).orElseThrow().getStockCount();
        int initialDestStock = hubRepository.findById(destHubId).orElseThrow().getStockCount();

        mockMvc.perform(get("/api/b2b2c/recommend-hubs")
                        .param("originProvinceId", "prov-hn")
                        .param("destProvinceId", "prov-dn")
                        .param("receiverLat", "16.0678")
                        .param("receiverLng", "108.2208")
                        .header("Authorization", "Bearer " + shopToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.originHub.id").isNotEmpty())
                .andExpect(jsonPath("$.destHubs.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(1)));

        MvcResult approveRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("ORIGIN_HUB_APPROVED"))
                .andReturn();
        String leg1Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                approveRes.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/legs/" + leg1Id + "/accept")
                        .header("Authorization", "Bearer " + driver1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("LEG1_DRIVER_ACCEPTED"));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-from-shop")
                        .header("Authorization", "Bearer " + driver1Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("LEG1_PICKED_UP_FROM_SHOP"));

        MvcResult originStockRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("passed", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("ORIGIN_HUB_INSPECTED_STAMPED"))
                .andExpect(jsonPath("$.order.stampCode").isNotEmpty())
                .andExpect(jsonPath("$.originHubStockCount").value(initialOriginStock + 1))
                .andReturn();
        String stampCode = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                originStockRes.getResponse().getContentAsString(), Map.class).get("order")).get("stampCode"));

        MvcResult dispatchRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("ORIGIN_DISPATCHED_DEDUCTED"))
                .andExpect(jsonPath("$.originHubStockCount").value(initialOriginStock))
                .andReturn();
        String leg2Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                dispatchRes.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/legs/" + leg2Id + "/accept")
                        .header("Authorization", "Bearer " + driver2Token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-origin-hub")
                        .header("Authorization", "Bearer " + driver2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.status").value("LINEHAUL_IN_TRANSIT"));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dropoff-dest-hub")
                        .header("Authorization", "Bearer " + driver2Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("LEG2_DELIVERED_TO_DEST_HUB"));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("scannedStampCode", stampCode, "conditionOk", true))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("DEST_HUB_INSPECTED_STOCKED"))
                .andExpect(jsonPath("$.destHubStockCount").value(initialDestStock + 1));

        MvcResult pubRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-publish-lastmile")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("DEST_DISPATCHED_TO_LAST_MILE"))
                .andReturn();
        String leg3Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                pubRes.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/legs/" + leg3Id + "/accept")
                        .header("Authorization", "Bearer " + driver3Token))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/lastmile-pickup")
                        .header("Authorization", "Bearer " + driver3Token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("LEG3_DRIVER_ACCEPTED_DELIVERING"))
                .andExpect(jsonPath("$.destHubStockCount").value(initialDestStock));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/deliver")
                        .header("Authorization", "Bearer " + driver3Token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "podNote", "Đã bàn giao đủ kiện nguyên tem TC18",
                                "codCollected", true,
                                "lat", 16.0678,
                                "lng", 108.2208
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.order.b2b2cStage").value("DELIVERED_TO_CUSTOMER"))
                .andExpect(jsonPath("$.order.status").value("DELIVERED"));

        assertThat(hubRepository.findById(originHubId).orElseThrow().getStockCount()).isEqualTo(initialOriginStock);
        assertThat(hubRepository.findById(destHubId).orElseThrow().getStockCount()).isEqualTo(initialDestStock);
    }

    @Test
    @Order(19)
    void tc19_destHubRejectsWrongStampAndLeavesDestStockUnchanged() throws Exception {
        String shopToken = loginAndGetToken("khachhang05@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String d1Token = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");
        String d2Token = loginAndGetToken("taixe02@superfast.vn", "SfdDriver@2026!");

        Map<?, ?> created = createAndApproveB2b2cOrder(shopToken, opsToken, d1Token, "TEM-TC19-VALID");
        String orderId = String.valueOf(created.get("orderId"));
        String destHubId = String.valueOf(created.get("destHubId"));

        MvcResult disp = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andExpect(status().isOk())
                .andReturn();
        String leg2Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                disp.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/legs/" + leg2Id + "/accept").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-origin-hub").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dropoff-dest-hub").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());

        int stockBefore = hubRepository.findById(destHubId).orElseThrow().getStockCount();

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "scannedStampCode", "TEM-SAI-000",
                                "conditionOk", true
                        ))))
                .andExpect(status().isBadRequest());

        assertThat(hubRepository.findById(destHubId).orElseThrow().getStockCount()).isEqualTo(stockBefore);
        assertThat(orderRepository.findById(orderId).orElseThrow().isDestStocked()).isFalse();
    }

    @Test
    @Order(20)
    void tc20_driverBlockedFromPickingUpBeforeAcceptingLegForAllThreeLegs() throws Exception {
        String shopToken = loginAndGetToken("khachhang06@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String d1Token = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");
        String d2Token = loginAndGetToken("taixe02@superfast.vn", "SfdDriver@2026!");
        String d3Token = loginAndGetToken("taixe03@superfast.vn", "SfdDriver@2026!");

        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + shopToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 3.0, 25, 20, 15, "STANDARD", 200_000))))
                .andExpect(status().isCreated())
                .andReturn();
        Map<?, ?> created = objectMapper.readValue(createRes.getResponse().getContentAsString(), Map.class);
        String orderId = String.valueOf(created.get("id"));
        String destHubId = String.valueOf(created.get("destHubId"));

        // Leg 1: approve -> pickup BEFORE accept -> 400
        MvcResult app1 = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andReturn();
        String leg1Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                app1.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-from-shop")
                        .header("Authorization", "Bearer " + d1Token))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/b2b2c/legs/" + leg1Id + "/accept").header("Authorization", "Bearer " + d1Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-from-shop").header("Authorization", "Bearer " + d1Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("passed", true, "stampCode", "TEM-TC20"))))
                .andExpect(status().isOk());

        // Leg 2: dispatch -> pickup-origin-hub BEFORE accept -> 400
        MvcResult disp2 = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andExpect(status().isOk())
                .andReturn();
        String leg2Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                disp2.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-origin-hub")
                        .header("Authorization", "Bearer " + d2Token))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/b2b2c/legs/" + leg2Id + "/accept").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-origin-hub").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dropoff-dest-hub").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("scannedStampCode", "TEM-TC20", "conditionOk", true))))
                .andExpect(status().isOk());

        // Leg 3: publish -> lastmile-pickup BEFORE accept -> 400
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-publish-lastmile")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/lastmile-pickup")
                        .header("Authorization", "Bearer " + d3Token))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Order(21)
    void tc21_blocksDuplicateOriginStockDeductionOnSecondDispatchCall() throws Exception {
        String shopToken = loginAndGetToken("khachhang06@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String d1Token = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");

        Map<?, ?> ready = createAndApproveB2b2cOrder(shopToken, opsToken, d1Token, "TEM-TC21");
        String orderId = String.valueOf(ready.get("orderId"));
        String originHubId = String.valueOf(ready.get("originHubId"));
        String destHubId = String.valueOf(ready.get("destHubId"));
        int stockedCount = hubRepository.findById(originHubId).orElseThrow().getStockCount();

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.originHubStockCount").value(stockedCount - 1));

        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andExpect(status().isBadRequest());

        assertThat(hubRepository.findById(originHubId).orElseThrow().getStockCount()).isEqualTo(stockedCount - 1);
    }

    @Test
    @Order(22)
    void tc22_blocksDriverBFromAcceptingLegAssignedToDriverA() throws Exception {
        String shopToken = loginAndGetToken("khachhang06@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String d2Token = loginAndGetToken("taixe02@superfast.vn", "SfdDriver@2026!");

        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + shopToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 2.0, 20, 20, 20, "STANDARD", 0))))
                .andExpect(status().isCreated())
                .andReturn();
        String orderId = String.valueOf(objectMapper.readValue(createRes.getResponse().getContentAsString(), Map.class).get("id"));

        MvcResult appRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"driver1Id\":\"drv-01\"}"))
                .andExpect(status().isOk())
                .andReturn();
        String leg1Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                appRes.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/legs/" + leg1Id + "/accept")
                        .header("Authorization", "Bearer " + d2Token))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(23)
    void tc23_roadRoutingSupportsCt01Ql1aMockStubDomesticFallbackAndCaches() throws Exception {
        // 1. Live /api/public/routing/road endpoint check + L1 RAM cache verification
        String ct01Source = "";
        for (String variant : List.of("CT01", "QL1A")) {
            MvcResult res = mockMvc.perform(get("/api/public/routing/road")
                            .param("originLng", "105.8542")
                            .param("originLat", "21.0285")
                            .param("destLng", "108.2022")
                            .param("destLat", "16.0544")
                            .param("variant", variant))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.points.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(3)))
                    .andExpect(jsonPath("$.distanceKm").value(org.hamcrest.Matchers.greaterThan(400.0)))
                    .andReturn();
            Map<?, ?> body = objectMapper.readValue(res.getResponse().getContentAsString(), Map.class);
            if ("CT01".equals(variant)) {
                ct01Source = String.valueOf(body.get("source"));
            }
            @SuppressWarnings("unchecked")
            List<List<Number>> pts = (List<List<Number>>) body.get("points");
            for (List<Number> pt : pts) {
                assertThat(pt.get(0).doubleValue()).isBetween(102.0, 109.6);
            }
        }

        // Second identical call hits L1/L2 cache cleanly
        MvcResult cachedRes = mockMvc.perform(get("/api/public/routing/road")
                        .param("originLng", "105.8542")
                        .param("originLat", "21.0285")
                        .param("destLng", "108.2022")
                        .param("destLat", "16.0544")
                        .param("variant", "CT01"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(String.valueOf(objectMapper.readValue(cachedRes.getResponse().getContentAsString(), Map.class).get("source")))
                .isEqualTo(ct01Source);

        String superToken = loginAndGetToken(superAdminEmail, superAdminPassword);
        mockMvc.perform(get("/api/admin/cache/telemetry")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.l1Ram.caches.road_routes_ram.entries")
                        .value(org.hamcrest.Matchers.greaterThanOrEqualTo(2)));

        // 2. Deterministic MOCKED HTTP OSRM stub test + offline domestic checkpoint fallback
        HttpServer osrmStub = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        osrmStub.createContext("/route/v1/driving/", exchange -> {
            byte[] json = "{\"code\":\"Ok\",\"routes\":[{\"distance\":765400,\"duration\":39600,\"geometry\":{\"coordinates\":[[105.8542,21.0285],[105.9130,20.5450],[107.6200,16.3600],[108.2022,16.0544]]}}]}"
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, json.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(json);
            }
        });
        osrmStub.start();
        try {
            String stubBase = "http://127.0.0.1:" + osrmStub.getAddress().getPort();
            DynamicRedisCacheService freshCacheA = new DynamicRedisCacheService(null, objectMapper, null);
            RoadRoutingService mockedService = new RoadRoutingService(freshCacheA, objectMapper, true, stubBase, stubBase + "/valhalla");
            Map<String, Object> mockedCt01 = mockedService.resolveRoadRoute(105.8542, 21.0285, 108.2022, 16.0544, "CT01");
            assertThat(mockedCt01.get("source")).isEqualTo("OSRM_OSM");
            assertThat(((Number) mockedCt01.get("distanceKm")).doubleValue()).isBetween(760.0, 770.0);

            DynamicRedisCacheService freshCacheB = new DynamicRedisCacheService(null, objectMapper, null);
            RoadRoutingService fallbackService = new RoadRoutingService(freshCacheB, objectMapper, false, stubBase, stubBase + "/valhalla");
            Map<String, Object> fallbackQl1a = fallbackService.resolveRoadRoute(105.8542, 21.0285, 108.2022, 16.0544, "QL1A");
            assertThat(fallbackQl1a.get("source")).isEqualTo("CORRIDOR_FALLBACK");
            assertThat(((List<?>) fallbackQl1a.get("points")).size()).isGreaterThanOrEqualTo(3);

            Map<String, Object> fallbackHnHcm = fallbackService.resolveRoadRoute(105.8542, 21.0285, 106.6602, 10.7626, "CT01");
            assertThat(fallbackHnHcm.get("source")).isEqualTo("CORRIDOR_FALLBACK");
            assertThat(((List<?>) fallbackHnHcm.get("points")).size()).isGreaterThanOrEqualTo(5);

            System.out.println("TC-23 ROUTING MODES: publicEndpointSource=" + ct01Source
                    + " | mockedStubSource=" + mockedCt01.get("source")
                    + " | fallbackSource=" + fallbackQl1a.get("source"));
        } finally {
            osrmStub.stop(0);
        }
    }

    @Test
    @Order(24)
    void tc24_aiCopilotMultiTurnExtractionAliasesAndHistoryDelete() throws Exception {
        String sessionId = "tc24-session-phan-thiet";

        mockMvc.perform(post("/api/ai/chat")
                        .header("X-Forwarded-For", "10.0.24.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", sessionId,
                                "message", "Tạo đơn 5kg từ HN vào Đà Nẵng cho anh Nam 0987654321 COD 1tr2"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.engineUsed").value("AI_GROUNDED"))
                .andExpect(jsonPath("$.extractedOrder.originProvinceName").value("Hà Nội"))
                .andExpect(jsonPath("$.extractedOrder.destProvinceName").value("Đà Nẵng"))
                .andExpect(jsonPath("$.extractedOrder.actualWeightKg").value(5.0))
                .andExpect(jsonPath("$.extractedOrder.receiverPhone").value("0987654321"))
                .andExpect(jsonPath("$.extractedOrder.codAmount").value(1200000));

        mockMvc.perform(post("/api/ai/chat")
                        .header("X-Forwarded-For", "10.0.24.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", sessionId,
                                "message", "Phan thiết cơ mà"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.engineUsed").value("AI_GROUNDED"))
                .andExpect(jsonPath("$.extractedOrder.originProvinceName").value("Hà Nội"))
                .andExpect(jsonPath("$.extractedOrder.destProvinceName").value("Lâm Đồng"))
                .andExpect(jsonPath("$.extractedOrder.actualWeightKg").value(5.0))
                .andExpect(jsonPath("$.extractedOrder.receiverPhone").value("0987654321"))
                .andExpect(jsonPath("$.extractedOrder.codAmount").value(1200000));

        mockMvc.perform(get("/api/ai/history").param("sessionId", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(4));

        mockMvc.perform(delete("/api/ai/history").param("sessionId", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ok").value(true));

        mockMvc.perform(get("/api/ai/history").param("sessionId", sessionId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    @Order(25)
    void tc25_superAdminTogglesTetBannerClearsCachesMasksAiKeyAndAudits() throws Exception {
        String superToken = loginAndGetToken(superAdminEmail, superAdminPassword);

        // Toggle archived Tet banner -> active=true, clear L1+L2 caches, verify visible publicly
        mockMvc.perform(patch("/api/admin/cms/banners/bnr-seed-tet-01/toggle")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("bnr-seed-tet-01"))
                .andExpect(jsonPath("$.active").value(true));

        mockMvc.perform(post("/api/admin/cache/clear")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk());

        MvcResult bannersRes = mockMvc.perform(get("/api/public/banners"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(bannersRes.getResponse().getContentAsString()).contains("bnr-seed-tet-01");

        // Save fake AI key -> encrypted at rest, response exposes only masked key (never plaintext)
        String fakeKey = "AIzaTestFakeKey123456";
        MvcResult aiSaveRes = mockMvc.perform(put("/api/admin/ai-config")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "modelName", "gemini-3.8-flash",
                                "apiKey", fakeKey,
                                "clearApiKey", false,
                                "chatbotEnabled", true,
                                "mcpEnabled", true
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasApiKey").value(true))
                .andExpect(jsonPath("$.maskedApiKey").isNotEmpty())
                .andReturn();
        assertThat(aiSaveRes.getResponse().getContentAsString()).doesNotContain(fakeKey);

        MvcResult auditRes = mockMvc.perform(get("/api/admin/audit-logs")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andReturn();
        String auditJson = auditRes.getResponse().getContentAsString();
        assertThat(auditJson).doesNotContain(fakeKey);
        assertThat(auditJson).contains("ACTIVATE_HERO_BANNER");
        assertThat(auditJson).contains("CLEAR_ALL_CACHES");
        assertThat(auditJson).contains("UPDATE_AI_CONFIG");
    }

    @Test
    @Order(26)
    void tc26_northSubAdminBlockedAcrossRegionsHorizontalSubAdminAndCustomers() throws Exception {
        MvcResult drvCentralRes = mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "10.0.26.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("fullName", "Tài Xế Miền Trung TC26"),
                                Map.entry("email", "tc26.driver.central@superfast.vn"),
                                Map.entry("phone", "0911002601"),
                                Map.entry("password", "Test@2026!"),
                                Map.entry("role", "DRIVER"),
                                Map.entry("homeProvinceId", "prov-dn"),
                                Map.entry("vehicleType", "TRUCK_2T"),
                                Map.entry("plateNumber", "43H-262.60"),
                                Map.entry("licenseNumber", "430199002601")
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String centralDriverId = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                drvCentralRes.getResponse().getContentAsString(), Map.class).get("user")).get("id"));

        MvcResult staffSouthRes = mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "10.0.26.2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Nhân Viên Miền Nam TC26",
                                "email", "tc26.staff.south@superfast.vn",
                                "phone", "0911002602",
                                "password", "Test@2026!",
                                "role", "OPERATIONS_STAFF",
                                "assignedHubId", "hub-hcm-01"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        String southStaffId = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                staffSouthRes.getResponse().getContentAsString(), Map.class).get("user")).get("id"));

        String subNorthToken = loginAndGetToken("subadmin.north@superfast.vn", "SfdSubAdmin@2026!");
        UserEntity subFinance = userRepository.findByEmailIgnoreCase("subadmin.finance@superfast.vn").orElseThrow();

        mockMvc.perform(patch("/api/admin/users/" + centralDriverId + "/approve")
                        .header("Authorization", "Bearer " + subNorthToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Cross-region approve\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/admin/users/" + centralDriverId + "/lock")
                        .header("Authorization", "Bearer " + subNorthToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Cross-region lock\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/admin/users/" + southStaffId + "/approve")
                        .header("Authorization", "Bearer " + subNorthToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Cross-region approve\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/admin/users/" + southStaffId + "/lock")
                        .header("Authorization", "Bearer " + subNorthToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Cross-region lock\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/admin/users/" + subFinance.getId() + "/lock")
                        .header("Authorization", "Bearer " + subNorthToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Horizontal Sub-Admin lock\"}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + subNorthToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(27)
    void tc27_lockedAccountInvalidatesOldJwtAndBlocksCrossCustomerPublicTracking() throws Exception {
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "10.0.27.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Khách Hàng TC27",
                                "email", "tc27.lock@superfast.vn",
                                "phone", "0911002701",
                                "password", "Test@2026!",
                                "role", "CUSTOMER",
                                "tier", "INDIVIDUAL"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        Map<?, ?> regBody = objectMapper.readValue(regRes.getResponse().getContentAsString(), Map.class);
        String oldJwt = String.valueOf(regBody.get("token"));
        String userId = String.valueOf(((Map<?, ?>) regBody.get("user")).get("id"));

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + oldJwt))
                .andExpect(status().isOk());

        String superToken = loginAndGetToken(superAdminEmail, superAdminPassword);
        mockMvc.perform(patch("/api/admin/users/" + userId + "/lock")
                        .header("Authorization", "Bearer " + superToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Khóa tài khoản kiểm thử thu hồi JWT TC27\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountStatus").value("LOCKED"));

        int meStatus = mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + oldJwt))
                .andReturn()
                .getResponse()
                .getStatus();
        assertThat(meStatus).isIn(401, 403);

        int orderStatus = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + oldJwt)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 2.0, 20, 20, 15, "STANDARD", 0))))
                .andReturn()
                .getResponse()
                .getStatus();
        assertThat(orderStatus).isIn(401, 403);

        // Cross-customer tracking without X-Tracking-Token MUST be blocked 403
        String cust2Token = loginAndGetToken("khachhang02@superfast.vn", "SfdCustomer@2026!");
        mockMvc.perform(get("/api/public/tracking/SFD-2612-88412")
                        .header("Authorization", "Bearer " + cust2Token))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(28)
    void tc28_duplicateEmailPhoneAndDriverPlateReturn400FieldErrorsWithout500() throws Exception {
        UserEntity seededCustomer = userRepository.findByEmailIgnoreCase("khachhang01@superfast.vn").orElseThrow();
        String existingPlate = driverProfileRepository.findAll().stream()
                .map(d -> d.getPlateNumber())
                .findFirst()
                .orElseThrow();

        mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "10.0.28.1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Trùng Email TC28",
                                "email", seededCustomer.getEmail(),
                                "phone", "0911002801",
                                "password", "Test@2026!",
                                "role", "CUSTOMER"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.email").exists());

        mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "10.0.28.2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Trùng SĐT TC28",
                                "email", "tc28.dupphone@superfast.vn",
                                "phone", seededCustomer.getPhone(),
                                "password", "Test@2026!",
                                "role", "CUSTOMER"
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.phone").exists());

        mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "10.0.28.3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.ofEntries(
                                Map.entry("fullName", "Trùng Biển Số TC28"),
                                Map.entry("email", "tc28.dupplate@superfast.vn"),
                                Map.entry("phone", "0911002803"),
                                Map.entry("password", "Test@2026!"),
                                Map.entry("role", "DRIVER"),
                                Map.entry("homeProvinceId", "prov-hn"),
                                Map.entry("vehicleType", "TRUCK_2T"),
                                Map.entry("plateNumber", existingPlate),
                                Map.entry("licenseNumber", "010199002803")
                        ))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.plateNumber").exists());
    }

    @Test
    @Order(29)
    void tc29_blocksMotorbikeForWidthHeightVolumetricWeightAndColdChain() throws Exception {
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");

        for (Map<String, Object> badCase : List.of(
                buildOrderPayload("MOTORBIKE", "NORMAL", 10.0, 40, 85, 20, "FAST", 0),
                buildOrderPayload("MOTORBIKE", "NORMAL", 10.0, 40, 30, 85, "FAST", 0),
                buildOrderPayload("MOTORBIKE", "NORMAL", 10.0, 40, 40, 150, "FAST", 0),
                buildOrderPayload("MOTORBIKE", "NORMAL", 10.0, 65, 65, 65, "FAST", 0),
                buildOrderPayload("MOTORBIKE", "COLD_CHAIN", 10.0, 30, 20, 15, "FAST", 0)
        )) {
            mockMvc.perform(post("/api/orders")
                            .header("Authorization", "Bearer " + custToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(badCase)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.vehicleType").exists());
        }
    }

    @Test
    @Order(30)
    void tc30_matchesFrontendPricingAcrossThreeTiersAndThreeStrategies() throws Exception {
        // 1. SHOP (8% discount), ZONE_WEIGHT
        String shopToken = loginAndGetToken("khachhang02@superfast.vn", "SfdCustomer@2026!");
        MvcResult shopRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + shopToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-dn", "ZONE_WEIGHT", "TRUCK_2T",
                                        "FRAGILE", "FAST", 5.0, 40, 30, 20, 0, 1_250_000))))
                .andExpect(status().isCreated())
                .andReturn();
        long shopBeFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(shopRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        long shopFeFee = calculateFrontendEquivalentFee("prov-hn", "prov-dn", "ZONE_WEIGHT", "TRUCK_2T",
                "FRAGILE", "FAST", "SHOP", 40, 30, 20, 5.0, 0, 1_250_000);
        assertThat(shopBeFee).isEqualTo(shopFeFee).isEqualTo(66_918L);

        // 2. ENTERPRISE (15% discount) + HIGH_VALUE + declaredValue 5,000,000 (insurance fee)
        String entToken = loginAndGetToken("khachhang03@superfast.vn", "SfdCustomer@2026!");
        MvcResult entRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + entToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-dn", "ZONE_WEIGHT", "TRUCK_2T",
                                        "HIGH_VALUE", "FAST", 5.0, 40, 30, 20, 5_000_000, 1_250_000))))
                .andExpect(status().isCreated())
                .andReturn();
        long entBeFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(entRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        long entFeFee = calculateFrontendEquivalentFee("prov-hn", "prov-dn", "ZONE_WEIGHT", "TRUCK_2T",
                "HIGH_VALUE", "FAST", "ENTERPRISE", 40, 30, 20, 5.0, 5_000_000, 1_250_000);
        assertThat(entBeFee).isEqualTo(entFeFee).isEqualTo(100_527L);

        // 3. DISTANCE_TIER (TRUCK_2T — Vận Tải Lưu Lê: 250k + 776*8k + 250k toll + 5% fuel = 7,043,400)
        String indToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");
        MvcResult distRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + indToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-dn", "DISTANCE_TIER", "TRUCK_2T",
                                        "NORMAL", "STANDARD", 100.0, 60, 50, 40, 0, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        long distBeFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(distRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        long distFeFee = calculateFrontendEquivalentFee("prov-hn", "prov-dn", "DISTANCE_TIER", "TRUCK_2T",
                "NORMAL", "STANDARD", "INDIVIDUAL", 60, 50, 40, 100.0, 0, 0);
        assertThat(distBeFee).isEqualTo(distFeFee).isEqualTo(7_043_400L);

        // 4. TRUCK_CHARTER (TRUCK_5T, ENTERPRISE — Vận Tải Lưu Lê North->Central 60% of 14M = 8.4M + 5% fuel - 15% = 7,497,000)
        MvcResult charterRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + entToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-dn", "TRUCK_CHARTER", "TRUCK_5T",
                                        "NORMAL", "STANDARD", 2500.0, 200, 150, 150, 0, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        long charterBeFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(charterRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        long charterFeFee = calculateFrontendEquivalentFee("prov-hn", "prov-dn", "TRUCK_CHARTER", "TRUCK_5T",
                "NORMAL", "STANDARD", "ENTERPRISE", 200, 150, 150, 2500.0, 0, 0);
        assertThat(charterBeFee).isEqualTo(charterFeFee).isEqualTo(7_497_000L);

        System.out.println("TC-30 PRICING MATRIX PARITY: SHOP=" + shopBeFee
                + " | ENTERPRISE_HV=" + entBeFee
                + " | DISTANCE_TIER=" + distBeFee
                + " | TRUCK_CHARTER=" + charterBeFee);
    }

    @Test
    @Order(31)
    void tc31_b2b2cRejectsFailedInspectionAndZeroOriginStockWithoutNegativeCount() throws Exception {
        String shopToken = loginAndGetToken("khachhang07@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        String d1Token = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");
        String d2Token = loginAndGetToken("taixe02@superfast.vn", "SfdDriver@2026!");

        // 1. origin-inspect-stock with passed=false -> 400, originHub.stockCount unchanged
        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + shopToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 3.0, 30, 20, 15, "STANDARD", 300_000))))
                .andExpect(status().isCreated())
                .andReturn();
        Map<?, ?> ordMap = objectMapper.readValue(createRes.getResponse().getContentAsString(), Map.class);
        String orderId = String.valueOf(ordMap.get("id"));
        String originHubId = String.valueOf(ordMap.get("originHubId"));
        String destHubId = String.valueOf(ordMap.get("destHubId"));

        MvcResult appRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andReturn();
        String leg1Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                appRes.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));
        mockMvc.perform(post("/api/b2b2c/legs/" + leg1Id + "/accept").header("Authorization", "Bearer " + d1Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-from-shop").header("Authorization", "Bearer " + d1Token)).andExpect(status().isOk());

        int originStockBeforeFail = hubRepository.findById(originHubId).orElseThrow().getStockCount();
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("passed", false, "note", "Rách thùng carton"))))
                .andExpect(status().isBadRequest());
        assertThat(hubRepository.findById(originHubId).orElseThrow().getStockCount()).isEqualTo(originStockBeforeFail);

        // Now pass origin inspection so we can test zero-stock dispatch guard AND dest conditionOk=false
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("passed", true, "stampCode", "TEM-TC31-OK"))))
                .andExpect(status().isOk());

        // 3. Force originHub.stockCount = 0 -> origin-dispatch-dest MUST return 400 and never go negative
        HubEntity originHub = hubRepository.findById(originHubId).orElseThrow();
        int savedOriginStock = originHub.getStockCount();
        try {
            originHub.setStockCount(0);
            hubRepository.save(originHub);

            mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                            .header("Authorization", "Bearer " + opsToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                    .andExpect(status().isBadRequest());
            assertThat(hubRepository.findById(originHubId).orElseThrow().getStockCount()).isEqualTo(0);
        } finally {
            HubEntity restore = hubRepository.findById(originHubId).orElseThrow();
            restore.setStockCount(Math.max(1, savedOriginStock));
            hubRepository.save(restore);
        }

        // Dispatch cleanly -> dropoff at dest hub -> test dest-inspect-stock with conditionOk=false despite valid stamp
        MvcResult dispRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-dispatch-dest")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andExpect(status().isOk())
                .andReturn();
        String leg2Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                dispRes.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));
        mockMvc.perform(post("/api/b2b2c/legs/" + leg2Id + "/accept").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-origin-hub").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dropoff-dest-hub").header("Authorization", "Bearer " + d2Token)).andExpect(status().isOk());

        // 2. dest-inspect-stock with conditionOk=false (even with exact matching stamp) -> 400, stock unchanged
        int destStockBeforeFail = hubRepository.findById(destHubId).orElseThrow().getStockCount();
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/dest-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "scannedStampCode", "TEM-TC31-OK",
                                "conditionOk", false,
                                "note", "Kiện hàng bị ướt ngoại quan"
                        ))))
                .andExpect(status().isBadRequest());
        assertThat(hubRepository.findById(destHubId).orElseThrow().getStockCount()).isEqualTo(destStockBeforeFail);
    }

    @Test
    @Order(32)
    void tc32_bannerToggleAutoEvictsPublicBannerCacheWithoutManualCacheClear() throws Exception {
        String superToken = loginAndGetToken(superAdminEmail, superAdminPassword);

        // Warm L1 cache first
        MvcResult beforeRes = mockMvc.perform(get("/api/public/banners"))
                .andExpect(status().isOk())
                .andReturn();
        boolean wasPresent = beforeRes.getResponse().getContentAsString().contains("bnr-seed-tet-01");

        // Toggle WITHOUT calling /api/admin/cache/clear
        mockMvc.perform(patch("/api/admin/cms/banners/bnr-seed-tet-01/toggle")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(!wasPresent));

        MvcResult afterToggle1 = mockMvc.perform(get("/api/public/banners"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(afterToggle1.getResponse().getContentAsString().contains("bnr-seed-tet-01"))
                .isEqualTo(!wasPresent);

        // Toggle back again WITHOUT calling /api/admin/cache/clear
        mockMvc.perform(patch("/api/admin/cms/banners/bnr-seed-tet-01/toggle")
                        .header("Authorization", "Bearer " + superToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(wasPresent));

        MvcResult afterToggle2 = mockMvc.perform(get("/api/public/banners"))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(afterToggle2.getResponse().getContentAsString().contains("bnr-seed-tet-01"))
                .isEqualTo(wasPresent);
    }

    @Test
    @Order(33)
    void tc33_aiHeaderOverrideBlockedMcpDisabledBlockedGuestPiiRedactedAndExpiredOtpRejected() throws Exception {
        String superToken = loginAndGetToken(superAdminEmail, superAdminPassword);
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");

        // 1. CUSTOMER sending X-Gemini-Api-Key override header -> 403
        mockMvc.perform(post("/api/ai/chat")
                        .header("Authorization", "Bearer " + custToken)
                        .header("X-Gemini-Api-Key", "fake-key")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sessionId", "tc33-cust-hdr",
                                "message", "Chính sách chiết khấu"
                        ))))
                .andExpect(status().isForbidden());

        // 2. Super Admin disables mcpEnabled (and clears fake key from TC-25) -> POST /api/mcp returns 403
        try {
            mockMvc.perform(put("/api/admin/ai-config")
                            .header("Authorization", "Bearer " + superToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "modelName", "gemini-3.8-flash",
                                    "apiKey", "",
                                    "clearApiKey", true,
                                    "chatbotEnabled", true,
                                    "mcpEnabled", false
                            ))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.mcpEnabled").value(false));

            mockMvc.perform(post("/api/mcp")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "jsonrpc", "2.0",
                                    "id", 1,
                                    "method", "tools/list"
                            ))))
                    .andExpect(status().isForbidden());

            // 3. Guest asking AI to track SFD-2612-88412 must NOT leak raw phone, full name, COD, or shipping fee
            OrderEntity seeded = orderRepository.findByWaybillCodeIgnoreCase("SFD-2612-88412").orElseThrow();
            MvcResult guestChatRes = mockMvc.perform(post("/api/ai/chat")
                            .header("X-Forwarded-For", "10.0.33.1")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "sessionId", "tc33-guest-track",
                                    "message", "Tra đơn SFD-2612-88412"
                            ))))
                    .andExpect(status().isOk())
                    .andReturn();
            String reply = String.valueOf(objectMapper.readValue(
                    guestChatRes.getResponse().getContentAsString(), Map.class).get("reply"));
            assertThat(reply)
                    .doesNotContain(seeded.getSenderPhone())
                    .doesNotContain(seeded.getReceiverPhone())
                    .doesNotContain(seeded.getReceiverName())
                    .doesNotContain(seeded.getSenderName())
                    .doesNotContain("1.250.000")
                    .doesNotContain("1250000")
                    .doesNotContain(seeded.getTotalShippingFee().toPlainString());
        } finally {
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
                    .andExpect(status().isOk());
        }

        // 4. Expired OTP in password_reset_tokens -> 400 Bad Request even with the real OTP
        mockMvc.perform(post("/api/auth/register")
                        .header("X-Forwarded-For", "10.0.33.2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Khách OTP Hết Hạn TC33",
                                "email", "tc33.expired@superfast.vn",
                                "phone", "0911003301",
                                "password", "InitPass@2026!",
                                "role", "CUSTOMER"
                        ))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/auth/forgot-password")
                        .header("X-Forwarded-For", "10.0.33.3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "tc33.expired@superfast.vn"))))
                .andExpect(status().isOk());

        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(javaMailSender, atLeastOnce()).send(captor.capture());
        List<MimeMessage> sentMails = captor.getAllValues();
        String latestBody = extractPlainOrHtmlText(sentMails.get(sentMails.size() - 1));
        Matcher m = Pattern.compile("(?<!\\d)(\\d{6})(?!\\d)").matcher(
                latestBody.replace("0368318206", "").replace("#0F4C81", ""));
        assertThat(m.find()).isTrue();
        String realOtp = m.group(1);

        PasswordResetTokenEntity tokenEntity = passwordResetTokenRepository
                .findFirstByEmailIgnoreCaseAndUsedFalseOrderByCreatedAtDesc("tc33.expired@superfast.vn")
                .orElseThrow();
        tokenEntity.setExpiresAt(Instant.now().minusSeconds(60));
        passwordResetTokenRepository.save(tokenEntity);

        mockMvc.perform(post("/api/auth/reset-password")
                        .header("X-Forwarded-For", "10.0.33.4")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "tc33.expired@superfast.vn",
                                "otp", realOtp,
                                "newPassword", "FreshPass@2026!"
                        ))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @Order(34)
    void tc34_concurrentLegAcceptAndOriginDispatchPreventDoubleAcceptAndDoubleStockDeduct() throws Exception {
        String shopToken = loginAndGetToken("khachhang08@superfast.vn", "SfdCustomer@2026!");
        String opsToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");
        List<String> driverTokens = List.of(
                loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!"),
                loginAndGetToken("taixe02@superfast.vn", "SfdDriver@2026!"),
                loginAndGetToken("taixe03@superfast.vn", "SfdDriver@2026!"),
                loginAndGetToken("taixe04@superfast.vn", "SfdDriver@2026!"),
                loginAndGetToken("taixe05@superfast.vn", "SfdDriver@2026!")
        );

        // Part 1: 5 drivers race simultaneously to accept the SAME unassigned PENDING leg
        MvcResult create1 = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + shopToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 3.0, 30, 20, 15, "STANDARD", 200_000))))
                .andExpect(status().isCreated())
                .andReturn();
        String order1Id = String.valueOf(objectMapper.readValue(create1.getResponse().getContentAsString(), Map.class).get("id"));
        MvcResult approve1 = mockMvc.perform(post("/api/b2b2c/orders/" + order1Id + "/origin-approve")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andReturn();
        String leg1Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                approve1.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        List<Integer> acceptStatuses = runConcurrentRequests(5, idx -> mockMvc.perform(
                        post("/api/b2b2c/legs/" + leg1Id + "/accept")
                                .header("Authorization", "Bearer " + driverTokens.get(idx)))
                .andReturn()
                .getResponse()
                .getStatus());
        long accept200 = acceptStatuses.stream().filter(s -> s == 200).count();
        long acceptRejected = acceptStatuses.stream().filter(s -> s == 400 || s == 403 || s == 409).count();

        // Part 2: 5 staff threads race simultaneously to dispatch the SAME stocked order from origin hub
        Map<String, String> stocked = createAndApproveB2b2cOrder(shopToken, opsToken, driverTokens.get(0), "TEM-TC34-RACE");
        String order2Id = stocked.get("orderId");
        String originHubId = stocked.get("originHubId");
        String destHubId = stocked.get("destHubId");
        int stockBeforeRace = hubRepository.findById(originHubId).orElseThrow().getStockCount();

        List<Integer> dispatchStatuses = runConcurrentRequests(5, idx -> mockMvc.perform(
                        post("/api/b2b2c/orders/" + order2Id + "/origin-dispatch-dest")
                                .header("Authorization", "Bearer " + opsToken)
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of("destHubId", destHubId))))
                .andReturn()
                .getResponse()
                .getStatus());
        long dispatch200 = dispatchStatuses.stream().filter(s -> s == 200).count();
        long dispatchRejected = dispatchStatuses.stream().filter(s -> s == 400 || s == 409).count();
        int stockAfterRace = hubRepository.findById(originHubId).orElseThrow().getStockCount();
        long leg2Count = legRepository.findAllByOrderIdOrderByLegSequenceAsc(order2Id).stream()
                .filter(l -> "INTER_PROVINCE".equals(l.getLegType()))
                .count();

        System.out.println("TC-34 CONCURRENCY RESULTS: acceptStatuses=" + acceptStatuses
                + " (200s=" + accept200 + ", rejected=" + acceptRejected + ")"
                + " | dispatchStatuses=" + dispatchStatuses
                + " (200s=" + dispatch200 + ", rejected=" + dispatchRejected
                + ", stockBefore=" + stockBeforeRace + ", stockAfter=" + stockAfterRace
                + ", interProvinceLeg2Count=" + leg2Count + ")");

        assertThat(accept200)
                .as("Exactly 1 of 5 concurrent drivers should win leg accept; statuses=%s", acceptStatuses)
                .isEqualTo(1);
        assertThat(acceptRejected)
                .as("Remaining 4 concurrent drivers should receive 400/403/409; statuses=%s", acceptStatuses)
                .isEqualTo(4);
        assertThat(dispatch200)
                .as("Exactly 1 of 5 concurrent origin-dispatch-dest calls should succeed; statuses=%s", dispatchStatuses)
                .isEqualTo(1);
        assertThat(dispatchRejected)
                .as("Remaining 4 concurrent origin-dispatch-dest calls should receive 400/409; statuses=%s", dispatchStatuses)
                .isEqualTo(4);
        assertThat(stockAfterRace)
                .as("Origin hub stock must decrement by exactly 1 (never double-deducted or negative)")
                .isEqualTo(stockBeforeRace - 1)
                .isGreaterThanOrEqualTo(0);
        assertThat(leg2Count)
                .as("Exactly 1 INTER_PROVINCE (Leg 2) record must exist for order %s", order2Id)
                .isEqualTo(1);
    }

    @Test
    @Order(36)
    void tc36_motorbikeEnforcesIntraProvince20KmAndThreeSpeedsOnly() throws Exception {
        String custToken = loginAndGetToken("khachhang09@superfast.vn", "SfdCustomer@2026!");

        // 1. Inter-province MOTORBIKE -> 400 (vehicleType)
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-hp", "ZONE_WEIGHT", "MOTORBIKE",
                                        "NORMAL", "FAST", 3.0, 25, 20, 15, 0, 0))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.vehicleType").exists());

        // 2. Intra-province > 20 km -> 400 (vehicleType)
        Map<String, Object> over20Km = new java.util.LinkedHashMap<>(
                buildOrderPayloadFull("prov-hn", "prov-hn", "ZONE_WEIGHT", "MOTORBIKE",
                        "NORMAL", "FAST", 3.0, 25, 20, 15, 0, 0));
        over20Km.put("deliveryDistanceKm", 24.5);
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(over20Km)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.vehicleType").exists());

        // 3. Intra-province <= 20 km with ECONOMY -> 400 (serviceSpeed)
        Map<String, Object> economyMoto = new java.util.LinkedHashMap<>(
                buildOrderPayloadFull("prov-hn", "prov-hn", "ZONE_WEIGHT", "MOTORBIKE",
                        "NORMAL", "ECONOMY", 3.0, 25, 20, 15, 0, 0));
        economyMoto.put("deliveryDistanceKm", 12.0);
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(economyMoto)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.serviceSpeed").exists());

        // 4. Intra-province <= 20 km with STANDARD, FAST, EXPRESS -> 201 Created
        rateLimitService.clearAllInMemory();
        for (String speed : List.of("STANDARD", "FAST", "EXPRESS")) {
            Map<String, Object> okMoto = new java.util.LinkedHashMap<>(
                    buildOrderPayloadFull("prov-hn", "prov-hn", "ZONE_WEIGHT", "MOTORBIKE",
                            "NORMAL", speed, 2.0, 25, 20, 15, 0, 0));
            okMoto.put("deliveryDistanceKm", 15.0);
            mockMvc.perform(post("/api/orders")
                            .header("Authorization", "Bearer " + custToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(okMoto)))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.vehicleType").value("MOTORBIKE"))
                    .andExpect(jsonPath("$.serviceSpeed").value(speed));
        }
    }

    @Test
    @Order(37)
    void tc37_luuLeFixedInterProvincialTruckCharterMatchesDirectionalTariffs() throws Exception {
        String indToken = loginAndGetToken("khachhang10@superfast.vn", "SfdCustomer@2026!");

        // North -> South TRUCK_5T fixed charter = 14,000,000 + 5% fuel = 14,700,000
        MvcResult nsRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + indToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-hcm", "TRUCK_CHARTER", "TRUCK_5T",
                                        "NORMAL", "STANDARD", 4000.0, 200, 150, 150, 0, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        long nsFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(nsRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        assertThat(nsFee).isEqualTo(14_700_000L);

        // South -> North TRUCK_5T fixed charter = 16,000,000 + 5% fuel = 16,800,000
        MvcResult snRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + indToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hcm", "prov-hn", "TRUCK_CHARTER", "TRUCK_5T",
                                        "NORMAL", "STANDARD", 4000.0, 200, 150, 150, 0, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        long snFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(snRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        assertThat(snFee).isEqualTo(16_800_000L);

        // North -> South TRUCK_CONTAINER = 30,000,000 + 5% fuel = 31,500,000
        MvcResult contRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + indToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-hcm", "TRUCK_CHARTER", "TRUCK_CONTAINER",
                                        "NORMAL", "STANDARD", 18000.0, 300, 200, 200, 0, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        long contFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(contRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        assertThat(contFee).isEqualTo(31_500_000L);
    }

    @Test
    @Order(38)
    void tc38_onlySuperAdminAndSubAdminWithManagePricingCanEditPricingRulesAndSurcharges() throws Exception {
        String superToken = loginAndGetToken(superAdminEmail, superAdminPassword);
        String subCentralToken = loginAndGetToken("subadmin.central@superfast.vn", "SfdSubAdmin@2026!");
        String subNorthToken = loginAndGetToken("subadmin.north@superfast.vn", "SfdSubAdmin@2026!");
        String custToken = loginAndGetToken("khachhang11@superfast.vn", "SfdCustomer@2026!");
        String driverToken = loginAndGetToken("taixe01@superfast.vn", "SfdDriver@2026!");
        String staffToken = loginAndGetToken("nhanvien01@superfast.vn", "SfdStaff@2026!");

        PricingRuleEntity pr12 = pricingRuleRepository.findAll().stream()
                .filter(r -> "TRUCK_CHARTER".equals(r.getPricingModel())
                        && "INTER_REGION".equals(r.getZoneType())
                        && "TRUCK_5T".equals(r.getVehicleType()))
                .findFirst()
                .orElseThrow();
        BigDecimal originalBase = pr12.getBasePrice();

        Map<String, Object> updateBody = Map.ofEntries(
                Map.entry("code", pr12.getCode()),
                Map.entry("pricingModel", pr12.getPricingModel()),
                Map.entry("zoneType", pr12.getZoneType()),
                Map.entry("vehicleType", pr12.getVehicleType()),
                Map.entry("minUnit", pr12.getMinUnit()),
                Map.entry("maxUnit", pr12.getMaxUnit()),
                Map.entry("basePrice", 15_000_000),
                Map.entry("stepUnit", pr12.getStepUnit()),
                Map.entry("stepPrice", pr12.getStepPrice()),
                Map.entry("volumetricDivisor", pr12.getVolumetricDivisor()),
                Map.entry("active", true)
        );

        // Unauthorized / forbidden roles MUST be blocked (403)
        for (String deniedToken : List.of(custToken, driverToken, staffToken, subNorthToken)) {
            mockMvc.perform(put("/api/admin/pricing/rules/" + pr12.getId())
                            .header("Authorization", "Bearer " + deniedToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(updateBody)))
                    .andExpect(status().isForbidden());
        }

        try {
            // Sub-Admin with MANAGE_PRICING (subadmin.central) -> ALLOWED (200)
            mockMvc.perform(put("/api/admin/pricing/rules/" + pr12.getId())
                            .header("Authorization", "Bearer " + subCentralToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(updateBody)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.basePrice").value(15_000_000));

            // Immediately verify RAM cache evicted -> new order by INDIVIDUAL (khachhang10) uses 15,000,000 + 5% = 15,750,000
            String indCustToken = loginAndGetToken("khachhang10@superfast.vn", "SfdCustomer@2026!");
            MvcResult updatedOrderRes = mockMvc.perform(post("/api/orders")
                            .header("Authorization", "Bearer " + indCustToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(
                                    buildOrderPayloadFull("prov-hn", "prov-hcm", "TRUCK_CHARTER", "TRUCK_5T",
                                            "NORMAL", "STANDARD", 4000.0, 200, 150, 150, 0, 0))))
                    .andExpect(status().isCreated())
                    .andReturn();
            long updatedFee = new BigDecimal(String.valueOf(
                    objectMapper.readValue(updatedOrderRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
            assertThat(updatedFee).isEqualTo(15_750_000L);

            // Super Admin restores original base price -> ALLOWED (200)
            Map<String, Object> restoreBody = new java.util.LinkedHashMap<>(updateBody);
            restoreBody.put("basePrice", originalBase);
            mockMvc.perform(put("/api/admin/pricing/rules/" + pr12.getId())
                            .header("Authorization", "Bearer " + superToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(restoreBody)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.basePrice").value(originalBase.longValue()));

            // Audit log recorded
            MvcResult auditRes = mockMvc.perform(get("/api/admin/audit-logs")
                            .header("Authorization", "Bearer " + superToken))
                    .andExpect(status().isOk())
                    .andReturn();
            assertThat(auditRes.getResponse().getContentAsString()).contains("UPDATE_PRICING_RULE");
        } finally {
            pr12.setBasePrice(originalBase);
            pricingRuleRepository.save(pr12);
            referenceCatalogService.evictAllReferenceCaches();
        }
    }

    @Test
    @Order(39)
    void tc39_publicBootstrapNoStoreBlocksMotorbikeCharterAndAiEstimatorSyncsWithRules() throws Exception {
        // 1. /api/public/bootstrap MUST return Cache-Control: no-store
        mockMvc.perform(get("/api/public/bootstrap"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                        .string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));

        // 2. MOTORBIKE MUST be blocked for TRUCK_CHARTER even intra-province <= 20km
        String custToken = loginAndGetToken("khachhang01@superfast.vn", "SfdCustomer@2026!");
        mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + custToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-hn", "TRUCK_CHARTER", "MOTORBIKE",
                                        "NORMAL", "FAST", 5.0, 25, 20, 15, 0, 0))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.vehicleType").exists());

        // 3. AI Chatbot estimate_shipping_fee for Ha Noi -> Da Nang 5kg MUST pick VAN (not MOTORBIKE) and match PricingEngine
        MvcResult aiQuoteRes = mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "message", "Ước tính cước Hà Nội đi Đà Nẵng 5kg",
                                "sessionId", "tc39-quote-" + System.currentTimeMillis()
                        ))))
                .andExpect(status().isOk())
                .andReturn();
        String aiBody = aiQuoteRes.getResponse().getContentAsString();
        assertThat(aiBody).contains("VAN");
        assertThat(aiBody).doesNotContain("Xe phù hợp: MOTORBIKE");
        long expectedStandard = calculateFrontendEquivalentFee(
                "prov-hn", "prov-dn", "ZONE_WEIGHT", "VAN",
                "NORMAL", "STANDARD", "INDIVIDUAL", 30, 20, 15, 5.0, 0, 0);
        String expectedFormatted = String.format("%,d", expectedStandard).replace(',', '.');
        assertThat(aiBody).contains(expectedFormatted);

        // 4. AI Chatbot intra-city Hanoi ("noi thanh Ha Noi ... xuan thuy cau giay") MUST resolve prov-hn -> prov-hn & MOTORBIKE
        MvcResult aiIntraRes = mockMvc.perform(post("/api/ai/chat")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "message", "Tạo đơn giao nhanh 3kg nội thành Hà Nội tới 15 Xuân Thủy Cầu Giấy cho chị Hoa 0912345678",
                                "sessionId", "tc39-intra-" + System.currentTimeMillis()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.extractedOrder.originProvinceId").value("prov-hn"))
                .andExpect(jsonPath("$.extractedOrder.destProvinceId").value("prov-hn"))
                .andExpect(jsonPath("$.extractedOrder.vehicleType").value("MOTORBIKE"))
                .andReturn();
        assertThat(aiIntraRes.getResponse().getContentAsString()).contains("MOTORBIKE");
    }

    @Test
    @Order(40)
    void tc40_ghnLightAndHeavyParcelRatesAnd1MInsuranceParity() throws Exception {
        String indToken = loginAndGetToken("khachhang13@superfast.vn", "SfdCustomer@2026!");

        // 1. Light intra-city MOTORBIKE (1.5 kg, <= 1M declared -> free insurance): 15,500 + 5% = 16,275
        MvcResult lightRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + indToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-hn", "ZONE_WEIGHT", "MOTORBIKE",
                                        "NORMAL", "STANDARD", 1.5, 30, 20, 15, 1_000_000, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        long lightFee = new BigDecimal(String.valueOf(
                objectMapper.readValue(lightRes.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        assertThat(lightFee).isEqualTo(16_275L);

        // 2. Heavy threshold exact 20 kg (20 * 4,000 = 80,000 + 5% = 84,000)
        MvcResult h20Res = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + indToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-dn", "ZONE_WEIGHT", "TRUCK_2T",
                                        "NORMAL", "STANDARD", 20.0, 30, 20, 20, 0, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        long h20Fee = new BigDecimal(String.valueOf(
                objectMapper.readValue(h20Res.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        assertThat(h20Fee).isEqualTo(84_000L);

        // 3. Heavy 25 kg (80,000 + 5 * 3,500 = 97,500 + 5% = 102,375)
        MvcResult h25Res = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + indToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-dn", "ZONE_WEIGHT", "TRUCK_2T",
                                        "NORMAL", "STANDARD", 25.0, 40, 30, 30, 0, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        long h25Fee = new BigDecimal(String.valueOf(
                objectMapper.readValue(h25Res.getResponse().getContentAsString(), Map.class).get("totalShippingFee"))).longValue();
        assertThat(h25Fee).isEqualTo(102_375L);

        // 4. Actual 5 kg in 60x50x40 box -> /5000 = 24 kg Heavy + 2M declared (>1M insurance = 15,000) -> 98,700 + 15,000 = 113,700
        MvcResult boxRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + indToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayloadFull("prov-hn", "prov-dn", "ZONE_WEIGHT", "TRUCK_2T",
                                        "NORMAL", "STANDARD", 5.0, 60, 50, 40, 2_000_000, 0))))
                .andExpect(status().isCreated())
                .andReturn();
        Map<?, ?> boxMap = objectMapper.readValue(boxRes.getResponse().getContentAsString(), Map.class);
        assertThat(new BigDecimal(String.valueOf(boxMap.get("chargeableWeightKg"))).doubleValue()).isEqualTo(24.0);
        assertThat(new BigDecimal(String.valueOf(boxMap.get("totalShippingFee"))).longValue()).isEqualTo(113_700L);
    }

    @FunctionalInterface
    private interface IndexedCall {
        int execute(int index) throws Exception;
    }

    private List<Integer> runConcurrentRequests(int threads, IndexedCall call) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();
        try {
            for (int i = 0; i < threads; i++) {
                final int idx = i;
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    start.await(5, TimeUnit.SECONDS);
                    try {
                        return call.execute(idx);
                    } catch (Exception ex) {
                        return 500;
                    }
                }));
            }
            ready.await(5, TimeUnit.SECONDS);
            start.countDown();
            List<Integer> statuses = new ArrayList<>();
            for (Future<Integer> f : futures) {
                statuses.add(f.get(15, TimeUnit.SECONDS));
            }
            return statuses;
        } finally {
            pool.shutdownNow();
        }
    }

    private Map<String, String> createAndApproveB2b2cOrder(
            String shopToken, String opsToken, String driver1Token, String stampCode) throws Exception {
        MvcResult createRes = mockMvc.perform(post("/api/orders")
                        .header("Authorization", "Bearer " + shopToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(
                                buildOrderPayload("VAN", "NORMAL", 3.5, 30, 20, 15, "STANDARD", 500_000))))
                .andExpect(status().isCreated())
                .andReturn();
        Map<?, ?> created = objectMapper.readValue(createRes.getResponse().getContentAsString(), Map.class);
        String orderId = String.valueOf(created.get("id"));
        String originHubId = String.valueOf(created.get("originHubId"));
        String destHubId = String.valueOf(created.get("destHubId"));

        MvcResult appRes = mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-approve")
                        .header("Authorization", "Bearer " + opsToken))
                .andExpect(status().isOk())
                .andReturn();
        String leg1Id = String.valueOf(((Map<?, ?>) objectMapper.readValue(
                appRes.getResponse().getContentAsString(), Map.class).get("activeLeg")).get("id"));

        mockMvc.perform(post("/api/b2b2c/legs/" + leg1Id + "/accept").header("Authorization", "Bearer " + driver1Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/pickup-from-shop").header("Authorization", "Bearer " + driver1Token)).andExpect(status().isOk());
        mockMvc.perform(post("/api/b2b2c/orders/" + orderId + "/origin-inspect-stock")
                        .header("Authorization", "Bearer " + opsToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("passed", true, "stampCode", stampCode))))
                .andExpect(status().isOk());

        return Map.of("orderId", orderId, "originHubId", originHubId, "destHubId", destHubId);
    }

    private Map<String, Object> buildOrderPayload(
            String vehicleType,
            String cargoType,
            double weightKg,
            int lengthCm,
            int widthCm,
            int heightCm,
            String speed,
            long codAmount) {
        return buildOrderPayloadFull("prov-hn", "prov-dn", "ZONE_WEIGHT", vehicleType,
                cargoType, speed, weightKg, lengthCm, widthCm, heightCm, 0, codAmount);
    }

    private Map<String, Object> buildOrderPayloadFull(
            String originProvinceId,
            String destProvinceId,
            String pricingModel,
            String vehicleType,
            String cargoType,
            String speed,
            double weightKg,
            int lengthCm,
            int widthCm,
            int heightCm,
            long declaredValue,
            long codAmount) {
        return Map.ofEntries(
                Map.entry("originProvinceId", originProvinceId),
                Map.entry("destProvinceId", destProvinceId),
                Map.entry("senderName", "Shop Acceptance Test"),
                Map.entry("senderPhone", "0912345678"),
                Map.entry("senderAddress", "45 Hàng Bông, Hoàn Kiếm, Hà Nội"),
                Map.entry("receiverName", "Khách Hàng Acceptance"),
                Map.entry("receiverPhone", "0987654321"),
                Map.entry("receiverAddress", "123 Lê Duẩn, Hải Châu, Đà Nẵng"),
                Map.entry("lengthCm", lengthCm),
                Map.entry("widthCm", widthCm),
                Map.entry("heightCm", heightCm),
                Map.entry("actualWeightKg", weightKg),
                Map.entry("cargoType", cargoType),
                Map.entry("serviceSpeed", speed),
                Map.entry("deliveryModel", "DOOR_TO_DOOR"),
                Map.entry("feePayer", "SENDER"),
                Map.entry("vehicleType", vehicleType),
                Map.entry("pricingModel", pricingModel),
                Map.entry("declaredValue", declaredValue),
                Map.entry("codAmount", codAmount)
        );
    }

    private long calculateFrontendEquivalentFee(
            String originId, String destId, String model, String vehicleType,
            String cargoType, String speed, String tier,
            double l, double w, double h, double actualKg, long declared, long cod) {
        ProvinceEntity orig = provinceRepository.findById(originId).orElseThrow();
        ProvinceEntity dest = provinceRepository.findById(destId).orElseThrow();
        String zone = orig.getId().equals(dest.getId()) ? "INTRA_PROVINCE"
                : (orig.isRemote() || dest.isRemote()) ? "REMOTE"
                : orig.getRegion().equals(dest.getRegion()) ? "INTRA_REGION" : "INTER_REGION";

        double standardDistKm;
        if (orig.getId().equals(dest.getId())) {
            standardDistKm = 18.0;
        } else {
            double dLat = Math.toRadians(dest.getCenterLat() - orig.getCenterLat());
            double dLng = Math.toRadians(dest.getCenterLng() - orig.getCenterLng());
            double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                    + Math.cos(Math.toRadians(orig.getCenterLat())) * Math.cos(Math.toRadians(dest.getCenterLat()))
                    * Math.sin(dLng / 2) * Math.sin(dLng / 2);
            double straight = 6371.0 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
            standardDistKm = Math.max(25.0, Math.round(straight * 1.28));
        }

        List<PricingRuleEntity> rules = pricingRuleRepository.findAll();
        PricingRuleEntity prelimRule = com.superfast.delivery.service.OrderService.findMatchingPricingRule(rules, model, zone, vehicleType);
        int divisor = (prelimRule != null && prelimRule.getVolumetricDivisor() > 0)
                ? prelimRule.getVolumetricDivisor()
                : ("ZONE_WEIGHT".equals(model) ? 5000 : 4000);
        double vol = Math.round(((l * w * h) / divisor) * 100.0) / 100.0;
        double effKg = Math.round(Math.max(actualKg, vol) * 100.0) / 100.0;
        PricingRuleEntity rule = com.superfast.delivery.service.OrderService.findMatchingPricingRule(rules, model, zone, vehicleType, effKg);

        long baseFreight;
        if ("ZONE_WEIGHT".equals(model)) {
            double includedWeight = rule.getMinUnit() > 0 ? rule.getMinUnit() : rule.getMaxUnit();
            long extraUnits = (long) Math.ceil(Math.max(0.0, effKg - includedWeight) / Math.max(0.1, rule.getStepUnit()));
            baseFreight = Math.round(rule.getBasePrice().doubleValue() + extraUnits * rule.getStepPrice().doubleValue());
        } else if ("DISTANCE_TIER".equals(model)) {
            double tollFee = "INTRA_PROVINCE".equals(zone) ? 0.0
                    : ("INTRA_REGION".equals(zone) && "VAN".equals(vehicleType)) ? 80000.0
                    : ("INTER_REGION".equals(zone) && "TRUCK_2T".equals(vehicleType)) ? 250000.0
                    : ("INTER_REGION".equals(zone) && "TRUCK_5T".equals(vehicleType)) ? 350000.0
                    : ("INTER_REGION".equals(zone) && "TRUCK_CONTAINER".equals(vehicleType)) ? 550000.0 : 120000.0;
            baseFreight = Math.round(rule.getBasePrice().doubleValue() + standardDistKm * rule.getStepPrice().doubleValue() + tollFee);
        } else {
            boolean isNorthbound =
                    ("SOUTH".equals(orig.getRegion()) && ("NORTH".equals(dest.getRegion()) || "CENTRAL".equals(dest.getRegion())))
                    || ("CENTRAL".equals(orig.getRegion()) && "NORTH".equals(dest.getRegion()));
            double fullCorridor = isNorthbound
                    ? (rule.getBasePrice().doubleValue() + rule.getStepPrice().doubleValue())
                    : rule.getBasePrice().doubleValue();
            if ("INTRA_PROVINCE".equals(zone)) {
                baseFreight = Math.round(rule.getBasePrice().doubleValue() * 0.25);
            } else if ("INTRA_REGION".equals(zone)) {
                baseFreight = "INTRA_REGION".equals(rule.getZoneType())
                        ? Math.round(rule.getBasePrice().doubleValue())
                        : Math.round(rule.getBasePrice().doubleValue() * 0.35);
            } else {
                boolean fullNS = ("NORTH".equals(orig.getRegion()) && "SOUTH".equals(dest.getRegion()))
                        || ("SOUTH".equals(orig.getRegion()) && "NORTH".equals(dest.getRegion()));
                double ratio = fullNS ? 1.0 : 0.6;
                double remoteFactor = "REMOTE".equals(zone) ? 1.1 : 1.0;
                baseFreight = Math.round(fullCorridor * ratio * remoteFactor);
            }
        }

        double speedFallback = switch (speed) {
            case "EXPRESS" -> 1.8;
            case "FAST" -> 1.3;
            case "ECONOMY" -> 0.8;
            default -> 1.0;
        };
        double speedMult = getSurcharge("SPEED_" + speed, speedFallback);
        long speedAdjusted = Math.round(baseFreight * speedMult);
        double cargoFallback = switch (cargoType) {
            case "FRAGILE" -> 20000.0;
            case "HIGH_VALUE" -> 35000.0;
            case "COLD_CHAIN" -> 65000.0;
            case "BULKY" -> 80000.0;
            case "SPECIAL" -> 50000.0;
            default -> 0.0;
        };
        double cargoFee = getSurcharge("CARGO_" + cargoType, cargoFallback);
        long fuelFee = Math.round((baseFreight * getSurcharge("FUEL_PCT", 5.0)) / 100.0);
        double tierFallback = switch (tier) {
            case "SHOP" -> 8.0;
            case "ENTERPRISE" -> 15.0;
            default -> 0.0;
        };
        double discRate = getSurcharge("DISCOUNT_" + tier, tierFallback);
        long subtotal = speedAdjusted + Math.round(cargoFee) + fuelFee;
        long discount = Math.round((subtotal * discRate) / 100.0);
        long insFee = (declared > 1_000_000 || "HIGH_VALUE".equals(cargoType))
                ? Math.max(15000L, Math.round((declared * getSurcharge("INSURANCE_PCT", 0.5)) / 100.0)) : 0L;
        long codFee = cod > 0 ? Math.max(10000L, Math.round((cod * getSurcharge("COD_PCT", 1.0)) / 100.0)) : 0L;
        return Math.max(12000L, subtotal - discount + insFee + codFee);
    }

    private double getSurcharge(String key, double fallback) {
        return surchargeConfigRepository.findAll().stream()
                .filter(c -> key.equals(c.getConfigKey()))
                .mapToDouble(SurchargeConfigEntity::getConfigValue)
                .findFirst()
                .orElse(fallback);
    }

    private Map<String, String> fetchAndSolveCaptchaSvg() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/public/captcha"))
                .andExpect(status().isOk())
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
        return String.valueOf(body.get("token"));
    }
}
