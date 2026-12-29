package com.superfast.delivery.repository;

import com.superfast.delivery.entity.ShipmentLegEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ShipmentLegRepository extends JpaRepository<ShipmentLegEntity, String> {
    List<ShipmentLegEntity> findAllByOrderIdOrderByLegSequenceAsc(String orderId);
    List<ShipmentLegEntity> findAllByDriverId(String driverId);
}
