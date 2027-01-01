package com.superfast.delivery.repository;

import com.superfast.delivery.entity.ManifestEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface ManifestRepository extends JpaRepository<ManifestEntity, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT m FROM ManifestEntity m WHERE m.id = :id")
    Optional<ManifestEntity> findByIdForUpdate(@Param("id") String id);

    List<ManifestEntity> findAllByOrderByCreatedAtDesc();
}
