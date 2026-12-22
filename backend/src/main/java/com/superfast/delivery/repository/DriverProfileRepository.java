package com.superfast.delivery.repository;

import com.superfast.delivery.entity.DriverProfileEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface DriverProfileRepository extends JpaRepository<DriverProfileEntity, String> {
    Optional<DriverProfileEntity> findByUserId(String userId);
    boolean existsByPlateNumberIgnoreCase(String plateNumber);
}
