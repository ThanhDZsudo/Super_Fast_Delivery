package com.superfast.delivery.config;

import com.superfast.delivery.entity.AuditLogEntity;
import com.superfast.delivery.entity.CodSettlementEntity;
import com.superfast.delivery.entity.CustomerProfileEntity;
import com.superfast.delivery.entity.DriverProfileEntity;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.InvoiceEntity;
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
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.InvoiceRepository;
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
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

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
    private final PasswordEncoder passwordEncoder;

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
            PasswordEncoder passwordEncoder,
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
        this.passwordEncoder = passwordEncoder;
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
        seedSampleCodAndAudit(customers);
        log.info("Super Fast Delivery DataSeeder ready: {} provinces, {} hubs, {} users, {} orders",
                provinceRepository.count(), hubRepository.count(), userRepository.count(), orderRepository.count());
    }

    private List<ProvinceEntity> seedProvinces() {
        Object[][] raw = {
                {"prov-hn", "HN", "Hà Nội", "NORTH", 21.0285, 105.8542, false},
                {"prov-hp", "HP", "Hải Phòng", "NORTH", 20.8449, 106.6881, false},
                {"prov-qn", "QN", "Quảng Ninh", "NORTH", 21.0064, 107.2925, false},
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
                {"prov-py", "PY", "Phú Yên", "CENTRAL", 13.0882, 109.2929, false},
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
                {"prov-brvt", "BRVT", "Bà Rịa – Vũng Tàu", "SOUTH", 10.4114, 107.1362, false},
                {"prov-bp", "BP", "Bình Phước", "SOUTH", 11.535, 106.8832, false},
                {"prov-tni", "TNI", "Tây Ninh", "SOUTH", 11.3105, 106.0983, false},
                {"prov-la", "LA", "Long An", "SOUTH", 10.5333, 106.4167, false},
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
                hubRepository.save(h);
            }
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
                ProvinceEntity origin = provinces.get((cIdx * 2) % provinces.size());
                ProvinceEntity dest = provinces.get((cIdx * 2 + j + 5) % provinces.size());
                // Ensure multiple DELIVERED orders with COD > 0 for COD settlement testing
                String status = (j == 5)
                        ? "DELIVERED"
                        : ORDER_STATUSES_13[(globalSeq - 1) % ORDER_STATUSES_13.length];
                String vt = VEHICLE_TYPES[(globalSeq - 1) % VEHICLE_TYPES.length];
                long cod = ("DELIVERED".equals(status) || globalSeq % 2 == 0)
                        ? 500_000L + (globalSeq * 150_000L)
                        : 0L;
                long fee = 65_000L + (globalSeq * 4_500L);
                String ordId = String.format("ord-seed-%03d", globalSeq);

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
                ord.setServiceSpeed(j % 2 == 0 ? "FAST" : "STANDARD");
                ord.setDeliveryModel("DOOR_TO_DOOR");
                ord.setFeePayer("SENDER");
                ord.setVehicleType(vt);
                ord.setPricingModel("ZONE_WEIGHT");
                ord.setZoneType(origin.getId().equals(dest.getId()) ? "INTRA_PROVINCE" : "INTER_REGION");
                ord.setStandardDistanceKm(760);
                ord.setDeclaredValue(BigDecimal.valueOf(2_000_000));
                ord.setCodAmount(BigDecimal.valueOf(cod));
                ord.setTotalShippingFee(BigDecimal.valueOf(fee));
                ord.setStatus(status);
                ord.setFailedAttempts("DELIVERY_FAILED".equals(status) ? 2 : 0);
                ord.setCodSettlementId(null);
                ord.setEtaLabel("DELIVERED".equals(status) ? "Đã giao" : "22/12/2026");
                ord.setCreatedAt("2026-12-20T09:00:00+07:00");
                ord.setUpdatedAt("2026-12-21T10:00:00+07:00");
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
                hist.setCreatedAt("2026-12-21T10:00:00+07:00");
                historyRepository.save(hist);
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
}
