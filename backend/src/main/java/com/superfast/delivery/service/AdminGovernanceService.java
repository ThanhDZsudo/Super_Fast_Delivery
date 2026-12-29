package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.superfast.delivery.dto.AdminDtos;
import com.superfast.delivery.dto.AuthDtos;
import com.superfast.delivery.entity.AuditLogEntity;
import com.superfast.delivery.entity.CustomerProfileEntity;
import com.superfast.delivery.entity.DriverProfileEntity;
import com.superfast.delivery.entity.HubEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.UserEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.AuditLogRepository;
import com.superfast.delivery.repository.CustomerProfileRepository;
import com.superfast.delivery.repository.DriverProfileRepository;
import com.superfast.delivery.repository.HubRepository;
import com.superfast.delivery.repository.OrderRepository;
import com.superfast.delivery.repository.ProvinceRepository;
import com.superfast.delivery.repository.UserRepository;
import com.superfast.delivery.security.PermissionCodec;
import com.superfast.delivery.security.PermissionConstants;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AdminGovernanceService {

    private final UserRepository userRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final DriverProfileRepository driverProfileRepository;
    private final OrderRepository orderRepository;
    private final ProvinceRepository provinceRepository;
    private final HubRepository hubRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuditService auditService;
    private final DynamicRedisCacheService dynamicRedisCacheService;

    public AdminGovernanceService(
            UserRepository userRepository,
            CustomerProfileRepository customerProfileRepository,
            DriverProfileRepository driverProfileRepository,
            OrderRepository orderRepository,
            ProvinceRepository provinceRepository,
            HubRepository hubRepository,
            AuditLogRepository auditLogRepository,
            PasswordEncoder passwordEncoder,
            AuditService auditService,
            DynamicRedisCacheService dynamicRedisCacheService) {
        this.userRepository = userRepository;
        this.customerProfileRepository = customerProfileRepository;
        this.driverProfileRepository = driverProfileRepository;
        this.orderRepository = orderRepository;
        this.provinceRepository = provinceRepository;
        this.hubRepository = hubRepository;
        this.auditLogRepository = auditLogRepository;
        this.passwordEncoder = passwordEncoder;
        this.auditService = auditService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
    }

    public List<AuthDtos.UserDto> listSubAdmins(UserPrincipal actor) {
        requireSuperAdmin(actor);
        return userRepository.findAllByRole("ADMIN").stream()
                .filter(u -> !u.isSuperAdmin())
                .map(AuthService::toUserDto)
                .toList();
    }

    @Transactional
    public AuthDtos.UserDto createSubAdmin(UserPrincipal actor, AdminDtos.CreateSubAdminRequest req) {
        requireSuperAdmin(actor);

        List<String> validPerms = validatePermissions(req.permissions());
        String email = req.email().trim().toLowerCase();
        String phone = req.phone().trim();
        Map<String, String> errs = new LinkedHashMap<>();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            errs.put("email", "Email này đã tồn tại");
        }
        if (userRepository.existsByPhone(phone)) {
            errs.put("phone", "Số điện thoại này đã tồn tại");
        }
        if (!errs.isEmpty()) {
            throw new ApiExceptions.BadRequestException("Dữ liệu tạo Admin phụ không hợp lệ", errs);
        }

        UserEntity sub = new UserEntity();
        sub.setId("user-sub-" + UUID.randomUUID().toString().substring(0, 8));
        sub.setEmail(email);
        sub.setPhone(phone);
        sub.setFullName(req.fullName().trim());
        sub.setPasswordHash(passwordEncoder.encode(req.password()));
        sub.setRole("ADMIN");
        sub.setAccountStatus("ACTIVE");
        sub.setSuperAdmin(false);
        sub.setPermissions(PermissionCodec.encode(validPerms));
        sub.setMustChangePassword(true);
        sub.setManagedRegion(req.managedRegion() != null ? req.managedRegion() : "ALL");
        sub.setAssignedHubId(req.assignedHubId());
        sub.setCreatedAt(Instant.now());
        userRepository.save(sub);

        auditService.record(
                actor.getFullName(),
                "SUPER_ADMIN",
                "CREATE_SUB_ADMIN",
                "users #" + sub.getEmail(),
                "Tạo Admin phụ " + sub.getFullName() + " • Quyền: " + validPerms + " • Miền: " + sub.getManagedRegion(),
                "STAFF"
        );
        return AuthService.toUserDto(sub);
    }

    @Transactional
    public AuthDtos.UserDto updateSubAdmin(
            UserPrincipal actor,
            String subAdminId,
            AdminDtos.UpdateSubAdminRequest req) {
        requireSuperAdmin(actor);
        UserEntity target = userRepository.findById(subAdminId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy Admin phụ."));

        if (target.isSuperAdmin() || target.getId().equals(actor.getId())) {
            throw new ApiExceptions.ForbiddenException(
                    "Không được phép chỉnh sửa hoặc khóa tài khoản Admin tổng."
            );
        }
        if (!"ADMIN".equals(target.getRole())) {
            throw new ApiExceptions.BadRequestException("Tài khoản mục tiêu không phải Admin phụ.");
        }

        List<String> validPerms = validatePermissions(req.permissions());
        target.setPermissions(PermissionCodec.encode(validPerms));
        if (req.managedRegion() != null) {
            target.setManagedRegion(req.managedRegion());
        }
        target.setAssignedHubId(req.assignedHubId());
        if (req.accountStatus() != null) {
            target.setAccountStatus(req.accountStatus());
        }
        userRepository.save(target);

        auditService.record(
                actor.getFullName(),
                "SUPER_ADMIN",
                "UPDATE_SUB_ADMIN",
                "users #" + target.getEmail(),
                "Cập nhật Admin phụ " + target.getFullName() + " • Quyền: " + validPerms + " • Trạng thái: " + target.getAccountStatus(),
                "STAFF"
        );
        return AuthService.toUserDto(target);
    }

    @Transactional
    public AuthDtos.UserDto createInternalAccount(
            UserPrincipal actor,
            AdminDtos.CreateInternalAccountRequest req) {
        String role = req.role().trim().toUpperCase();
        if ("DRIVER".equals(role)) {
            requirePermission(actor, PermissionConstants.MANAGE_DRIVERS);
        } else if ("OPERATIONS_STAFF".equals(role)) {
            requirePermission(actor, PermissionConstants.MANAGE_STAFF);
        } else {
            throw new ApiExceptions.ForbiddenException("Không được phép cấp vai trò " + role + " qua endpoint này.");
        }

        String email = req.email().trim().toLowerCase();
        String phone = req.phone().trim();
        Map<String, String> errs = new LinkedHashMap<>();
        if (userRepository.existsByEmailIgnoreCase(email)) {
            errs.put("email", "Email này đã tồn tại");
        }
        if (userRepository.existsByPhone(phone)) {
            errs.put("phone", "Số điện thoại này đã tồn tại");
        }
        if ("DRIVER".equals(role)) {
            if (req.plateNumber() == null || req.plateNumber().isBlank()) {
                errs.put("plateNumber", "Vui lòng nhập biển số xe");
            } else if (driverProfileRepository.existsByPlateNumberIgnoreCase(req.plateNumber().trim())) {
                errs.put("plateNumber", "Biển số xe đã tồn tại");
            }
        }
        if (!errs.isEmpty()) {
            throw new ApiExceptions.BadRequestException("Dữ liệu cấp tài khoản nội bộ không hợp lệ", errs);
        }

        String targetRegion = resolveTargetRegion(req.assignedHubId(), req.homeProvinceId());
        assertScopeAccess(actor, targetRegion);

        UserEntity u = new UserEntity();
        u.setId("user-" + UUID.randomUUID().toString().substring(0, 8));
        u.setEmail(email);
        u.setPhone(phone);
        u.setFullName(req.fullName().trim());
        u.setPasswordHash(passwordEncoder.encode(req.password()));
        u.setRole(role);
        u.setAccountStatus("ACTIVE");
        u.setSuperAdmin(false);
        u.setPermissions("[]");
        u.setMustChangePassword(true);
        u.setCreatedAt(Instant.now());

        if ("OPERATIONS_STAFF".equals(role)) {
            HubEntity hub = hubRepository.findById(req.assignedHubId() != null ? req.assignedHubId() : "")
                    .orElseGet(() -> hubRepository.findAll().get(0));
            u.setAssignedHubId(hub.getId());
            userRepository.save(u);
            auditService.record(
                    actor.getFullName(),
                    actor.isSuperAdmin() ? "SUPER_ADMIN" : "SUB_ADMIN",
                    "CREATE_INTERNAL_STAFF",
                    "users #" + u.getEmail(),
                    "Cấp trực tiếp Nhân viên Kho " + u.getFullName() + " tại " + hub.getName(),
                    "STAFF"
            );
        } else {
            userRepository.save(u);
            ProvinceEntity prov = provinceRepository.findById(req.homeProvinceId() != null ? req.homeProvinceId() : "")
                    .orElseGet(() -> provinceRepository.findAll().get(0));
            HubEntity hub = hubRepository.findById(req.assignedHubId() != null ? req.assignedHubId() : "")
                    .orElseGet(() -> hubRepository.findAll().stream()
                            .filter(h -> prov.getId().equals(h.getProvinceId()))
                            .findFirst()
                            .orElseGet(() -> hubRepository.findAll().get(0)));
            String vt = req.vehicleType() != null && !req.vehicleType().isBlank()
                    ? req.vehicleType().trim().toUpperCase()
                    : "TRUCK_2T";

            DriverProfileEntity drv = new DriverProfileEntity();
            drv.setId("drv-" + UUID.randomUUID().toString().substring(0, 8));
            drv.setUserId(u.getId());
            drv.setHomeProvinceId(prov.getId());
            drv.setHomeHubId(hub.getId());
            drv.setVehicleType(vt);
            drv.setPlateNumber(req.plateNumber().trim().toUpperCase());
            drv.setLicenseNumber(req.licenseNumber() != null ? req.licenseNumber().trim() : "010199000111");
            drv.setMaxWeightKg(req.maxWeightKg() != null ? req.maxWeightKg() : 2000);
            drv.setMaxVolumeCbm(req.maxVolumeCbm() != null ? req.maxVolumeCbm() : 10);
            drv.setAvailable(true);
            drv.setSubmittedAt(LocalDate.now().format(DateTimeFormatter.ofPattern("dd/MM/yyyy")));
            driverProfileRepository.save(drv);

            auditService.record(
                    actor.getFullName(),
                    actor.isSuperAdmin() ? "SUPER_ADMIN" : "SUB_ADMIN",
                    "CREATE_INTERNAL_DRIVER",
                    "driver_profiles #" + drv.getPlateNumber(),
                    "Cấp trực tiếp Tài xế " + u.getFullName() + " (" + vt + ")",
                    "FLEET"
            );
        }

        return AuthService.toUserDto(u);
    }

    @Transactional
    public AuthDtos.UserDto approveUser(UserPrincipal actor, String targetUserId, String note) {
        UserEntity target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy người dùng."));
        enforceTargetGovernanceGuards(actor, target);

        target.setAccountStatus("ACTIVE");
        target.setRejectionReason(null);
        userRepository.save(target);

        if ("DRIVER".equals(target.getRole())) {
            driverProfileRepository.findByUserId(target.getId()).ifPresent(d -> {
                d.setAvailable(true);
                driverProfileRepository.save(d);
            });
        }

        auditService.record(
                actor.getFullName(),
                actor.isSuperAdmin() ? "SUPER_ADMIN" : "SUB_ADMIN",
                "DRIVER".equals(target.getRole()) ? "APPROVE_DRIVER" : "APPROVE_STAFF",
                "users #" + target.getEmail(),
                "Duyệt tài khoản " + target.getFullName() + (note != null && !note.isBlank() ? " — " + note : ""),
                "DRIVER".equals(target.getRole()) ? "FLEET" : "STAFF"
        );
        dynamicRedisCacheService.evictAdminCustomers();
        dynamicRedisCacheService.evictOpsSummary();
        return AuthService.toUserDto(target);
    }

    @Transactional
    public AuthDtos.UserDto toggleLockUser(UserPrincipal actor, String targetUserId, String reason) {
        UserEntity target = userRepository.findById(targetUserId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy người dùng."));
        enforceTargetGovernanceGuards(actor, target);

        boolean willLock = !"LOCKED".equals(target.getAccountStatus());
        if (willLock && (reason == null || reason.isBlank())) {
            throw new ApiExceptions.BadRequestException(
                    "Vui lòng nhập lý do khóa hoặc từ chối hồ sơ.",
                    Map.of("reason", "Bắt buộc nhập lý do")
            );
        }
        target.setAccountStatus(willLock ? "LOCKED" : "ACTIVE");
        target.setRejectionReason(willLock ? reason.trim() : null);
        userRepository.save(target);

        if ("DRIVER".equals(target.getRole())) {
            driverProfileRepository.findByUserId(target.getId()).ifPresent(d -> {
                d.setAvailable(!willLock);
                driverProfileRepository.save(d);
            });
        }

        auditService.record(
                actor.getFullName(),
                actor.isSuperAdmin() ? "SUPER_ADMIN" : "SUB_ADMIN",
                willLock ? "LOCK_ACCOUNT" : "UNLOCK_ACCOUNT",
                "users #" + target.getEmail(),
                (willLock ? "Khóa tài khoản " : "Mở khóa tài khoản ") + target.getFullName()
                        + (reason != null && !reason.isBlank() ? " — Lý do: " + reason.trim() : ""),
                "DRIVER".equals(target.getRole()) ? "FLEET" : ("CUSTOMER".equals(target.getRole()) ? "COD" : "STAFF")
        );
        dynamicRedisCacheService.evictAdminCustomers();
        dynamicRedisCacheService.evictOpsSummary();
        return AuthService.toUserDto(target);
    }

    public List<AdminDtos.CustomerSummaryDto> listCustomers(UserPrincipal actor) {
        if (!actor.isSuperAdmin()
                && !actor.hasPermission(PermissionConstants.MANAGE_COD)
                && !actor.hasPermission(PermissionConstants.VIEW_REPORTS)) {
            throw new ApiExceptions.ForbiddenException("Thiếu quyền MANAGE_COD hoặc VIEW_REPORTS để xem tài khoản Khách hàng.");
        }
        return dynamicRedisCacheService.getOrLoad(
                "admin:customers",
                Duration.ofSeconds(60),
                new TypeReference<>() {},
                () -> userRepository.findAllByRole("CUSTOMER").stream()
                        .map(u -> {
                            CustomerProfileEntity cp = customerProfileRepository.findByUserId(u.getId()).orElse(null);
                            long orderCount = orderRepository.findAllByCustomerIdOrderByCreatedAtDesc(u.getId()).size();
                            return new AdminDtos.CustomerSummaryDto(
                                    u.getId(),
                                    u.getEmail(),
                                    u.getPhone(),
                                    u.getFullName(),
                                    u.getAccountStatus(),
                                    u.getRejectionReason(),
                                    cp != null ? cp.getTier() : "INDIVIDUAL",
                                    cp != null ? cp.getCompanyName() : u.getFullName(),
                                    cp != null ? SensitiveDataMasker.maskTaxCode(cp.getTaxCode()) : null,
                                    cp != null ? cp.getDiscountRate() : 0.0,
                                    cp != null ? cp.getCreditLimit() : BigDecimal.ZERO,
                                    cp != null ? cp.getCurrentDebt() : BigDecimal.ZERO,
                                    cp != null ? cp.getBankName() : "",
                                    cp != null ? SensitiveDataMasker.maskBankAccount(cp.getBankAccountNumber()) : "",
                                    orderCount
                            );
                        })
                        .toList()
        );
    }

    public List<AuthDtos.UserDto> listByRole(UserPrincipal actor, String role) {
        String r = role.trim().toUpperCase();
        if ("DRIVER".equals(r)) {
            requirePermission(actor, PermissionConstants.MANAGE_DRIVERS);
        } else if ("OPERATIONS_STAFF".equals(r)) {
            requirePermission(actor, PermissionConstants.MANAGE_STAFF);
        } else if ("CUSTOMER".equals(r)) {
            if (!actor.isSuperAdmin()
                    && !actor.hasPermission(PermissionConstants.MANAGE_COD)
                    && !actor.hasPermission(PermissionConstants.VIEW_REPORTS)) {
                throw new ApiExceptions.ForbiddenException("Không có quyền xem danh sách Khách hàng.");
            }
        } else if ("ADMIN".equals(r)) {
            requireSuperAdmin(actor);
        } else {
            throw new ApiExceptions.ForbiddenException("Không có quyền xem danh sách này.");
        }
        return userRepository.findAllByRole(r).stream()
                .map(AuthService::toUserDto)
                .toList();
    }

    public List<AuditLogEntity> listAuditLogs(UserPrincipal actor) {
        if (!actor.isSuperAdmin()
                && !actor.hasPermission(PermissionConstants.VIEW_REPORTS)
                && !actor.hasPermission(PermissionConstants.MANAGE_PRICING)
                && !actor.hasPermission(PermissionConstants.MANAGE_COD)
                && !actor.hasPermission(PermissionConstants.MANAGE_DRIVERS)
                && !actor.hasPermission(PermissionConstants.MANAGE_STAFF)) {
            throw new ApiExceptions.ForbiddenException("Bạn không có quyền xem Audit Log.");
        }
        return auditLogRepository.findAllByOrderByCreatedAtDesc();
    }

    private void enforceTargetGovernanceGuards(UserPrincipal actor, UserEntity target) {
        if (target.getId().equals(actor.getId())) {
            throw new ApiExceptions.ForbiddenException("Không thể tự thao tác khóa hoặc đổi quyền chính tài khoản của bạn.");
        }
        if ("ADMIN".equals(target.getRole())) {
            if (!actor.isSuperAdmin() || target.isSuperAdmin()) {
                throw new ApiExceptions.ForbiddenException("Admin phụ không được phép sửa/khóa Admin tổng hoặc Admin phụ khác.");
            }
            return;
        }
        if ("DRIVER".equals(target.getRole())) {
            requirePermission(actor, PermissionConstants.MANAGE_DRIVERS);
            String provId = driverProfileRepository.findByUserId(target.getId())
                    .map(DriverProfileEntity::getHomeProvinceId)
                    .orElse(null);
            assertScopeAccess(actor, resolveTargetRegion(null, provId));
        } else if ("OPERATIONS_STAFF".equals(target.getRole())) {
            requirePermission(actor, PermissionConstants.MANAGE_STAFF);
            assertScopeAccess(actor, resolveTargetRegion(target.getAssignedHubId(), null));
        } else if ("CUSTOMER".equals(target.getRole())) {
            requirePermission(actor, PermissionConstants.MANAGE_COD);
        }
    }

    private String resolveTargetRegion(String hubId, String provinceId) {
        if (hubId != null && !hubId.isBlank()) {
            HubEntity hub = hubRepository.findById(hubId).orElse(null);
            if (hub != null) {
                return provinceRepository.findById(hub.getProvinceId())
                        .map(ProvinceEntity::getRegion)
                        .orElse("NORTH");
            }
        }
        if (provinceId != null && !provinceId.isBlank()) {
            return provinceRepository.findById(provinceId)
                    .map(ProvinceEntity::getRegion)
                    .orElse("NORTH");
        }
        return "NORTH";
    }

    private void assertScopeAccess(UserPrincipal actor, String targetRegion) {
        if (actor.isSuperAdmin()) return;
        String scope = actor.getManagedRegion();
        if (scope != null && !"ALL".equals(scope) && !scope.equalsIgnoreCase(targetRegion)) {
            throw new ApiExceptions.ForbiddenException(
                    "Phạm vi quản lý của bạn chỉ thuộc miền " + scope + ", không được thao tác đối tượng thuộc miền " + targetRegion + "."
            );
        }
    }

    private static void requireSuperAdmin(UserPrincipal actor) {
        if (!actor.isSuperAdmin()) {
            throw new ApiExceptions.ForbiddenException(
                    "Thao tác này chỉ dành cho Admin tổng (is_super_admin = true)."
            );
        }
    }

    private static void requirePermission(UserPrincipal actor, String perm) {
        if (!actor.hasPermission(perm)) {
            throw new ApiExceptions.ForbiddenException(
                    "Admin phụ thiếu quyền bắt buộc: " + perm
            );
        }
    }

    private static List<String> validatePermissions(List<String> perms) {
        List<String> invalid = perms.stream()
                .filter(p -> p == null || !PermissionConstants.VALID_SET.contains(p))
                .toList();
        if (!invalid.isEmpty()) {
            throw new ApiExceptions.BadRequestException(
                    "Danh sách quyền không hợp lệ: " + invalid,
                    Map.of("permissions", "Quyền không nằm trong danh mục cho phép")
            );
        }
        return perms.stream().distinct().toList();
    }
}
