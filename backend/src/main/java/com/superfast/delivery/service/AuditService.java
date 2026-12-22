package com.superfast.delivery.service;

import com.superfast.delivery.entity.AuditLogEntity;
import com.superfast.delivery.repository.AuditLogRepository;
import org.springframework.stereotype.Service;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.UUID;

@Service
public class AuditService {

    private static final DateTimeFormatter FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private final AuditLogRepository auditLogRepository;

    public AuditService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    public AuditLogEntity record(
            String actorName,
            String actorRole,
            String action,
            String entity,
            String detail,
            String category) {
        AuditLogEntity log = new AuditLogEntity();
        log.setId("aud-" + UUID.randomUUID().toString().substring(0, 8));
        log.setActorName(actorName);
        log.setActorRole(actorRole);
        log.setAction(action);
        log.setEntity(entity);
        log.setDetail(detail);
        log.setCategory(category);
        log.setCreatedAt(ZonedDateTime.now(ZoneId.of("Asia/Ho_Chi_Minh")).format(FMT));
        return auditLogRepository.save(log);
    }
}
