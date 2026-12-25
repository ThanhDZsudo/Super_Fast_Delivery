package com.superfast.delivery.config;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.entity.AuditLogEntity;
import com.superfast.delivery.entity.CodSettlementEntity;
import com.superfast.delivery.entity.CustomerProfileEntity;
import com.superfast.delivery.entity.DriverProfileEntity;
import com.superfast.delivery.entity.HeroBannerEntity;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.InvoiceEntity;
import com.superfast.delivery.entity.NewsArticleEntity;
import com.superfast.delivery.entity.OrderEntity;
import com.superfast.delivery.entity.OrderStatusHistoryEntity;
import com.superfast.delivery.entity.PricingRuleEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.SavedAddressEntity;
import com.superfast.delivery.entity.ShipmentLegEntity;
import com.superfast.delivery.entity.SurchargeConfigEntity;
import com.superfast.delivery.entity.UserEntity;
import com.superfast.delivery.repository.AuditLogRepository;
import com.superfast.delivery.repository.CodSettlementRepository;
import com.superfast.delivery.repository.CustomerProfileRepository;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.HeroBannerRepository;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.InvoiceRepository;
import com.superfast.delivery.repository.NewsArticleRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.OrderStatusHistoryRepository;
import com.superfast.delivery.repository.PricingRuleRepository;
import com.superfast.delivery.repository.ProvinceRepository;
import com.superfast.delivery.repository.SavedAddressRepository;
import com.superfast.delivery.repository.ShipmentLegRepository;
import com.superfast.delivery.repository.SurchargeConfigRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.security.PermissionCodec;
import com.superfast.delivery.security.PermissionConstants;
import com.superfast.delivery.service.OrderLifecycleService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.io.InputStream;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

@Component
public class DataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    // Local test passwords complying strictly with PASSWORD_REGEX, stored only as BCrypt hashes in DB
    private static final String SEED_SUBADMIN_PASS = "SfdSubAdmin@2026!";
    private static final String SEED_CUSTOMER_PASS = "SfdCustomer@2026!";
    private static final String SEED_STAFF_PASS = "SfdStaff@2026!";
    private static final String SEED_DRIVER_PASS = "SfdDriver@2026!";

    private static final String[] ORDER_STATUSES_13 = {
            "CREATED", "PICKUP_REQUESTED", "PICKED_UP", "IN_ORIGIN_HUB",
            "LINEHAUL_IN_TRANSIT", "IN_TRANSIT_HUB", "IN_DEST_HUB",
            "OUT_FOR_DELIVERY", "DELIVERED", "DELIVERY_FAILED",
            "RETURNING", "RETURNED", "CANCELLED"
    };

    private static final String[] VEHICLE_TYPES = {
            "MOTORBIKE", "VAN", "TRUCK_2T", "TRUCK_5T", "TRUCK_CONTAINER"
    };

    private final ProvinceRepository provinceRepository;
    private final HubRepository hubRepository;
    private final UserRepository userRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final SavedAddressRepository savedAddressRepository;
    private final OrderRepository orderRepository;
    private final ShipmentLegRepository legRepository;
    private final OrderStatusHistoryRepository historyRepository;
    private final PricingRuleRepository pricingRuleRepository;
    private final SurchargeConfigRepository surchargeConfigRepository;
    private final CodSettlementRepository codSettlementRepository;
    private final InvoiceRepository invoiceRepository;
    private final AuditLogRepository auditLogRepository;
    private final HeroBannerRepository heroBannerRepository;
    private final NewsArticleRepository newsArticleRepository;
    private final PasswordEncoder passwordEncoder;
    private final OrderLifecycleService orderLifecycleService;

    private final String superAdminEmail;
    private final String superAdminPassword;

    public DataSeeder(
            ProvinceRepository provinceRepository,
            HubRepository hubRepository,
            UserRepository userRepository,
            CustomerProfileRepository customerProfileRepository,
            DriverProfileRepository driverProfileRepository,
            SavedAddressRepository savedAddressRepository,
            OrderRepository orderRepository,
            ShipmentLegRepository legRepository,
            OrderStatusHistoryRepository historyRepository,
            PricingRuleRepository pricingRuleRepository,
            SurchargeConfigRepository surchargeConfigRepository,
            CodSettlementRepository codSettlementRepository,
            InvoiceRepository invoiceRepository,
            AuditLogRepository auditLogRepository,
            HeroBannerRepository heroBannerRepository,
            NewsArticleRepository newsArticleRepository,
            PasswordEncoder passwordEncoder,
            OrderLifecycleService orderLifecycleService,
            @Value("${app.super-admin.email:}") String superAdminEmail,
            @Value("${app.super-admin.password:}") String superAdminPassword) {
        this.provinceRepository = provinceRepository;
        this.hubRepository = hubRepository;
        this.userRepository = userRepository;
        this.customerProfileRepository = customerProfileRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.savedAddressRepository = savedAddressRepository;
        this.orderRepository = orderRepository;
        this.legRepository = legRepository;
        this.historyRepository = historyRepository;
        this.pricingRuleRepository = pricingRuleRepository;
        this.surchargeConfigRepository = surchargeConfigRepository;
        this.codSettlementRepository = codSettlementRepository;
        this.invoiceRepository = invoiceRepository;
        this.auditLogRepository = auditLogRepository;
        this.heroBannerRepository = heroBannerRepository;
        this.newsArticleRepository = newsArticleRepository;
        this.passwordEncoder = passwordEncoder;
        this.orderLifecycleService = orderLifecycleService;
        this.superAdminEmail = superAdminEmail == null ? "" : superAdminEmail.trim();
        this.superAdminPassword = superAdminPassword == null ? "" : superAdminPassword.trim();
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        List<ProvinceEntity> provinces = seedProvinces();
        List<HubEntity> hubs = seedHubs(provinces);
        seedPricingAndSurcharges();
        seedSuperAdmin();
        seedSubAdmins(hubs);
        List<UserEntity> customers = seedCustomers(provinces);
        seedOperationsStaff(hubs);
        seedDrivers(provinces, hubs);
        seedOrders90(customers, provinces);
        seedShowcaseTrackingOrders(customers);
        orderLifecycleService.reconcileAllActiveOrders();
        seedSampleCodAndAudit(customers);
        seedHeroBannersAndNews();
        log.info("Super Fast Delivery DataSeeder ready: {} provinces, {} hubs, {} users, {} orders",
                provinceRepository.count(), hubRepository.count(), userRepository.count(), orderRepository.count());
    }

    private List<ProvinceEntity> seedProvinces() {
        Object[][] raw = {
                {"prov-hn", "HN", "Hà Nội", "NORTH", 21.0285, 105.8542, false},
                {"prov-hp", "HP", "Hải Phòng", "NORTH", 20.8449, 106.6881, false},
                {"prov-qn", "QN", "Quảng Ninh", "NORTH", 20.9712, 107.0448, false},
                {"prov-bn", "BN", "Bắc Ninh", "NORTH", 21.1861, 106.0763, false},
                {"prov-hd", "HD", "Hải Dương", "NORTH", 20.9373, 106.3146, false},
                {"prov-hy", "HY", "Hưng Yên", "NORTH", 20.6464, 106.0511, false},
                {"prov-vp", "VP", "Vĩnh Phúc", "NORTH", 21.3089, 105.6049, false},
                {"prov-tb", "TB", "Thái Bình", "NORTH", 20.4463, 106.3366, false},
                {"prov-nd", "ND", "Nam Định", "NORTH", 20.4388, 106.1621, false},
                {"prov-nb", "NB", "Ninh Bình", "NORTH", 20.2506, 105.9745, false},
                {"prov-hnam", "HNA", "Hà Nam", "NORTH", 20.5453, 105.9122, false},
                {"prov-tn", "TN", "Thái Nguyên", "NORTH", 21.5672, 105.8252, false},
                {"prov-pt", "PT", "Phú Thọ", "NORTH", 21.3227, 105.402, false},
                {"prov-bg", "BG", "Bắc Giang", "NORTH", 21.2731, 106.1946, false},
                {"prov-ls", "LS", "Lạng Sơn", "NORTH", 21.8537, 106.7615, true},
                {"prov-cb", "CB", "Cao Bằng", "NORTH", 22.6657, 106.2579, true},
                {"prov-hg", "HG", "Hà Giang", "NORTH", 22.8233, 104.9836, true},
                {"prov-tq", "TQ", "Tuyên Quang", "NORTH", 21.8236, 105.2142, false},
                {"prov-yb", "YB", "Yên Bái", "NORTH", 21.7229, 104.9113, false},
                {"prov-lc", "LC", "Lào Cai", "NORTH", 22.4856, 103.9707, true},
                {"prov-lch", "LCH", "Lai Châu", "NORTH", 22.3964, 103.4582, true},
                {"prov-db", "DB", "Điện Biên", "NORTH", 21.386, 103.023, true},
                {"prov-sl", "SL", "Sơn La", "NORTH", 21.3256, 103.9188, true},
                {"prov-hb", "HB", "Hòa Bình", "NORTH", 20.8133, 105.3383, false},
                {"prov-bk", "BK", "Bắc Kạn", "NORTH", 22.147, 105.8348, true},
                {"prov-th", "TH", "Thanh Hóa", "CENTRAL", 19.8067, 105.7852, false},
                {"prov-na", "NA", "Nghệ An", "CENTRAL", 18.6796, 105.6813, false},
                {"prov-ht", "HT", "Hà Tĩnh", "CENTRAL", 18.3559, 105.8877, false},
                {"prov-qb", "QB", "Quảng Bình", "CENTRAL", 17.4689, 106.6223, false},
                {"prov-qt", "QT", "Quảng Trị", "CENTRAL", 16.8163, 107.1003, false},
                {"prov-hue", "HUE", "Thừa Thiên Huế", "CENTRAL", 16.4637, 107.5909, false},
                {"prov-dn", "DN", "Đà Nẵng", "CENTRAL", 16.0544, 108.2022, false},
                {"prov-qna", "QNA", "Quảng Nam", "CENTRAL", 15.5736, 108.474, false},
                {"prov-qng", "QNG", "Quảng Ngãi", "CENTRAL", 15.1214, 108.8044, false},
                {"prov-bd", "BD", "Bình Định", "CENTRAL", 13.7829, 109.2197, false},
                {"prov-py", "PY", "Phú Yên", "CENTRAL", 13.0882, 109.0929, false},
                {"prov-kh", "KH", "Khánh Hòa", "CENTRAL", 12.2388, 109.1967, false},
                {"prov-nt", "NT", "Ninh Thuận", "CENTRAL", 11.5643, 108.9886, false},
                {"prov-bth", "BTH", "Bình Thuận", "CENTRAL", 10.9289, 108.1021, false},
                {"prov-kt", "KT", "Kon Tum", "CENTRAL", 14.3498, 108.0005, true},
                {"prov-gl", "GL", "Gia Lai", "CENTRAL", 13.9833, 108.0, false},
                {"prov-dl", "DL", "Đắk Lắk", "CENTRAL", 12.6667, 108.05, false},
                {"prov-dno", "DNO", "Đắk Nông", "CENTRAL", 12.0033, 107.6907, true},
                {"prov-ld", "LD", "Lâm Đồng", "CENTRAL", 11.9404, 108.4583, false},
                {"prov-hcm", "HCM", "TP. Hồ Chí Minh", "SOUTH", 10.8231, 106.6297, false},
                {"prov-bdu", "BDU", "Bình Dương", "SOUTH", 11.0, 106.6522, false},
                {"prov-dna", "DNA", "Đồng Nai", "SOUTH", 10.9574, 106.8427, false},
                {"prov-brvt", "BRVT", "Bà Rịa – Vũng Tàu", "SOUTH", 10.346, 107.0843, false},
                {"prov-bp", "BP", "Bình Phước", "SOUTH", 11.535, 106.8832, false},
                {"prov-tni", "TNI", "Tây Ninh", "SOUTH", 11.3105, 106.0983, false},
                {"prov-la", "LA", "Long An", "SOUTH", 10.533, 106.412, false},
                {"prov-tg", "TG", "Tiền Giang", "SOUTH", 10.36, 106.36, false},
                {"prov-bt", "BT", "Bến Tre", "SOUTH", 10.2434, 106.3756, false},
                {"prov-tv", "TV", "Trà Vinh", "SOUTH", 9.9347, 106.3456, false},
                {"prov-vl", "VL", "Vĩnh Long", "SOUTH", 10.2537, 105.9722, false},
                {"prov-dt", "DT", "Đồng Tháp", "SOUTH", 10.4602, 105.6329, false},
                {"prov-ag", "AG", "An Giang", "SOUTH", 10.3864, 105.4352, false},
                {"prov-kg", "KG", "Kiên Giang", "SOUTH", 10.0125, 105.0809, true},
                {"prov-ct", "CT", "Cần Thơ", "SOUTH", 10.0452, 105.7469, false},
                {"prov-hg2", "HGI", "Hậu Giang", "SOUTH", 9.7845, 105.4701, false},
                {"prov-st", "ST", "Sóc Trăng", "SOUTH", 9.6037, 105.98, false},
                {"prov-bl", "BL", "Bạc Liêu", "SOUTH", 9.2941, 105.7278, false},
                {"prov-cm", "CM", "Cà Mau", "SOUTH", 9.1769, 105.1524, true}
        };
        for (Object[] r : raw) {
            String id = (String) r[0];
            if (!provinceRepository.existsById(id)) {
                ProvinceEntity p = new ProvinceEntity();
                p.setId(id);
                p.setCode((String) r[1]);
                p.setName((String) r[2]);
                p.setRegion((String) r[3]);
                p.setCenterLat((double) r[4]);
                p.setCenterLng((double) r[5]);
                p.setRemote((boolean) r[6]);
                p.setActive(true);
                provinceRepository.save(p);
            }
        }
        return provinceRepository.findAll();
    }

    private List<HubEntity> seedHubs(List<ProvinceEntity> provinces) {
        java.util.List<HubEntity> batch = new java.util.ArrayList<>();
        for (ProvinceEntity p : provinces) {
            String hubId = "hub-" + p.getCode().toLowerCase() + "-01";
            if (!hubRepository.existsById(hubId)) {
                HubEntity h = new HubEntity();
                h.setId(hubId);
                h.setHubCode("HUB-" + p.getCode() + "-01");
                h.setName("Kho tổng " + p.getName());
                h.setProvinceId(p.getId());
                h.setProvinceName(p.getName());
                h.setDistrict("Trung tâm " + p.getName());
                h.setAddress("Trục QL1A / Trung tâm vận tải " + p.getName());
                h.setHubType("PROVINCIAL_HUB");
                h.setLat(p.getCenterLat());
                h.setLng(p.getCenterLng());
                h.setWorkingHours("06:00 - 22:00");
                h.setActive(true);
                batch.add(h);
            }
            // Seed 14 district/ward post office points per province safely inland (882+ nationwide branches)
            boolean coastal = java.util.Set.of("QN","TB","ND","NB","TH","NA","HT","QB","QT","HUE","DN","QNA","QNG","BD","PY","KH","NT","BTH","BRVT","HCM","TG","BT","TV","ST","BL","CM").contains(p.getCode());
            for (int k = 1; k <= 14; k++) {
                String bcId = "bc-" + p.getCode().toLowerCase() + "-d" + String.format("%02d", k);
                if (!hubRepository.existsById(bcId)) {
                    double angle = (k / 14.0) * Math.PI * 2;
                    double ring = 0.03 + (k % 3) * 0.04;
                    double dLat = Math.sin(angle) * ring;
                    double dLng = coastal ? -Math.abs(Math.cos(angle) * ring) - 0.012 : Math.cos(angle) * ring;
                    HubEntity bc = new HubEntity();
                    bc.setId(bcId);
                    bc.setHubCode("BC-" + p.getCode() + "-" + String.format("%02d", k));
                    bc.setName("Bưu cục Khu vực #" + k + " — " + p.getName());
                    bc.setProvinceId(p.getId());
                    bc.setProvinceName(p.getName());
                    bc.setDistrict("Khu vực " + k + " (" + p.getName() + ")");
                    bc.setAddress("Số " + (15 + k * 12) + " Đường Trung tâm, " + p.getName());
                    bc.setHubType("POST_OFFICE");
                    bc.setLat(Math.min(23.15, Math.max(8.72, p.getCenterLat() + dLat)));
                    bc.setLng(Math.min(109.25, Math.max(102.95, p.getCenterLng() + dLng)));
                    bc.setWorkingHours("08:00 - 18:00");
                    bc.setActive(true);
                    batch.add(bc);
                }
            }
        }
        if (!batch.isEmpty()) {
            hubRepository.saveAll(batch);
        }
        return hubRepository.findAll();
    }

    private void seedPricingAndSurcharges() {
        if (pricingRuleRepository.count() == 0) {
            Object[][] rules = {
                    {"pr-01", "PR-01", "ZONE_WEIGHT", "INTRA_PROVINCE", "MOTORBIKE", 0.0, 2.0, 18000, 0.5, 3000},
                    {"pr-02", "PR-02", "ZONE_WEIGHT", "INTRA_PROVINCE", "VAN", 0.0, 50.0, 45000, 1.0, 4500},
                    {"pr-03", "PR-03", "ZONE_WEIGHT", "INTRA_REGION", "TRUCK_2T", 0.0, 5.0, 42000, 1.0, 6000},
                    {"pr-04", "PR-04", "ZONE_WEIGHT", "INTER_REGION", "TRUCK_2T", 0.0, 5.0, 65000, 1.0, 8500},
                    {"pr-05", "PR-05", "ZONE_WEIGHT", "INTER_REGION", "TRUCK_5T", 0.0, 5.0, 75000, 1.0, 9500},
                    {"pr-06", "PR-06", "DISTANCE_TIER", "INTER_REGION", "TRUCK_2T", 0.0, 2000.0, 220000, 1.0, 13500},
                    {"pr-07", "PR-07", "TRUCK_CHARTER", "INTER_REGION", "TRUCK_5T", 0.0, 2000.0, 680000, 1.0, 18500}
            };
            for (Object[] r : rules) {
                PricingRuleEntity e = new PricingRuleEntity();
                e.setId((String) r[0]);
                e.setCode((String) r[1]);
                e.setPricingModel((String) r[2]);
                e.setZoneType((String) r[3]);
                e.setVehicleType((String) r[4]);
                e.setMinUnit((double) r[5]);
                e.setMaxUnit((double) r[6]);
                e.setBasePrice(BigDecimal.valueOf((int) r[7]));
                e.setStepUnit((double) r[8]);
                e.setStepPrice(BigDecimal.valueOf((int) r[9]));
                e.setVolumetricDivisor(4000);
                e.setActive(true);
                pricingRuleRepository.save(e);
            }
        }
        if (surchargeConfigRepository.count() == 0) {
            Object[][] cfgs = {
                    {"sc-1", "SPEED_EXPRESS", "Hệ số Hỏa tốc (Express)", "SPEED", 1.8, null, "MULTIPLIER"},
                    {"sc-2", "SPEED_FAST", "Hệ số Nhanh (Fast)", "SPEED", 1.3, null, "MULTIPLIER"},
                    {"sc-3", "SPEED_STANDARD", "Hệ số Chuẩn (Standard)", "SPEED", 1.0, null, "MULTIPLIER"},
                    {"sc-4", "SPEED_ECONOMY", "Hệ số Tiết kiệm (Economy)", "SPEED", 0.8, null, "MULTIPLIER"},
                    {"sc-5", "FUEL_PCT", "Phụ phí nhiên liệu xăng/dầu", "FUEL", 5.0, null, "PERCENT"}
            };
            for (Object[] c : cfgs) {
                SurchargeConfigEntity e = new SurchargeConfigEntity();
                e.setId((String) c[0]);
                e.setConfigKey((String) c[1]);
                e.setLabel((String) c[2]);
                e.setCategory((String) c[3]);
                e.setConfigValue((double) c[4]);
                e.setMinFee(null);
                e.setUnit((String) c[6]);
                surchargeConfigRepository.save(e);
            }
        }
    }

    private void seedSuperAdmin() {
        if (superAdminEmail.isBlank() || superAdminPassword.isBlank()) {
            log.warn("SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD chưa được cấu hình — bỏ qua khởi tạo Admin tổng.");
            return;
        }
        if (userRepository.findFirstBySuperAdminTrue().isPresent()
                || userRepository.findByEmailIgnoreCase(superAdminEmail).isPresent()) {
            return;
        }
        UserEntity sa = new UserEntity();
        sa.setId("user-super-admin");
        sa.setEmail(superAdminEmail);
        sa.setPhone("0909000001");
        sa.setFullName("Admin Tổng Super Fast Delivery");
        sa.setPasswordHash(passwordEncoder.encode(superAdminPassword));
        sa.setRole("ADMIN");
        sa.setAccountStatus("ACTIVE");
        sa.setSuperAdmin(true);
        sa.setPermissions(PermissionCodec.encode(PermissionConstants.ALL_PERMISSIONS));
        sa.setMustChangePassword(false);
        sa.setManagedRegion("ALL");
        sa.setCreatedAt(Instant.now());
        userRepository.save(sa);
    }

    private void seedSubAdmins(List<HubEntity> hubs) {
        String hnHub = hubs.stream().filter(h -> "HUB-HN-01".equals(h.getHubCode())).findFirst().map(HubEntity::getId).orElse(hubs.get(0).getId());
        String dnHub = hubs.stream().filter(h -> "HUB-DN-01".equals(h.getHubCode())).findFirst().map(HubEntity::getId).orElse(hubs.get(0).getId());
        String hcmHub = hubs.stream().filter(h -> "HUB-HCM-01".equals(h.getHubCode())).findFirst().map(HubEntity::getId).orElse(hubs.get(0).getId());

        Object[][] subs = {
                {"user-sub-01", "subadmin.north@superfast.vn", "0909000101", "Trần Quốc Bảo (Admin phụ Miền Bắc)",
                        List.of(PermissionConstants.MANAGE_DRIVERS, PermissionConstants.MANAGE_STAFF), "NORTH", hnHub},
                {"user-sub-02", "subadmin.finance@superfast.vn", "0909000102", "Lê Thu Hà (Admin phụ Kế toán COD)",
                        List.of(PermissionConstants.MANAGE_COD, PermissionConstants.VIEW_REPORTS), "ALL", hcmHub},
                {"user-sub-03", "subadmin.central@superfast.vn", "0909000103", "Võ Minh Khoa (Admin phụ Miền Trung)",
                        List.of(PermissionConstants.MANAGE_HUBS, PermissionConstants.MANAGE_PRICING), "CENTRAL", dnHub}
        };

        for (Object[] s : subs) {
            String email = (String) s[1];
            if (userRepository.findByEmailIgnoreCase(email).isEmpty()) {
                UserEntity u = new UserEntity();
                u.setId((String) s[0]);
                u.setEmail(email);
                u.setPhone((String) s[2]);
                u.setFullName((String) s[3]);
                u.setPasswordHash(passwordEncoder.encode(SEED_SUBADMIN_PASS));
                u.setRole("ADMIN");
                u.setAccountStatus("ACTIVE");
                u.setSuperAdmin(false);
                @SuppressWarnings("unchecked")
                List<String> perms = (List<String>) s[4];
                u.setPermissions(PermissionCodec.encode(perms));
                u.setMustChangePassword(false);
                u.setManagedRegion((String) s[5]);
                u.setAssignedHubId((String) s[6]);
                u.setCreatedAt(Instant.now());
                userRepository.save(u);
            }
        }
    }

    private List<UserEntity> seedCustomers(List<ProvinceEntity> provinces) {
        String[] tiers = {"INDIVIDUAL", "SHOP", "ENTERPRISE"};
        for (int i = 1; i <= 18; i++) {
            String id = String.format("user-cust-%02d", i);
            String email = String.format("khachhang%02d@superfast.vn", i);
            if (userRepository.findByEmailIgnoreCase(email).isEmpty()) {
                String tier = tiers[(i - 1) % 3];
                UserEntity u = new UserEntity();
                u.setId(id);
                u.setEmail(email);
                u.setPhone(String.format("0912000%03d", i));
                u.setFullName("ENTERPRISE".equals(tier)
                        ? String.format("Công ty Logistics Đối tác %02d", i)
                        : "SHOP".equals(tier)
                            ? String.format("Shop TMĐT Minh Anh %02d", i)
                            : String.format("Nguyễn Văn Khách %02d", i));
                u.setPasswordHash(passwordEncoder.encode(SEED_CUSTOMER_PASS));
                u.setRole("CUSTOMER");
                u.setAccountStatus("ACTIVE");
                u.setSuperAdmin(false);
                u.setPermissions("[]");
                u.setMustChangePassword(false);
                u.setCreatedAt(Instant.now());
                userRepository.save(u);

                CustomerProfileEntity cp = new CustomerProfileEntity();
                cp.setId("cp-" + id);
                cp.setUserId(id);
                cp.setTier(tier);
                cp.setCompanyName(u.getFullName());
                cp.setTaxCode("ENTERPRISE".equals(tier) ? String.format("0108840%03d", i) : null);
                cp.setDiscountRate("ENTERPRISE".equals(tier) ? 15.0 : "SHOP".equals(tier) ? 8.0 : 0.0);
                cp.setCreditLimit("ENTERPRISE".equals(tier) ? BigDecimal.valueOf(50_000_000) : BigDecimal.ZERO);
                cp.setCurrentDebt("ENTERPRISE".equals(tier) ? BigDecimal.valueOf(12_500_000) : BigDecimal.ZERO);
                cp.setBankName(i % 2 == 0 ? "Techcombank" : "Vietcombank");
                cp.setBankAccountNumber(String.format("190345678%04d", i));
                customerProfileRepository.save(cp);

                ProvinceEntity p = provinces.get((i * 3) % provinces.size());
                SavedAddressEntity addr = new SavedAddressEntity();
                addr.setId("addr-" + id);
                addr.setCustomerId(id);
                addr.setLabel("Kho gửi hàng mặc định #" + i);
                addr.setContactName(u.getFullName());
                addr.setPhone(u.getPhone());
                addr.setProvinceId(p.getId());
                addr.setWard("Trung tâm " + p.getName());
                addr.setStreetAddress(String.format("%d Đường Trần Hưng Đạo, %s", 10 + i * 3, p.getName()));
                addr.setLat(p.getCenterLat());
                addr.setLng(p.getCenterLng());
                addr.setDefaultAddress(true);
                savedAddressRepository.save(addr);
            }
        }
        return userRepository.findAllByRole("CUSTOMER");
    }

    private void seedOperationsStaff(List<HubEntity> hubs) {
        for (int i = 1; i <= 18; i++) {
            String email = String.format("nhanvien%02d@superfast.vn", i);
            if (userRepository.findByEmailIgnoreCase(email).isEmpty()) {
                HubEntity hub = hubs.get((i - 1) % Math.min(hubs.size(), 9));
                String status = i <= 12 ? "ACTIVE" : (i <= 16 ? "PENDING_APPROVAL" : "LOCKED");
                UserEntity u = new UserEntity();
                u.setId(String.format("user-staff-%02d", i));
                u.setEmail(email);
                u.setPhone(String.format("0988100%03d", i));
                u.setFullName(String.format("Nhân viên Kho %02d (%s)", i, hub.getProvinceName()));
                u.setPasswordHash(passwordEncoder.encode(SEED_STAFF_PASS));
                u.setRole("OPERATIONS_STAFF");
                u.setAccountStatus(status);
                u.setAssignedHubId(hub.getId());
                u.setSuperAdmin(false);
                u.setPermissions("[]");
                u.setMustChangePassword(false);
                if ("LOCKED".equals(status)) {
                    u.setRejectionReason("Tài khoản tạm ngưng do chuyển công tác.");
                }
                u.setCreatedAt(Instant.now());
                userRepository.save(u);
            }
        }
    }

    private void seedDrivers(List<ProvinceEntity> provinces, List<HubEntity> hubs) {
        for (int i = 1; i <= 18; i++) {
            String email = String.format("taixe%02d@superfast.vn", i);
            if (userRepository.findByEmailIgnoreCase(email).isEmpty()) {
                ProvinceEntity prov = provinces.get((i * 2) % Math.min(provinces.size(), 15));
                HubEntity hub = hubs.stream()
                        .filter(h -> prov.getId().equals(h.getProvinceId()))
                        .findFirst()
                        .orElse(hubs.get(0));
                String status = i <= 11 ? "ACTIVE" : (i <= 16 ? "PENDING_APPROVAL" : "LOCKED");
                String vt = VEHICLE_TYPES[(i - 1) % VEHICLE_TYPES.length];

                UserEntity u = new UserEntity();
                u.setId(String.format("user-drv-%02d", i));
                u.setEmail(email);
                u.setPhone(String.format("0977200%03d", i));
                u.setFullName(String.format("Tài xế %02d (%s)", i, prov.getName()));
                u.setPasswordHash(passwordEncoder.encode(SEED_DRIVER_PASS));
                u.setRole("DRIVER");
                u.setAccountStatus(status);
                u.setAssignedHubId(hub.getId());
                u.setSuperAdmin(false);
                u.setPermissions("[]");
                u.setMustChangePassword(false);
                if ("LOCKED".equals(status)) {
                    u.setRejectionReason("GPLX hết hạn — cần cập nhật bổ sung.");
                }
                u.setCreatedAt(Instant.now());
                userRepository.save(u);

                DriverProfileEntity d = new DriverProfileEntity();
                d.setId(String.format("drv-%02d", i));
                d.setUserId(u.getId());
                d.setHomeProvinceId(prov.getId());
                d.setHomeHubId(hub.getId());
                d.setVehicleType(vt);
                d.setPlateNumber(String.format("29H-%03d.%02d", 100 + i * 7, 10 + i));
                d.setLicenseNumber(String.format("01019500%04d", i));
                d.setMaxWeightKg(switch (vt) {
                    case "MOTORBIKE" -> 50;
                    case "VAN" -> 800;
                    case "TRUCK_2T" -> 2000;
                    case "TRUCK_5T" -> 5000;
                    default -> 28000;
                });
                d.setMaxVolumeCbm(switch (vt) {
                    case "MOTORBIKE" -> 0.25;
                    case "VAN" -> 5.0;
                    case "TRUCK_2T" -> 10.0;
                    case "TRUCK_5T" -> 22.0;
                    default -> 65.0;
                });
                d.setAvailable("ACTIVE".equals(status));
                d.setGplxDocName("gplx_" + d.getId() + ".jpg");
                d.setVehicleDocName("dang_kiem_" + d.getId() + ".jpg");
                d.setSubmittedAt("20/12/2026");
                driverProfileRepository.save(d);
            }
        }
    }

    private void seedOrders90(List<UserEntity> customers, List<ProvinceEntity> provinces) {
        int globalSeq = 0;
        for (int cIdx = 0; cIdx < customers.size(); cIdx++) {
            UserEntity cust = customers.get(cIdx);
            for (int j = 1; j <= 5; j++) {
                globalSeq++;
                String waybillCode = String.format("SFD-2612-%05d", 80000 + globalSeq);
                if (orderRepository.existsByWaybillCodeIgnoreCase(waybillCode)) {
                    continue;
                }
                boolean isShortSeed = (j == 1 || j == 2);
                ProvinceEntity origin = provinces.get((cIdx * 2) % provinces.size());
                ProvinceEntity dest = isShortSeed
                        ? origin
                        : provinces.get((cIdx * 2 + j + 5) % provinces.size());
                // Ensure mix of active short/long orders, elapsed auto-arrived orders, and exception states
                String status = (j == 5)
                        ? "IN_ORIGIN_HUB" // older elapsed order -> auto-promotes to DELIVERED via OrderLifecycleService!
                        : ORDER_STATUSES_13[(globalSeq - 1) % ORDER_STATUSES_13.length];
                String vt = VEHICLE_TYPES[(globalSeq - 1) % VEHICLE_TYPES.length];
                long cod = (j == 5 || globalSeq % 2 == 0)
                        ? 500_000L + (globalSeq * 150_000L)
                        : 0L;
                long fee = 65_000L + (globalSeq * 4_500L);
                String ordId = String.format("ord-seed-%03d", globalSeq);

                String zoneType = origin.getId().equals(dest.getId()) ? "INTRA_PROVINCE" : "INTER_REGION";
                double distKm = origin.getId().equals(dest.getId()) ? 18.0 : 760.0 + ((globalSeq % 5) * 180.0);
                String speed = j % 2 == 0 ? "FAST" : "STANDARD";

                java.time.ZonedDateTime nowVn = java.time.ZonedDateTime.now(OrderLifecycleService.VN_ZONE);
                long hoursAgo = switch (j) {
                    case 5 -> 96L;  // 4 days ago -> auto DELIVERED
                    case 4 -> 72L;  // 3 days ago -> auto DELIVERED if not failed/returning/cancelled
                    case 3 -> 16L;  // Long order in transit
                    case 2 -> 3L;   // Short order active
                    default -> 1L;
                };
                String createdIso = nowVn.minusHours(hoursAgo).format(OrderLifecycleService.ISO_FMT);
                String updatedIso = nowVn.minusMinutes(10L + (globalSeq % 50)).format(OrderLifecycleService.ISO_FMT);
                OrderLifecycleService.SlaSpec sla = orderLifecycleService.computeSlaSpec(zoneType, speed, distKm, createdIso);

                OrderEntity ord = new OrderEntity();
                ord.setId(ordId);
                ord.setWaybillCode(waybillCode);
                ord.setCustomerId(cust.getId());
                ord.setOriginProvinceId(origin.getId());
                ord.setDestProvinceId(dest.getId());
                ord.setSenderName(cust.getFullName());
                ord.setSenderPhone(cust.getPhone());
                ord.setSenderAddress(String.format("%d Xuân Thủy, %s", 20 + globalSeq, origin.getName()));
                ord.setReceiverName("Người nhận #" + globalSeq);
                ord.setReceiverPhone(String.format("0905110%03d", globalSeq));
                ord.setReceiverAddress(String.format("%d Lê Duẩn, %s", 100 + globalSeq, dest.getName()));
                ord.setReceiverLat(dest.getCenterLat());
                ord.setReceiverLng(dest.getCenterLng());
                ord.setLengthCm(40);
                ord.setWidthCm(30);
                ord.setHeightCm(25);
                ord.setActualWeightKg(5.0 + (j * 2.5));
                ord.setChargeableWeightKg(7.5 + (j * 2.5));
                ord.setCargoType("NORMAL");
                ord.setServiceSpeed(speed);
                ord.setDeliveryModel("DOOR_TO_DOOR");
                ord.setFeePayer("SENDER");
                ord.setVehicleType(vt);
                ord.setPricingModel("ZONE_WEIGHT");
                ord.setZoneType(zoneType);
                ord.setStandardDistanceKm(distKm);
                ord.setDeclaredValue(BigDecimal.valueOf(2_000_000));
                ord.setCodAmount(BigDecimal.valueOf(cod));
                ord.setTotalShippingFee(BigDecimal.valueOf(fee));
                ord.setStatus(status);
                ord.setFailedAttempts("DELIVERY_FAILED".equals(status) ? 2 : 0);
                ord.setCodSettlementId(null);
                ord.setEstimatedDeliveryAt(sla.estimatedDeliveryAt().format(OrderLifecycleService.ISO_FMT));
                ord.setEtaLabel(sla.etaDisplayLabel());
                ord.setCreatedAt(createdIso);
                ord.setUpdatedAt(updatedIso);
                orderRepository.save(ord);

                ShipmentLegEntity leg = new ShipmentLegEntity();
                leg.setId("leg-seed-" + globalSeq);
                leg.setOrderId(ordId);
                leg.setWaybillCode(waybillCode);
                leg.setLegSequence(1);
                leg.setLegType(origin.getId().equals(dest.getId()) ? "LAST_MILE" : "INTER_PROVINCE");
                leg.setFromProvinceId(origin.getId());
                leg.setToProvinceId(dest.getId());
                leg.setFromLabel(ord.getSenderAddress());
                leg.setToLabel(ord.getReceiverAddress());
                leg.setStatus("DELIVERED".equals(status) ? "COMPLETED" : "PENDING");
                legRepository.save(leg);

                OrderStatusHistoryEntity hist = new OrderStatusHistoryEntity();
                hist.setId("hist-seed-" + globalSeq);
                hist.setOrderId(ordId);
                hist.setStatus(status);
                hist.setTitle("Cập nhật trạng thái: " + status);
                hist.setDescription("Đơn hàng " + waybillCode + " tuyến " + origin.getName() + " → " + dest.getName());
                hist.setActorName("Hệ thống Super Fast Delivery");
                hist.setLocation(dest.getName());
                hist.setCreatedAt(updatedIso);
                historyRepository.save(hist);
            }
        }
    }

    private void seedShowcaseTrackingOrders(List<UserEntity> customers) {
        if (customers.isEmpty()) return;
        String customerId = customers.get(0).getId();
        java.time.ZonedDateTime nowVn = java.time.ZonedDateTime.now(OrderLifecycleService.VN_ZONE);
        java.time.format.DateTimeFormatter isoFmt = OrderLifecycleService.ISO_FMT;

        // 1. SFD-2612-90124 (Nội thành Hà Nội -> Cầu Giấy OUT_FOR_DELIVERY)
        if (!orderRepository.existsByWaybillCodeIgnoreCase("SFD-2612-90124")) {
            OrderEntity o2 = new OrderEntity();
            o2.setId("ord-2");
            o2.setWaybillCode("SFD-2612-90124");
            o2.setCustomerId(customerId);
            o2.setOriginProvinceId("prov-hn");
            o2.setDestProvinceId("prov-hn");
            o2.setSenderName("Shop Thời Trang Minh Anh");
            o2.setSenderPhone("0912345678");
            o2.setSenderAddress("45 Hàng Bông, Hoàn Kiếm, Hà Nội");
            o2.setReceiverName("Nguyễn Văn An");
            o2.setReceiverPhone("0987654321");
            o2.setReceiverAddress("144 Xuân Thủy, Dịch Vọng Hậu, Cầu Giấy, Hà Nội");
            o2.setReceiverLat(21.0368);
            o2.setReceiverLng(105.7824);
            o2.setLengthCm(35);
            o2.setWidthCm(25);
            o2.setHeightCm(20);
            o2.setActualWeightKg(4.5);
            o2.setChargeableWeightKg(4.5);
            o2.setCargoType("FRAGILE");
            o2.setServiceSpeed("FAST");
            o2.setDeliveryModel("DOOR_TO_DOOR");
            o2.setFeePayer("SENDER");
            o2.setVehicleType("VAN");
            o2.setPricingModel("ZONE_WEIGHT");
            o2.setZoneType("INTRA_PROVINCE");
            o2.setStandardDistanceKm(18);
            o2.setDeclaredValue(BigDecimal.valueOf(2_000_000));
            o2.setCodAmount(BigDecimal.valueOf(1_250_000));
            o2.setTotalShippingFee(BigDecimal.valueOf(86_790));
            o2.setStatus("OUT_FOR_DELIVERY");
            o2.setFailedAttempts(0);
            String created2 = nowVn.minusMinutes(255).format(isoFmt);
            OrderLifecycleService.SlaSpec sla2 = orderLifecycleService.computeSlaSpec("INTRA_PROVINCE", "FAST", 18, created2);
            o2.setEstimatedDeliveryAt(sla2.estimatedDeliveryAt().format(isoFmt));
            o2.setEtaLabel(sla2.etaDisplayLabel());
            o2.setCreatedAt(created2);
            o2.setUpdatedAt(nowVn.minusMinutes(5).format(isoFmt));
            orderRepository.save(o2);

            ShipmentLegEntity l2 = new ShipmentLegEntity();
            l2.setId("leg-90124-2");
            l2.setOrderId("ord-2");
            l2.setWaybillCode("SFD-2612-90124");
            l2.setLegSequence(1);
            l2.setLegType("LAST_MILE");
            l2.setFromProvinceId("prov-hn");
            l2.setToProvinceId("prov-hn");
            l2.setFromLabel("Kho tổng Long Biên — Hà Nội");
            l2.setToLabel("144 Xuân Thủy, Dịch Vọng Hậu, Cầu Giấy, Hà Nội");
            l2.setDistrict("Quận Cầu Giấy");
            l2.setHubId("hub-hn-01");
            l2.setStatus("IN_PROGRESS");
            l2.setSelectedRouteName("Đường Cầu Giấy – Xuân Thủy");
            l2.setSelectedDistanceKm(11.0);
            l2.setSelectedEtaMinutes(28);
            legRepository.save(l2);

            Object[][] histRows = {
                    {"hist-90124-1", "CREATED", "Đơn hàng được khởi tạo (CREATED)", "Khách hàng tạo vận đơn nội thành Hà Nội gói Nhanh (Fast).", "Shop Thời Trang Minh Anh", "Hoàn Kiếm, Hà Nội", 130L},
                    {"hist-90124-2", "PICKED_UP", "Đã lấy hàng tại Hoàn Kiếm (PICKED_UP)", "Nhân viên lấy hàng đã nhận kiện hàng dễ vỡ từ Shop Thời Trang Minh Anh.", "Trần Đức Thắng", "45 Hàng Bông, Hoàn Kiếm, Hà Nội", 95L},
                    {"hist-90124-3", "IN_ORIGIN_HUB", "Đã phân loại tại Kho tổng Long Biên (IN_ORIGIN_HUB)", "Quét mã vạch nhập kho nội thành Hà Nội & gán xe van giao nhanh.", "Phạm Minh Tuấn", "Kho tổng Long Biên — Hà Nội", 50L},
                    {"hist-90124-4", "OUT_FOR_DELIVERY", "Đang giao hàng chặng cuối (OUT_FOR_DELIVERY)", "Tài xế Trần Đức Thắng (Xe van 29D-412.09) đang đi theo tuyến Đường Cầu Giấy – Xuân Thủy.", "Trần Đức Thắng", "Quận Cầu Giấy, Hà Nội", 5L}
            };
            for (Object[] hr : histRows) {
                OrderStatusHistoryEntity h = new OrderStatusHistoryEntity();
                h.setId((String) hr[0]);
                h.setOrderId("ord-2");
                h.setStatus((String) hr[1]);
                h.setTitle((String) hr[2]);
                h.setDescription((String) hr[3]);
                h.setActorName((String) hr[4]);
                h.setLocation((String) hr[5]);
                h.setCreatedAt(nowVn.minusMinutes((Long) hr[6]).format(isoFmt));
                historyRepository.save(h);
            }
        }

        // 2. SFD-2612-88412 (Hà Nội -> Đà Nẵng LINEHAUL_IN_TRANSIT)
        if (!orderRepository.existsByWaybillCodeIgnoreCase("SFD-2612-88412")) {
            OrderEntity o1 = new OrderEntity();
            o1.setId("ord-1");
            o1.setWaybillCode("SFD-2612-88412");
            o1.setCustomerId(customerId);
            o1.setOriginProvinceId("prov-hn");
            o1.setDestProvinceId("prov-dn");
            o1.setSenderName("Shop Thời Trang Minh Anh");
            o1.setSenderPhone("0912345678");
            o1.setSenderAddress("144 Xuân Thủy, Dịch Vọng Hậu, Cầu Giấy, Hà Nội");
            o1.setReceiverName("Nguyễn Văn An");
            o1.setReceiverPhone("0987654321");
            o1.setReceiverAddress("123 Lê Duẩn, Hải Châu, Đà Nẵng");
            o1.setReceiverLat(16.0714);
            o1.setReceiverLng(108.2194);
            o1.setLengthCm(40);
            o1.setWidthCm(30);
            o1.setHeightCm(20);
            o1.setActualWeightKg(5.5);
            o1.setChargeableWeightKg(6.0);
            o1.setCargoType("FRAGILE");
            o1.setServiceSpeed("FAST");
            o1.setDeliveryModel("DOOR_TO_DOOR");
            o1.setFeePayer("SENDER");
            o1.setVehicleType("TRUCK_5T");
            o1.setPricingModel("ZONE_WEIGHT");
            o1.setZoneType("INTER_REGION");
            o1.setStandardDistanceKm(768);
            o1.setDeclaredValue(BigDecimal.valueOf(5_000_000));
            o1.setCodAmount(BigDecimal.valueOf(1_250_000));
            o1.setTotalShippingFee(BigDecimal.valueOf(235_990));
            o1.setStatus("LINEHAUL_IN_TRANSIT");
            o1.setFailedAttempts(0);
            String created1 = nowVn.minusHours(14).format(isoFmt);
            OrderLifecycleService.SlaSpec sla1 = orderLifecycleService.computeSlaSpec("INTER_REGION", "FAST", 768, created1);
            o1.setEstimatedDeliveryAt(sla1.estimatedDeliveryAt().format(isoFmt));
            o1.setEtaLabel(sla1.etaDisplayLabel());
            o1.setCreatedAt(created1);
            o1.setUpdatedAt(nowVn.minusMinutes(12).format(isoFmt));
            orderRepository.save(o1);

            ShipmentLegEntity l1 = new ShipmentLegEntity();
            l1.setId("leg-88412-2");
            l1.setOrderId("ord-1");
            l1.setWaybillCode("SFD-2612-88412");
            l1.setLegSequence(1);
            l1.setLegType("INTER_PROVINCE");
            l1.setFromProvinceId("prov-hn");
            l1.setToProvinceId("prov-dn");
            l1.setFromLabel("Kho tổng Long Biên — Hà Nội");
            l1.setToLabel("Kho tổng Đà Nẵng — Hải Châu");
            l1.setHubId("hub-hn-01");
            l1.setStatus("IN_PROGRESS");
            l1.setSelectedRouteName("Tuyến 1: Cao tốc Bắc – Nam (CT01)");
            l1.setSelectedDistanceKm(768.0);
            l1.setSelectedEtaMinutes(800);
            legRepository.save(l1);

            OrderStatusHistoryEntity h1 = new OrderStatusHistoryEntity();
            h1.setId("hist-88412-1");
            h1.setOrderId("ord-1");
            h1.setStatus("LINEHAUL_IN_TRANSIT");
            h1.setTitle("Đang di chuyển qua trạm Diễn Châu, Nghệ An");
            h1.setDescription("Tài xế Nguyễn Văn Hùng đang chạy theo tuyến tự chọn: Cao tốc Bắc – Nam (CT01).");
            h1.setActorName("Nguyễn Văn Hùng");
            h1.setLocation("Diễn Châu, Nghệ An (Cao tốc Bắc – Nam)");
            h1.setCreatedAt(nowVn.minusMinutes(12).format(isoFmt));
            historyRepository.save(h1);
        }

        // 3. SFD-2612-88390 (Long order created 4 days ago -> auto promotes to DELIVERED at ETA)
        if (!orderRepository.existsByWaybillCodeIgnoreCase("SFD-2612-88390")) {
            OrderEntity o3 = new OrderEntity();
            o3.setId("ord-3");
            o3.setWaybillCode("SFD-2612-88390");
            o3.setCustomerId(customerId);
            o3.setOriginProvinceId("prov-hn");
            o3.setDestProvinceId("prov-hcm");
            o3.setSenderName("Shop Thời Trang Minh Anh");
            o3.setSenderPhone("0912345678");
            o3.setSenderAddress("144 Xuân Thủy, Cầu Giấy, Hà Nội");
            o3.setReceiverName("Trần Thị Mai");
            o3.setReceiverPhone("0938112233");
            o3.setReceiverAddress("120 Lê Lợi, Bến Thành, Quận 1, TP. Hồ Chí Minh");
            o3.setReceiverLat(10.7729);
            o3.setReceiverLng(106.6989);
            o3.setLengthCm(50);
            o3.setWidthCm(40);
            o3.setHeightCm(30);
            o3.setActualWeightKg(12);
            o3.setChargeableWeightKg(15);
            o3.setCargoType("NORMAL");
            o3.setServiceSpeed("FAST");
            o3.setDeliveryModel("DOOR_TO_DOOR");
            o3.setFeePayer("SENDER");
            o3.setVehicleType("TRUCK_5T");
            o3.setPricingModel("ZONE_WEIGHT");
            o3.setZoneType("INTER_REGION");
            o3.setStandardDistanceKm(1652);
            o3.setDeclaredValue(BigDecimal.valueOf(4_000_000));
            o3.setCodAmount(BigDecimal.valueOf(3_400_000));
            o3.setTotalShippingFee(BigDecimal.valueOf(265_140));
            // Seeded at LINEHAUL_IN_TRANSIT 4 days ago -> OrderLifecycleService promotes automatically to DELIVERED!
            o3.setStatus("LINEHAUL_IN_TRANSIT");
            o3.setFailedAttempts(0);
            String created3 = nowVn.minusHours(96).format(isoFmt);
            OrderLifecycleService.SlaSpec sla3 = orderLifecycleService.computeSlaSpec("INTER_REGION", "FAST", 1652, created3);
            o3.setEstimatedDeliveryAt(sla3.estimatedDeliveryAt().format(isoFmt));
            o3.setEtaLabel(sla3.etaDisplayLabel());
            o3.setCreatedAt(created3);
            o3.setUpdatedAt(nowVn.minusHours(72).format(isoFmt));
            orderRepository.save(o3);

            ShipmentLegEntity l3 = new ShipmentLegEntity();
            l3.setId("leg-88390-3");
            l3.setOrderId("ord-3");
            l3.setWaybillCode("SFD-2612-88390");
            l3.setLegSequence(1);
            l3.setLegType("INTER_PROVINCE");
            l3.setFromProvinceId("prov-hn");
            l3.setToProvinceId("prov-hcm");
            l3.setFromLabel("Kho tổng Long Biên — Hà Nội");
            l3.setToLabel("Kho tổng Tân Bình — TP. Hồ Chí Minh");
            l3.setDistrict("Hà Nội → TP. Hồ Chí Minh");
            l3.setStatus("COMPLETED");
            l3.setSelectedRouteName("Cao tốc Bắc – Nam (CT01)");
            l3.setSelectedDistanceKm(1652.0);
            legRepository.save(l3);
        }

        // 4. SFD-2612-89001 (Short intra-region order created 3 days ago -> auto promotes to DELIVERED)
        if (!orderRepository.existsByWaybillCodeIgnoreCase("SFD-2612-89001")) {
            OrderEntity o11 = new OrderEntity();
            o11.setId("ord-11");
            o11.setWaybillCode("SFD-2612-89001");
            o11.setCustomerId(customerId);
            o11.setOriginProvinceId("prov-hn");
            o11.setDestProvinceId("prov-hp");
            o11.setSenderName("Shop Thời Trang Minh Anh");
            o11.setSenderPhone("0912345678");
            o11.setSenderAddress("144 Xuân Thủy, Cầu Giấy, Hà Nội");
            o11.setReceiverName("Hoàng Minh Trí");
            o11.setReceiverPhone("0983556677");
            o11.setReceiverAddress("88 Lạch Tray, Ngô Quyền, Hải Phòng");
            o11.setReceiverLat(20.8484);
            o11.setReceiverLng(106.6929);
            o11.setLengthCm(35);
            o11.setWidthCm(25);
            o11.setHeightCm(20);
            o11.setActualWeightKg(3.2);
            o11.setChargeableWeightKg(4.4);
            o11.setCargoType("NORMAL");
            o11.setServiceSpeed("FAST");
            o11.setDeliveryModel("DOOR_TO_DOOR");
            o11.setFeePayer("SENDER");
            o11.setVehicleType("VAN");
            o11.setPricingModel("ZONE_WEIGHT");
            o11.setZoneType("INTRA_REGION");
            o11.setStandardDistanceKm(112);
            o11.setDeclaredValue(BigDecimal.valueOf(1_200_000));
            o11.setCodAmount(BigDecimal.valueOf(780_000));
            o11.setTotalShippingFee(BigDecimal.valueOf(64_000));
            o11.setStatus("IN_ORIGIN_HUB");
            o11.setFailedAttempts(0);
            String created11 = nowVn.minusHours(72).format(isoFmt);
            OrderLifecycleService.SlaSpec sla11 = orderLifecycleService.computeSlaSpec("INTRA_REGION", "FAST", 112, created11);
            o11.setEstimatedDeliveryAt(sla11.estimatedDeliveryAt().format(isoFmt));
            o11.setEtaLabel(sla11.etaDisplayLabel());
            o11.setCreatedAt(created11);
            o11.setUpdatedAt(nowVn.minusHours(68).format(isoFmt));
            orderRepository.save(o11);

            ShipmentLegEntity l11 = new ShipmentLegEntity();
            l11.setId("leg-89001-2");
            l11.setOrderId("ord-11");
            l11.setWaybillCode("SFD-2612-89001");
            l11.setLegSequence(1);
            l11.setLegType("INTER_PROVINCE");
            l11.setFromProvinceId("prov-hn");
            l11.setToProvinceId("prov-hp");
            l11.setFromLabel("Kho tổng Long Biên — Hà Nội");
            l11.setToLabel("88 Lạch Tray, Ngô Quyền, Hải Phòng");
            l11.setDistrict("Hà Nội → Hải Phòng");
            l11.setStatus("IN_PROGRESS");
            l11.setSelectedRouteName("Cao tốc Hà Nội – Hải Phòng (QL5B)");
            l11.setSelectedDistanceKm(112.0);
            legRepository.save(l11);
        }

        if (!orderRepository.existsByWaybillCodeIgnoreCase("SFD-2612-85210")) {
            OrderEntity o6 = new OrderEntity();
            o6.setId("ord-6");
            o6.setWaybillCode("SFD-2612-85210");
            o6.setCustomerId(customerId);
            o6.setOriginProvinceId("prov-hn");
            o6.setDestProvinceId("prov-dn");
            o6.setSenderName("Shop Thời Trang Minh Anh");
            o6.setSenderPhone("0912345678");
            o6.setSenderAddress("144 Xuân Thủy, Cầu Giấy, Hà Nội");
            o6.setReceiverName("Lê Quang Vinh");
            o6.setReceiverPhone("0905123456");
            o6.setReceiverAddress("48 Bạch Đằng, Hải Châu, Đà Nẵng");
            o6.setReceiverLat(16.0678);
            o6.setReceiverLng(108.2208);
            o6.setLengthCm(35);
            o6.setWidthCm(25);
            o6.setHeightCm(20);
            o6.setActualWeightKg(4.0);
            o6.setChargeableWeightKg(4.4);
            o6.setCargoType("NORMAL");
            o6.setServiceSpeed("FAST");
            o6.setDeliveryModel("DOOR_TO_DOOR");
            o6.setFeePayer("SENDER");
            o6.setVehicleType("VAN");
            o6.setPricingModel("ZONE_WEIGHT");
            o6.setZoneType("INTER_REGION");
            o6.setStandardDistanceKm(768);
            o6.setDeclaredValue(BigDecimal.valueOf(2_500_000));
            o6.setCodAmount(BigDecimal.valueOf(1_850_000));
            o6.setTotalShippingFee(BigDecimal.valueOf(86_810));
            o6.setStatus("DELIVERY_FAILED");
            o6.setFailedAttempts(2);
            o6.setEtaLabel("Chờ hẹn giao lại");
            o6.setCreatedAt(nowVn.minusMinutes(2160).format(isoFmt));
            o6.setUpdatedAt(nowVn.minusMinutes(30).format(isoFmt));
            orderRepository.save(o6);

            ShipmentLegEntity l6 = new ShipmentLegEntity();
            l6.setId("leg-85210-3");
            l6.setOrderId("ord-6");
            l6.setWaybillCode("SFD-2612-85210");
            l6.setLegSequence(1);
            l6.setLegType("LAST_MILE");
            l6.setFromProvinceId("prov-dn");
            l6.setToProvinceId("prov-dn");
            l6.setFromLabel("Kho tổng Đà Nẵng — Hải Châu");
            l6.setToLabel("48 Bạch Đằng, Hải Châu, Đà Nẵng");
            l6.setDistrict("Quận Hải Châu");
            l6.setStatus("IN_PROGRESS");
            l6.setSelectedRouteName("Trục Nguyễn Văn Linh – Bạch Đằng");
            l6.setSelectedDistanceKm(9.0);
            legRepository.save(l6);

            Object[][] histRows6 = {
                    {"hist-ord6-1", "CREATED", "Đơn hàng được khởi tạo (CREATED)", "Tạo vận đơn Hà Nội → Đà Nẵng gói Nhanh (Fast).", "Shop Thời Trang Minh Anh", "Cầu Giấy, Hà Nội", 2160L},
                    {"hist-ord6-2", "IN_DEST_HUB", "Đến Kho tổng Đà Nẵng — Hải Châu", "Phân loại vào rổ giao chặng cuối Quận Hải Châu.", "NV Kho Đà Nẵng", "Kho tổng Đà Nẵng — Hải Châu", 900L},
                    {"hist-ord6-3", "DELIVERY_FAILED", "Giao thất bại lần 2/3 — Khách không nghe máy", "Tài xế đã chụp ảnh hiện trường cửa hàng đóng và chuyển về Điều phối hẹn giao lại.", "Phạm Văn Nam", "48 Bạch Đằng, Hải Châu, Đà Nẵng", 30L}
            };
            for (Object[] hr : histRows6) {
                OrderStatusHistoryEntity h = new OrderStatusHistoryEntity();
                h.setId((String) hr[0]);
                h.setOrderId("ord-6");
                h.setStatus((String) hr[1]);
                h.setTitle((String) hr[2]);
                h.setDescription((String) hr[3]);
                h.setActorName((String) hr[4]);
                h.setLocation((String) hr[5]);
                h.setCreatedAt(nowVn.minusMinutes((Long) hr[6]).format(isoFmt));
                historyRepository.save(h);
            }
        }
    }

    private void seedSampleCodAndAudit(List<UserEntity> customers) {
        if (codSettlementRepository.count() == 0 && !customers.isEmpty()) {
            UserEntity c0 = customers.get(0);
            CodSettlementEntity s = new CodSettlementEntity();
            s.setId("set-seed-01");
            s.setSettlementCode("COD-202612-01");
            s.setCustomerId(c0.getId());
            s.setCustomerName(c0.getFullName());
            s.setCutoffDate("18/12/2026");
            s.setGrossCodAmount(BigDecimal.valueOf(1_850_000));
            s.setTotalFeeDeducted(BigDecimal.valueOf(85_000));
            s.setNetPayoutAmount(BigDecimal.valueOf(1_765_000));
            s.setBankAccount("Vietcombank • 0011004567890");
            s.setBankRef("FT26352910001");
            s.setStatus("PAID");
            s.setSettledBy("Admin Tổng Super Fast Delivery");
            s.setSettledAt("18/12/2026 16:40");
            codSettlementRepository.save(s);

            InvoiceEntity inv = new InvoiceEntity();
            inv.setId("inv-seed-01");
            inv.setInvoiceCode("INV-202612-0001");
            inv.setCustomerId(c0.getId());
            inv.setPeriodLabel("Kỳ công nợ tháng 12/2026");
            inv.setAmount(BigDecimal.valueOf(12_500_000));
            inv.setStatus("UNPAID");
            inv.setHmacVerified(false);
            invoiceRepository.save(inv);
        }

        if (auditLogRepository.count() == 0) {
            AuditLogEntity logEntry = new AuditLogEntity();
            logEntry.setId("aud-seed-01");
            logEntry.setActorName("Hệ thống DataSeeder");
            logEntry.setActorRole("SUPER_ADMIN");
            logEntry.setAction("INIT_SEED_DATA");
            logEntry.setEntity("system #super-fast-delivery");
            logEntry.setDetail("Khởi tạo idempotent 1 Admin tổng, 3 Admin phụ, 18 Customer (90 đơn), 18 Staff, 18 Driver");
            logEntry.setCategory("STAFF");
            logEntry.setCreatedAt("22/12/2026 09:00");
            auditLogRepository.save(logEntry);
        }
    }

    private void seedHeroBannersAndNews() {
        if (heroBannerRepository.count() == 0) {
            HeroBannerEntity b1 = new HeroBannerEntity();
            b1.setId("bnr-seed-01");
            b1.setTitle("Vận tải Đường bộ Toàn quốc — Siêu Tốc & Minh Bạch");
            b1.setSubtitle("Kết nối 63 Tỉnh/Thành phố bằng mạng lưới cao tốc Bắc – Nam, cước phí tự động theo mốc Tỉnh và theo dõi thời gian thực từng chặng.");
            b1.setImageUrl("/banners/banner-highway-express.jpg");
            b1.setOccasionTag("Mặc định");
            b1.setCtaLabel("Tạo đơn ngay");
            b1.setCtaLink("/portal/orders/create");
            b1.setSecondaryCtaLabel("Ước tính cước");
            b1.setSecondaryCtaLink("/uoc-tinh-cuoc");
            b1.setDisplayOrder(1);
            b1.setActive(true);
            b1.setUpdatedBy("Hệ thống Super Fast Delivery");
            heroBannerRepository.save(b1);

            HeroBannerEntity b2 = new HeroBannerEntity();
            b2.setId("bnr-seed-02");
            b2.setTitle("Hệ Thống Trung Chuyển & Hơn 1.000 Bưu Cục Phủ Sóng Toàn Quốc");
            b2.setSubtitle("Quét mã phân luồng tự động trong vài giây, tối ưu tải trọng 5 dòng xe đường bộ từ Xe máy đến Container FTL.");
            b2.setImageUrl("/banners/banner-smart-warehouse.jpg");
            b2.setOccasionTag("Vận hành 24/7");
            b2.setCtaLabel("Tìm bưu cục gần bạn");
            b2.setCtaLink("/mang-luoi-buu-cuc");
            b2.setSecondaryCtaLabel("Tra cứu vận đơn");
            b2.setSecondaryCtaLink("/tra-cuu");
            b2.setDisplayOrder(2);
            b2.setActive(true);
            b2.setUpdatedBy("Hệ thống Super Fast Delivery");
            heroBannerRepository.save(b2);

            HeroBannerEntity b3 = new HeroBannerEntity();
            b3.setId("bnr-seed-03");
            b3.setTitle("Đối Soát COD Minh Bạch — Chiết Khấu Tới 15% Cho Shop & B2B");
            b3.setSubtitle("Chốt phiên chuyển khoản nhanh hàng ngày, hỗ trợ nhập file Excel 500 đơn chỉ 1 chạm và AI bóc tách tin nhắn khách.");
            b3.setImageUrl("/banners/banner-cod-network.jpg");
            b3.setOccasionTag("Ưu đãi Shop TMĐT");
            b3.setCtaLabel("Đăng ký Shop ngay");
            b3.setCtaLink("/register");
            b3.setSecondaryCtaLabel("Xem tin ưu đãi");
            b3.setSecondaryCtaLink("/tin-tuc");
            b3.setDisplayOrder(3);
            b3.setActive(true);
            b3.setUpdatedBy("Hệ thống Super Fast Delivery");
            heroBannerRepository.save(b3);

            HeroBannerEntity b4 = new HeroBannerEntity();
            b4.setId("bnr-seed-tet-01");
            b4.setTitle("Chiến Dịch Giao Hàng Xuyên Tết 2027 — Không Nghỉ Lễ");
            b4.setSubtitle("Banner mẫu lưu kho theo dịp Lễ/Tết để Admin kích hoạt lại chỉ với 1 bấm khi vào mùa cao điểm cuối năm.");
            b4.setImageUrl("/banners/banner-tet-campaign.jpg");
            b4.setOccasionTag("Tết Nguyên Đán");
            b4.setCtaLabel("Xem lịch vận hành Tết");
            b4.setCtaLink("/tin-tuc/super-fast-delivery-thong-bao-lich-van-hanh-tet-duong-lich-2027");
            b4.setSecondaryCtaLabel("Tạo đơn ngay");
            b4.setSecondaryCtaLink("/portal/orders/create");
            b4.setDisplayOrder(4);
            b4.setActive(false);
            b4.setUpdatedBy("Hệ thống Super Fast Delivery");
            heroBannerRepository.save(b4);
        }

        Instant baseCreatedAt = Instant.parse("2026-12-22T09:00:00Z");

        saveNewsIfAbsent(
                "news-seed-01",
                "super-fast-delivery-thong-bao-lich-van-hanh-tet-duong-lich-2027",
                "SUPER FAST DELIVERY THÔNG BÁO LỊCH HOẠT ĐỘNG TẾT DƯƠNG LỊCH 2027",
                "Nhằm giúp Quý Khách an tâm gửi hàng, duy trì hoạt động kinh doanh thuận lợi dịp Tết Dương lịch 2027, Super Fast Delivery duy trì tiếp nhận & luân chuyển xuyên lễ.",
                """
                        Kính gửi Quý Khách hàng, Chủ Shop TMĐT và Đối tác B2B,

                        Nhằm bảo đảm chuỗi cung ứng và lưu thông hàng hóa xuyên suốt dịp Tết Dương lịch 2027, Super Fast Delivery trân trọng thông báo kế hoạch vận hành đường bộ toàn quốc 63 Tỉnh/Thành phố:

                        1. Thời gian lấy hàng và nhận gửi tại Bưu cục:
                        Các bưu cục trung tâm tại Hà Nội, Đà Nẵng, TP. Hồ Chí Minh và Cần Thơ vẫn mở cửa tiếp nhận đơn hàng từ 08:00 đến 18:00 hằng ngày trong kỳ nghỉ lễ.

                        2. Tuyến trung chuyển cao tốc Bắc – Nam (CT01):
                        Các chuyến xe tải 2T, 5T và Container liên miền chạy tăng cường 2 ca/ngày để hạn chế tồn kho đầu năm mới.

                        3. Lịch đối soát & chuyển khoản COD:
                        Các phiên COD phát thành công ngày 31/12/2026 và 01/01/2027 sẽ được tự động tổng hợp và giải ngân ngay trong ngày làm việc kế tiếp qua chuyển khoản ngân hàng.

                        Mọi yêu cầu hỗ trợ khẩn cấp vui lòng liên hệ Hotline 0368318206 hoặc Email cskhsfdk6@gmail.com.
                        """,
                "/banners/banner-tet-campaign.jpg",
                "Lịch vận hành",
                "18/12/2026",
                true,
                baseCreatedAt
        );

        saveNewsIfAbsent(
                "news-seed-02",
                "uu-dai-cuoc-den-15-phan-tram-cho-shop-tmdt-va-doanh-nghiep",
                "Ưu đãi chiết khấu đến 15% & đối soát COD hằng ngày cho Shop TMĐT",
                "Đăng ký tài khoản Hạng SHOP hoặc ENTERPRISE ngay hôm nay để nhận chiết khấu cước đường bộ tự động và công cụ AI điền đơn nhanh từ tin nhắn.",
                """
                        Super Fast Delivery triển khai gói ưu đãi đồng hành cùng Shop online và Doanh nghiệp phân phối:

                        - Hạng Shop TMĐT: Chiết khấu trực tiếp 8% trên bảng giá chuẩn, hỗ trợ import file Excel tới 500 đơn/lượt.
                        - Hạng Doanh nghiệp B2B: Chiết khấu 15%, cấp hạn mức công nợ cuối tháng minh bạch và ưu tiên điều xe tải 5T–Container.
                        - Tích hợp Trợ lý AI điền đơn nhanh từ đoạn chat Zalo/Facebook chỉ trong 1 giây.
                        """,
                "/banners/banner-cod-network.jpg",
                "Ưu đãi",
                "12/12/2026",
                false,
                baseCreatedAt.minusSeconds(180)
        );

        seedCuratedExternalNews(baseCreatedAt);

        saveNewsIfAbsent(
                "news-seed-03",
                "rut-ngan-thoi-gian-tuyen-duong-bo-bac-nam-xuong-24h",
                "SUPER FAST DELIVERY MỞ RỘNG TUYẾN CAO TỐC BẮC – NAM RÚT NGẮN CÒN 24–36H",
                "Kết nối trục Diễn Châu – Bãi Vọt – Cam Lộ – Quy Nhơn cùng luồng điều phối 3 chặng minh bạch giúp đơn liên miền giao nhanh vượt trội.",
                """
                        Đội xe đường dài Super Fast Delivery chính thức đưa vào vận hành luồng chạy thẳng trên tuyến Cao tốc Bắc – Nam (CT01), tối ưu điểm trung chuyển Nghệ An và Đà Nẵng.

                        Khách hàng theo dõi trực tiếp vị trí xe tải, lộ trình tài xế chọn và chứng từ e-POD ngay trên trang Tra cứu vận đơn toàn quốc.
                        """,
                "/banners/banner-highway-express.jpg",
                "Vận tải đường bộ",
                "05/12/2026",
                false,
                baseCreatedAt.minusSeconds(3000)
        );

        saveNewsIfAbsent(
                "news-seed-04",
                "kinh-nghiem-dong-goi-hang-de-vo-an-toan-khi-van-chuyen",
                "QUY CHUẨN ĐÓNG GÓI HÀNG DỄ VỠ & HÀNG CỒNG KỀNH ĐƯỜNG BỘ 2026",
                "Hướng dẫn chèn xốp nổ 3 lớp, dán tem cảnh báo và chọn đúng xe Van/Tải 2T giúp giảm tối đa tỷ lệ hư hại khi vận chuyển liên tỉnh.",
                """
                        Với các mặt hàng thủy tinh, gốm sứ, thiết bị điện tử (FRAGILE) hoặc hàng cồng kềnh (BULKY), Super Fast Delivery khuyến nghị:

                        1. Bọc chống sốc ít nhất 2 lớp quanh sản phẩm và chèn kín khoảng trống thùng carton 5 lớp.
                        2. Khai báo đúng phân loại FRAGILE / BULKY để hệ thống tự động chặn ghép xe máy nhỏ không phù hợp, đảm bảo phân bổ cho xe Van hoặc Xe tải 2T–5T an toàn.
                        3. Với kiện hàng có giá trị khai báo trên 3 triệu đồng, hệ thống kích hoạt bảo hiểm vận tải đường bộ tự động.
                        """,
                "/banners/banner-smart-warehouse.jpg",
                "Kiến thức logistics",
                "28/11/2026",
                false,
                baseCreatedAt.minusSeconds(3060)
        );
    }

    private void seedCuratedExternalNews(Instant baseCreatedAt) {
        ClassPathResource resource = new ClassPathResource("seed/curated-news.json");
        if (!resource.exists()) {
            log.warn("Không tìm thấy seed/curated-news.json — bỏ qua seed tin tức đối tác.");
            return;
        }
        try (InputStream in = resource.getInputStream()) {
            ObjectMapper mapper = new ObjectMapper();
            List<Map<String, Object>> items = mapper.readValue(in, new TypeReference<>() {});
            for (int i = 0; i < items.size(); i++) {
                Map<String, Object> item = items.get(i);
                long offsetSeconds = (i < 2) ? (i + 1) * 60L : 240L + (i - 2) * 60L;
                saveNewsIfAbsent(
                        String.valueOf(item.get("id")),
                        String.valueOf(item.get("slug")),
                        String.valueOf(item.get("title")),
                        String.valueOf(item.get("summary")),
                        String.valueOf(item.get("content")),
                        String.valueOf(item.get("thumbnailUrl")),
                        String.valueOf(item.get("category")),
                        String.valueOf(item.get("publishedDate")),
                        Boolean.TRUE.equals(item.get("featured")),
                        baseCreatedAt.minusSeconds(offsetSeconds)
                );
            }
        } catch (Exception ex) {
            log.error("Không thể đọc seed/curated-news.json: {}", ex.getMessage());
        }
    }

    private void saveNewsIfAbsent(
            String id,
            String slug,
            String title,
            String summary,
            String content,
            String thumbnailUrl,
            String category,
            String publishedDate,
            boolean featured,
            Instant timestamp) {
        if (newsArticleRepository.existsById(id) || newsArticleRepository.existsBySlugIgnoreCase(slug)) {
            return;
        }
        NewsArticleEntity entity = new NewsArticleEntity();
        entity.setId(id);
        entity.setSlug(slug);
        entity.setTitle(title);
        entity.setSummary(summary);
        entity.setContent(content);
        entity.setThumbnailUrl(thumbnailUrl);
        entity.setCategory(category);
        entity.setPublishedDate(publishedDate);
        entity.setFeatured(featured);
        entity.setActive(true);
        entity.setCreatedAt(timestamp);
        entity.setUpdatedAt(timestamp);
        newsArticleRepository.save(entity);
    }
}
