package com.superfast.delivery.repository;

import com.superfast.delivery.entity.ShipmentLegEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface ShipmentLegRepository extends JpaRepository<ShipmentLegEntity, String> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT l FROM ShipmentLegEntity l WHERE l.id = :id")
    Optional<ShipmentLegEntity> findByIdForUpdate(@Param("id") String id);

    @Query("SELECT l.orderId FROM ShipmentLegEntity l WHERE l.id = :id")
    Optional<String> findOrderIdById(@Param("id") String id);

    List<ShipmentLegEntity> findAllByOrderIdOrderByLegSequenceAsc(String orderId);
    List<ShipmentLegEntity> findAllByDriverId(String driverId);
    List<ShipmentLegEntity> findAllByManifestId(String manifestId);
}
