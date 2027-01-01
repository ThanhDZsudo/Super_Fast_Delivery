package com.superfast.delivery.service;

import com.superfast.delivery.dto.CustomerPortalDtos;
import com.superfast.delivery.entity.CodSettlementEntity;
import com.superfast.delivery.entity.CustomerProfileEntity;
import com.superfast.delivery.entity.InvoiceEntity;
import com.superfast.delivery.entity.ProvinceEntity;
import com.superfast.delivery.entity.SavedAddressEntity;
import com.superfast.delivery.exception.ApiExceptions;
import com.superfast.delivery.repository.CodSettlementRepository;
import com.superfast.delivery.repository.CustomerProfileRepository;
import com.superfast.delivery.repository.InvoiceRepository;
import com.superfast.delivery.repository.SavedAddressRepository;
import com.superfast.delivery.security.UserPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.ZonedDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class CustomerPortalService {

    private final SavedAddressRepository savedAddressRepository;
    private final CustomerProfileRepository customerProfileRepository;
    private final CodSettlementRepository codSettlementRepository;
    private final InvoiceRepository invoiceRepository;
    private final ReferenceCatalogService referenceCatalogService;
    private final AuditService auditService;
    private final DynamicRedisCacheService dynamicRedisCacheService;

    public CustomerPortalService(
            SavedAddressRepository savedAddressRepository,
            CustomerProfileRepository customerProfileRepository,
            CodSettlementRepository codSettlementRepository,
            InvoiceRepository invoiceRepository,
            ReferenceCatalogService referenceCatalogService,
            AuditService auditService,
            DynamicRedisCacheService dynamicRedisCacheService) {
        this.savedAddressRepository = savedAddressRepository;
        this.customerProfileRepository = customerProfileRepository;
        this.codSettlementRepository = codSettlementRepository;
        this.invoiceRepository = invoiceRepository;
        this.referenceCatalogService = referenceCatalogService;
        this.auditService = auditService;
        this.dynamicRedisCacheService = dynamicRedisCacheService;
    }

    public List<SavedAddressEntity> listMyAddresses(UserPrincipal customer) {
        return savedAddressRepository.findAllByCustomerIdOrderByDefaultAddressDescLabelAsc(customer.getId());
    }

    @Transactional
    public SavedAddressEntity createAddress(UserPrincipal customer, CustomerPortalDtos.UpsertSavedAddressRequest req) {
        ProvinceEntity prov = referenceCatalogService.findProvinceInRam(req.provinceId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException(
                        "Tỉnh/TP không hợp lệ", Map.of("provinceId", "Tỉnh/TP không tồn tại")
                ));
        if (req.defaultAddress()) {
            clearDefaultFlag(customer.getId());
        }
        SavedAddressEntity entity = new SavedAddressEntity();
        entity.setId("addr-" + UUID.randomUUID().toString().substring(0, 8));
        entity.setCustomerId(customer.getId());
        applyAddressFields(entity, req, prov);
        return savedAddressRepository.save(entity);
    }

    @Transactional
    public SavedAddressEntity updateAddress(UserPrincipal customer, String id, CustomerPortalDtos.UpsertSavedAddressRequest req) {
        SavedAddressEntity entity = loadOwnedAddress(customer, id);
        ProvinceEntity prov = referenceCatalogService.findProvinceInRam(req.provinceId())
                .orElseThrow(() -> new ApiExceptions.BadRequestException(
                        "Tỉnh/TP không hợp lệ", Map.of("provinceId", "Tỉnh/TP không tồn tại")
                ));
        if (req.defaultAddress()) {
            clearDefaultFlag(customer.getId());
        }
        applyAddressFields(entity, req, prov);
        return savedAddressRepository.save(entity);
    }

    @Transactional
    public SavedAddressEntity setDefaultAddress(UserPrincipal customer, String id) {
        SavedAddressEntity entity = loadOwnedAddress(customer, id);
        clearDefaultFlag(customer.getId());
        entity.setDefaultAddress(true);
        return savedAddressRepository.save(entity);
    }

    @Transactional
    public void deleteAddress(UserPrincipal customer, String id) {
        SavedAddressEntity entity = loadOwnedAddress(customer, id);
        savedAddressRepository.delete(entity);
    }

    public Map<String, Object> getMyWallet(UserPrincipal customer) {
        CustomerProfileEntity cp = customerProfileRepository.findByUserId(customer.getId()).orElse(null);
        List<CodSettlementEntity> settlements = codSettlementRepository.findAllByCustomerIdOrderBySettledAtDesc(customer.getId());
        List<InvoiceEntity> invoices = invoiceRepository.findAllByCustomerIdOrderByPeriodLabelDesc(customer.getId());

        Map<String, Object> profileMap = new LinkedHashMap<>();
        if (cp != null) {
            profileMap.put("tier", cp.getTier());
            profileMap.put("companyName", cp.getCompanyName());
            profileMap.put("taxCode", cp.getTaxCode());
            profileMap.put("discountRate", cp.getDiscountRate());
            profileMap.put("creditLimit", cp.getCreditLimit());
            profileMap.put("currentDebt", cp.getCurrentDebt());
            profileMap.put("bankName", cp.getBankName());
            profileMap.put("maskedBankAccount", maskBankAccount(cp.getBankAccountNumber()));
        } else {
            profileMap.put("tier", "INDIVIDUAL");
            profileMap.put("discountRate", 0.0);
            profileMap.put("creditLimit", BigDecimal.ZERO);
            profileMap.put("currentDebt", BigDecimal.ZERO);
            profileMap.put("bankName", "Vietcombank");
            profileMap.put("maskedBankAccount", "****");
        }

        List<Map<String, Object>> safeSettlements = settlements.stream().map(s -> {
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", s.getId());
            row.put("settlementCode", s.getSettlementCode());
            row.put("cutoffDate", s.getCutoffDate());
            row.put("grossCodAmount", s.getGrossCodAmount());
            row.put("totalFeeDeducted", s.getTotalFeeDeducted());
            row.put("netPayoutAmount", s.getNetPayoutAmount());
            row.put("bankAccount", maskSettlementBank(s.getBankAccount()));
            row.put("bankRef", s.getBankRef());
            row.put("status", s.getStatus());
            row.put("settledAt", s.getSettledAt());
            return row;
        }).toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("profile", profileMap);
        out.put("settlements", safeSettlements);
        out.put("invoices", invoices);
        return out;
    }

    @Transactional
    public Map<String, Object> payMockInvoice(UserPrincipal customer, String invoiceId, CustomerPortalDtos.PayInvoiceRequest req) {
        InvoiceEntity inv = invoiceRepository.findByIdForUpdate(invoiceId)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy hóa đơn công nợ."));
        if (!customer.getId().equals(inv.getCustomerId())) {
            throw new ApiExceptions.ForbiddenException("Bạn không có quyền thanh toán hóa đơn của tài khoản khác.");
        }
        if ("PAID".equals(inv.getStatus())) {
            throw new ApiExceptions.BadRequestException("Hóa đơn này đã được thanh toán.");
        }

        String now = ZonedDateTime.now(OrderLifecycleService.VN_ZONE).format(OrderLifecycleService.ISO_FMT);
        inv.setStatus("PAID");
        inv.setPaymentGateway(req.gateway().trim().toUpperCase());
        inv.setPaidAt(now);
        inv.setHmacVerified(true);
        invoiceRepository.save(inv);

        CustomerProfileEntity cp = customerProfileRepository.findByUserIdForUpdate(customer.getId()).orElse(null);
        if (cp != null && inv.getAmount() != null) {
            BigDecimal nextDebt = cp.getCurrentDebt().subtract(inv.getAmount());
            cp.setCurrentDebt(nextDebt.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : nextDebt);
            customerProfileRepository.save(cp);
            dynamicRedisCacheService.evictAdminCustomers();
        }

        auditService.record(
                customer.getFullName(),
                customer.getRole(),
                "PAY_B2B_INVOICE",
                "invoice #" + inv.getInvoiceCode(),
                "Thanh toán hóa đơn công nợ qua " + inv.getPaymentGateway(),
                "COD"
        );

        return Map.of(
                "invoice", inv,
                "currentDebt", cp != null ? cp.getCurrentDebt() : BigDecimal.ZERO
        );
    }

    private SavedAddressEntity loadOwnedAddress(UserPrincipal customer, String id) {
        SavedAddressEntity entity = savedAddressRepository.findById(id)
                .orElseThrow(() -> new ApiExceptions.BadRequestException("Không tìm thấy địa chỉ đã lưu."));
        if (!customer.getId().equals(entity.getCustomerId())) {
            throw new ApiExceptions.ForbiddenException("Bạn không có quyền chỉnh sửa địa chỉ của người khác.");
        }
        return entity;
    }

    private void clearDefaultFlag(String customerId) {
        List<SavedAddressEntity> existing = savedAddressRepository.findAllByCustomerIdOrderByDefaultAddressDescLabelAsc(customerId);
        for (SavedAddressEntity addr : existing) {
            if (addr.isDefaultAddress()) {
                addr.setDefaultAddress(false);
                savedAddressRepository.save(addr);
            }
        }
    }

    private static void applyAddressFields(
            SavedAddressEntity entity,
            CustomerPortalDtos.UpsertSavedAddressRequest req,
            ProvinceEntity prov) {
        entity.setLabel(req.label().trim());
        entity.setContactName(req.contactName().trim());
        entity.setPhone(req.phone().trim());
        entity.setProvinceId(prov.getId());
        entity.setWard(req.ward().trim());
        entity.setStreetAddress(req.streetAddress().trim());
        entity.setLat(req.lat() != null ? req.lat() : prov.getCenterLat());
        entity.setLng(req.lng() != null ? req.lng() : prov.getCenterLng());
        entity.setDefaultAddress(req.defaultAddress());
    }

    private static String maskBankAccount(String account) {
        if (account == null || account.length() <= 4) {
            return "****";
        }
        return "*".repeat(Math.max(4, account.length() - 4)) + account.substring(account.length() - 4);
    }

    private static String maskSettlementBank(String rawBank) {
        if (rawBank == null || rawBank.isBlank()) {
            return "****";
        }
        int sep = rawBank.indexOf('•');
        if (sep >= 0 && sep + 1 < rawBank.length()) {
            String prefix = rawBank.substring(0, sep + 1).trim();
            String acct = rawBank.substring(sep + 1).trim();
            return prefix + " " + maskBankAccount(acct);
        }
        return maskBankAccount(rawBank.trim());
    }
}
