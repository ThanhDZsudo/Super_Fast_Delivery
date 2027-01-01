package com.superfast.delivery.service;

import com.superfast.delivery.dto.PricingDtos;
import com.superfast.delivery.entity.PricingRuleEntity;
import com.superfast.delivery.entity.SurchargeConfigEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.PricingRuleRepository;
import com.superfast.delivery.repository.SurchargeConfigRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class AdminPricingService {

    private static final Set<String> VALID_MODELS = Set.of("ZONE_WEIGHT", "DISTANCE_TIER", "TRUCK_CHARTER");
    private static final Set<String> VALID_ZONES = Set.of("INTRA_PROVINCE", "INTRA_REGION", "INTER_REGION", "REMOTE");
    private static final Set<String> VALID_VEHICLES = Set.of("MOTORBIKE", "VAN", "TRUCK_2T", "TRUCK_5T", "TRUCK_CONTAINER");

    private final PricingRuleRepository pricingRuleRepository;
    private final SurchargeConfigRepository surchargeConfigRepository;
    private final ReferenceCatalogService referenceCatalogService;
    private final AuditService auditService;

    public AdminPricingService(
            PricingRuleRepository pricingRuleRepository,
            SurchargeConfigRepository surchargeConfigRepository,
            ReferenceCatalogService referenceCatalogService,
            AuditService auditService) {
        this.pricingRuleRepository = pricingRuleRepository;
        this.surchargeConfigRepository = surchargeConfigRepository;
        this.referenceCatalogService = referenceCatalogService;
        this.auditService = auditService;
    }

    public List<PricingRuleEntity> listRules() {
        return referenceCatalogService.getAllPricingRules();
    }

    public List<SurchargeConfigEntity> listSurcharges() {
        return referenceCatalogService.getAllSurcharges();
    }

    @Transactional
    public PricingRuleEntity createRule(UserPrincipal actor, PricingDtos.UpsertPricingRuleRequest req) {
        NormalizedRule norm = normalizeAndValidate(req, null);
        PricingRuleEntity entity = new PricingRuleEntity();
        entity.setId("pr-" + UUID.randomUUID().toString().substring(0, 8));
        applyFields(entity, norm);
        PricingRuleEntity saved = pricingRuleRepository.save(entity);
        referenceCatalogService.evictAllReferenceCaches();
        auditService.record(
                actor.getFullName(),
                actor.getRole(),
                "CREATE_PRICING_RULE",
                "pricing_rules #" + saved.getCode(),
                String.format("%s %s %s: base=%s VND, step=%s VND",
                        saved.getPricingModel(), saved.getZoneType(), saved.getVehicleType(),
                        saved.getBasePrice().toPlainString(), saved.getStepPrice().toPlainString()),
                "PRICING"
        );
        return saved;
    }

    @Transactional
    public PricingRuleEntity updateRule(
            UserPrincipal actor,
            String id,
            PricingDtos.UpsertPricingRuleRequest req) {
        PricingRuleEntity entity = pricingRuleRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy quy tắc giá: " + id));
        String oldSummary = String.format("base=%s, step=%s",
                entity.getBasePrice().toPlainString(), entity.getStepPrice().toPlainString());
        NormalizedRule norm = normalizeAndValidate(req, id);
        applyFields(entity, norm);
        PricingRuleEntity saved = pricingRuleRepository.save(entity);
        referenceCatalogService.evictAllReferenceCaches();
        auditService.record(
                actor.getFullName(),
                actor.getRole(),
                "UPDATE_PRICING_RULE",
                "pricing_rules #" + saved.getCode(),
                String.format("%s %s %s: %s → base=%s, step=%s",
                        saved.getPricingModel(), saved.getZoneType(), saved.getVehicleType(),
                        oldSummary, saved.getBasePrice().toPlainString(), saved.getStepPrice().toPlainString()),
                "PRICING"
        );
        return saved;
    }

    @Transactional
    public SurchargeConfigEntity updateSurcharge(
            UserPrincipal actor,
            String id,
            PricingDtos.UpdateSurchargeRequest req) {
        SurchargeConfigEntity entity = surchargeConfigRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy cấu hình phụ phí: " + id));
        double oldVal = entity.getConfigValue();
        entity.setConfigValue(req.configValue());
        if (req.minFee() != null) {
            entity.setMinFee(req.minFee());
        }
        SurchargeConfigEntity saved = surchargeConfigRepository.save(entity);
        referenceCatalogService.evictAllReferenceCaches();
        auditService.record(
                actor.getFullName(),
                actor.getRole(),
                "UPDATE_SURCHARGE",
                "surcharge_configs #" + saved.getConfigKey(),
                String.format("%s: %s → %s", saved.getLabel(), oldVal, saved.getConfigValue()),
                "SURCHARGE"
        );
        return saved;
    }

    private record NormalizedRule(
            String code,
            String pricingModel,
            String zoneType,
            String vehicleType,
            double minUnit,
            double maxUnit,
            java.math.BigDecimal basePrice,
            double stepUnit,
            java.math.BigDecimal stepPrice,
            int volumetricDivisor,
            boolean active
    ) {}

    private NormalizedRule normalizeAndValidate(PricingDtos.UpsertPricingRuleRequest req, String excludeId) {
        String code = req.code().trim().toUpperCase();
        String model = req.pricingModel().trim().toUpperCase();
        String zone = req.zoneType().trim().toUpperCase();
        String vehicle = req.vehicleType().trim().toUpperCase();
        boolean active = req.active() == null || req.active();

        if (!VALID_MODELS.contains(model)) {
            throw new ApiExceptions.BadRequestException("Chiến lược giá không hợp lệ.", Map.of("pricingModel", "Chỉ hỗ trợ ZONE_WEIGHT, DISTANCE_TIER, TRUCK_CHARTER"));
        }
        if (!VALID_ZONES.contains(zone)) {
            throw new ApiExceptions.BadRequestException("Vùng cước không hợp lệ.", Map.of("zoneType", "Vùng cước không hợp lệ"));
        }
        if (!VALID_VEHICLES.contains(vehicle)) {
            throw new ApiExceptions.BadRequestException("Loại phương tiện không hợp lệ.", Map.of("vehicleType", "Phương tiện không hợp lệ"));
        }
        if (req.minUnit() < 0 || req.maxUnit() <= req.minUnit()) {
            throw new ApiExceptions.BadRequestException(
                    "Khoảng min_unit phải >= 0 và nhỏ hơn max_unit.",
                    Map.of("maxUnit", "Giá trị max phải lớn hơn min")
            );
        }

        List<PricingRuleEntity> existing = pricingRuleRepository.findAll();
        for (PricingRuleEntity r : existing) {
            if (excludeId != null && excludeId.equals(r.getId())) {
                continue;
            }
            if (code.equalsIgnoreCase(r.getCode())) {
                throw new ApiExceptions.BadRequestException(
                        "Mã quy tắc giá đã tồn tại: " + code,
                        Map.of("code", "Mã quy tắc " + code + " đã tồn tại")
                );
            }
            if (active && r.isActive()
                    && model.equals(r.getPricingModel())
                    && zone.equals(r.getZoneType())
                    && vehicle.equals(r.getVehicleType())
                    && !(req.maxUnit() <= r.getMinUnit() || req.minUnit() >= r.getMaxUnit())) {
                throw new ApiExceptions.BadRequestException(
                        String.format("Xung đột khoảng (%.1f–%.1f) với quy tắc %s (%.1f–%.1f).",
                                req.minUnit(), req.maxUnit(), r.getCode(), r.getMinUnit(), r.getMaxUnit()),
                        Map.of("minUnit", "Khoảng đơn vị bị chồng lấn với quy tắc " + r.getCode())
                );
            }
        }

        int divisor = req.volumetricDivisor() > 0 ? req.volumetricDivisor() : 4000;
        return new NormalizedRule(
                code, model, zone, vehicle,
                req.minUnit(), req.maxUnit(),
                req.basePrice(), req.stepUnit(), req.stepPrice(),
                divisor, active
        );
    }

    private static void applyFields(PricingRuleEntity entity, NormalizedRule norm) {
        entity.setCode(norm.code());
        entity.setPricingModel(norm.pricingModel());
        entity.setZoneType(norm.zoneType());
        entity.setVehicleType(norm.vehicleType());
        entity.setMinUnit(norm.minUnit());
        entity.setMaxUnit(norm.maxUnit());
        entity.setBasePrice(norm.basePrice());
        entity.setStepUnit(norm.stepUnit());
        entity.setStepPrice(norm.stepPrice());
        entity.setVolumetricDivisor(norm.volumetricDivisor());
        entity.setActive(norm.active());
    }
}
