package com.superfast.delivery.repository;

import com.superfast.delivery.entity.HubEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface HubRepository extends JpaRepository<HubEntity, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT h FROM HubEntity h WHERE h.id = :id")
    Optional<HubEntity> findByIdForUpdate(@Param("id") String id);

    List<HubEntity> findAllByProvinceIdAndActiveTrue(String provinceId);
    List<HubEntity> findAllByActiveTrue();
}
