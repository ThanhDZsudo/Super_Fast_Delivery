package com.superfast.delivery.repository;

import com.superfast.delivery.entity.SurchargeConfigEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SurchargeConfigRepository extends JpaRepository<SurchargeConfigEntity, String> {
}
