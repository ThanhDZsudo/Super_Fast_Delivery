package com.superfast.delivery.repository;

import com.superfast.delivery.entity.PricingRuleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PricingRuleRepository extends JpaRepository<PricingRuleEntity, String> {
}
