package com.superfast.delivery.service;

import com.superfast.delivery.dto.AuthDtos;
import com.superfast.delivery.entity.CustomerProfileEntity;
import com.superfast.delivery.entity.DriverProfileEntity;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.UserEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.CustomerProfileRepository;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.ProvinceRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.security.JwtService;
import com.superfast.delivery.security.PermissionCodec;
import com.superfast.delivery.security.PermissionConstants;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final ProvinceRepository provinceRepository;
    private final HubRepository hubRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RateLimitService rateLimitService;
    private final AuditService auditService;

    public AuthService(
            UserRepository userRepository,
            CustomerProfileRepository customerProfileRepository,
            DriverProfileRepository driverProfileRepository,
            ProvinceRepository provinceRepository,
            HubRepository hubRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            RateLimitService rateLimitService,
            AuditService auditService) {
        this.userRepository = userRepository;
        this.customerProfileRepository = customerProfileRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.provinceRepository = provinceRepository;
        this.hubRepository = hubRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.rateLimitService = rateLimitService;
        this.auditService = auditService;
    }

    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest req) {
        String ident = req.identifier().trim();
        UserEntity user = userRepository.findByEmailIgnoreCase(ident)
                .or(() -> userRepository.findByPhone(ident))
                .orElseThrow(() -> new ApiExceptions.BadRequestException(
                        "Email / Số điện thoại hoặc mật khẩu không chính xác.",
                        Map.of("identifier", "Thông tin đăng nhập không khớp")
                ));

        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ApiExceptions.BadRequestException(
                    "Email / Số điện thoại hoặc mật khẩu không chính xác.",
                    Map.of("password", "Mật khẩu không đúng")
            );
        }

        if ("PENDING_APPROVAL".equals(user.getAccountStatus())) {
            throw new ApiExceptions.ForbiddenException(
                    "Tài khoản đang chờ Admin thẩm định và kích hoạt."
            );
        }
        if ("LOCKED".equals(user.getAccountStatus())) {
            String reason = user.getRejectionReason() != null && !user.getRejectionReason().isBlank()
                    ? " Lý do: " + user.getRejectionReason()
                    : "";
            throw new ApiExceptions.ForbiddenException(
                    "Tài khoản đã bị khóa hoặc từ chối." + reason
            );
        }

        UserPrincipal principal = new UserPrincipal(user);
        String token = jwtService.generateToken(principal);
        return new AuthDtos.AuthResponse(token, "Đăng nhập thành công", toUserDtoWithProfile(user));
    }

    @Transactional
    public AuthDtos.AuthResponse register(AuthDtos.RegisterRequest req, String clientIp) {
        rateLimitService.checkRegisterIpLimit(clientIp);

        String role = req.role().trim().toUpperCase();
        if ("ADMIN".equals(role)) {
            throw new ApiExceptions.ForbiddenException(
                    "Không được phép tự đăng ký tài khoản Admin qua API công khai."
            );
        }

        String email = req.email().trim().toLowerCase();
        String phone = req.phone().trim();
        String fullName = req.fullName().trim();

        Map<String, String> fieldErrors = new LinkedHashMap<>();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            fieldErrors.put("email", "Email này đã được sử dụng");
        }
        if (userRepository.existsByPhone(phone)) {
            fieldErrors.put("phone", "Số điện thoại này đã được đăng ký");
        }
        if ("DRIVER".equals(role)) {
            if (req.plateNumber() == null || req.plateNumber().isBlank()) {
                fieldErrors.put("plateNumber", "Vui lòng nhập biển số xe");
            } else if (driverProfileRepository.existsByPlateNumberIgnoreCase(req.plateNumber().trim())) {
                fieldErrors.put("plateNumber", "Biển số xe đã tồn tại trong hệ thống");
            }
            if (req.licenseNumber() == null || req.licenseNumber().isBlank()) {
                fieldErrors.put("licenseNumber", "Vui lòng nhập số Giấy phép lái xe");
            }
        }
        if (!fieldErrors.isEmpty()) {
            throw new ApiExceptions.BadRequestException("Dữ liệu đăng ký không hợp lệ", fieldErrors);
        }

        UserEntity user = new UserEntity();
        user.setId("user-" + UUID.randomUUID().toString().substring(0, 8));
        user.setEmail(email);
        user.setPhone(phone);
        user.setFullName(fullName);
        user.setPasswordHash(passwordEncoder.encode(req.password()));
        user.setRole(role);
        user.setSuperAdmin(false);
        user.setPermissions("[]");
        user.setMustChangePassword(false);
        user.setCreatedAt(Instant.now());

        if ("CUSTOMER".equals(role)) {
            user.setAccountStatus("ACTIVE");
            userRepository.save(user);

            String tier = req.tier() != null && Set.of("INDIVIDUAL", "SHOP", "ENTERPRISE").contains(req.tier().trim().toUpperCase())
                    ? req.tier().trim().toUpperCase()
                    : "INDIVIDUAL";
            CustomerProfileEntity cp = new CustomerProfileEntity();
            cp.setId("cp-" + UUID.randomUUID().toString().substring(0, 8));
            cp.setUserId(user.getId());
            cp.setTier(tier);
            cp.setCompanyName(req.companyName() != null && !req.companyName().isBlank() ? req.companyName().trim() : fullName);
            cp.setTaxCode(req.taxCode() != null ? req.taxCode().trim() : null);
            cp.setDiscountRate("ENTERPRISE".equals(tier) ? 15.0 : "SHOP".equals(tier) ? 8.0 : 0.0);
            cp.setCreditLimit("ENTERPRISE".equals(tier) ? BigDecimal.valueOf(50_000_000) : BigDecimal.ZERO);
            cp.setCurrentDebt(BigDecimal.ZERO);
            cp.setBankName("Vietcombank");
            cp.setBankAccountNumber("0011009988776");
            customerProfileRepository.save(cp);

            UserPrincipal principal = new UserPrincipal(user);
            String token = jwtService.generateToken(principal);
            return new AuthDtos.AuthResponse(
                    token,
                    "Đăng ký tài khoản Khách hàng thành công.",
                    toUserDtoWithProfile(user)
            );
        }

        // DRIVER or OPERATIONS_STAFF -> mandatory PENDING_APPROVAL
        user.setAccountStatus("PENDING_APPROVAL");
        if ("OPERATIONS_STAFF".equals(role)) {
            HubEntity hub = resolveHub(req.assignedHubId(), req.homeProvinceId());
            user.setAssignedHubId(hub.getId());
            userRepository.save(user);
            auditService.record(
                    fullName,
                    role,
                    "REGISTER_STAFF_PENDING",
                    "users #" + email,
                    fullName + " đăng ký Nhân viên Kho tại " + hub.getName() + " chờ Admin duyệt",
                    "STAFF"
            );
        } else {
            userRepository.save(user);
            String provId = resolveProvinceId(req.homeProvinceId());
            HubEntity homeHub = resolveHub(req.assignedHubId(), provId);
            String vehicleType = req.vehicleType() != null && !req.vehicleType().isBlank()
                    ? req.vehicleType().trim().toUpperCase()
                    : "TRUCK_2T";

            DriverProfileEntity drv = new DriverProfileEntity();
            drv.setId("drv-" + UUID.randomUUID().toString().substring(0, 8));
            drv.setUserId(user.getId());
            drv.setHomeProvinceId(provId);
            drv.setHomeHubId(homeHub.getId());
            drv.setVehicleType(vehicleType);
            drv.setPlateNumber(req.plateNumber().trim().toUpperCase());
            drv.setLicenseNumber(req.licenseNumber().trim());
            drv.setMaxWeightKg(req.maxWeightKg() != null ? req.maxWeightKg() : defaultWeightForVehicle(vehicleType));
            drv.setMaxVolumeCbm(req.maxVolumeCbm() != null ? req.maxVolumeCbm() : defaultVolumeForVehicle(vehicleType));
            drv.setAvailable(false);
            drv.setGplxDocName("gplx_" + drv.getId() + ".jpg");
            drv.setVehicleDocName("dang_kiem_" + drv.getId() + ".jpg");
            drv.setSubmittedAt(LocalDate.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy")));
            driverProfileRepository.save(drv);

            auditService.record(
                    fullName,
                    role,
                    "REGISTER_DRIVER_PENDING",
                    "driver_profiles #" + drv.getPlateNumber(),
                    fullName + " đăng ký Tài xế (" + vehicleType + ") chờ Admin duyệt",
                    "FLEET"
            );
        }

        return new AuthDtos.AuthResponse(
                null,
                "Đã tiếp nhận hồ sơ ở trạng thái PENDING_APPROVAL. Tài khoản đang chờ Admin thẩm định và kích hoạt.",
                toUserDto(user)
        );
    }

    @Transactional
    public AuthDtos.UserDto changePassword(UserPrincipal principal, AuthDtos.ChangePasswordRequest req) {
        UserEntity user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy tài khoản."));
        if (!passwordEncoder.matches(req.currentPassword(), user.getPasswordHash())) {
            throw new ApiExceptions.BadRequestException(
                    "Mật khẩu hiện tại không chính xác.",
                    Map.of("currentPassword", "Mật khẩu hiện tại không đúng")
            );
        }
        user.setPasswordHash(passwordEncoder.encode(req.newPassword()));
        user.setMustChangePassword(false);
        userRepository.save(user);
        return toUserDtoWithProfile(user);
    }

    public AuthDtos.UserDto getMe(UserPrincipal principal) {
        UserEntity user = userRepository.findById(principal.getId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy người dùng."));
        return toUserDtoWithProfile(user);
    }

    private AuthDtos.UserDto toUserDtoWithProfile(UserEntity u) {
        String tier = "CUSTOMER".equals(u.getRole())
                ? customerProfileRepository.findByUserId(u.getId())
                        .map(CustomerProfileEntity::getTier)
                        .orElse(null)
                : null;
        Set<String> perms = u.isSuperAdmin()
                ? Set.copyOf(PermissionConstants.ALL_PERMISSIONS)
                : PermissionCodec.parse(u.getPermissions());
        return new AuthDtos.UserDto(
                u.getId(),
                u.getEmail(),
                u.getPhone(),
                u.getFullName(),
                u.getRole(),
                u.getAccountStatus(),
                u.isSuperAdmin(),
                perms,
                u.isMustChangePassword(),
                u.getAssignedHubId(),
                u.getManagedRegion(),
                tier
        );
    }

    public static AuthDtos.UserDto toUserDto(UserEntity u) {
        Set<String> perms = u.isSuperAdmin()
                ? Set.copyOf(PermissionConstants.ALL_PERMISSIONS)
                : PermissionCodec.parse(u.getPermissions());
        return new AuthDtos.UserDto(
                u.getId(),
                u.getEmail(),
                u.getPhone(),
                u.getFullName(),
                u.getRole(),
                u.getAccountStatus(),
                u.isSuperAdmin(),
                perms,
                u.isMustChangePassword(),
                u.getAssignedHubId(),
                u.getManagedRegion()
        );
    }

    private String resolveProvinceId(String requested) {
        if (requested != null && provinceRepository.existsById(requested.trim())) {
            return requested.trim();
        }
        return provinceRepository.findAll().stream()
                .findFirst()
                .map(p -> p.getId())
                .orElse("prov-hn");
    }

    private HubEntity resolveHub(String hubId, String provinceId) {
        if (hubId != null && !hubId.isBlank()) {
            var found = hubRepository.findById(hubId.trim());
            if (found.isPresent()) return found.get();
        }
        return hubRepository.findAll().stream()
                .filter(h -> provinceId == null || provinceId.equals(h.getProvinceId()))
                .findFirst()
                .orElseGet(() -> hubRepository.findAll().stream().findFirst()
                        .orElseThrow(() -> new ApiExceptions.BadRequestException("Chưa có dữ liệu Kho/Bưu cục.")));
    }

    private static double defaultWeightForVehicle(String vehicleType) {
        return switch (vehicleType) {
            case "MOTORBIKE" -> 50;
            case "VAN" -> 800;
            case "TRUCK_2T" -> 2000;
            case "TRUCK_5T" -> 5000;
            case "TRUCK_CONTAINER" -> 28000;
            default -> 2000;
        };
    }

    private static double defaultVolumeForVehicle(String vehicleType) {
        return switch (vehicleType) {
            case "MOTORBIKE" -> 0.25;
            case "VAN" -> 5.0;
            case "TRUCK_2T" -> 10.0;
            case "TRUCK_5T" -> 22.0;
            case "TRUCK_CONTAINER" -> 65.0;
            default -> 10.0;
        };
    }
}
