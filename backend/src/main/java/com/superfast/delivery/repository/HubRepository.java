package com.superfast.delivery.repository;

import com.superfast.delivery.entity.HubEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface HubRepository extends JpaRepository<HubEntity, String> {
    List<HubEntity> findAllByProvinceIdAndActiveTrue(String provinceId);
    List<HubEntity> findAllByActiveTrue();
}
