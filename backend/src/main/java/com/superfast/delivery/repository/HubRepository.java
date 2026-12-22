package com.superfast.delivery.repository;

import com.superfast.delivery.entity.HubEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HubRepository extends JpaRepository<HubEntity, String> {
}
