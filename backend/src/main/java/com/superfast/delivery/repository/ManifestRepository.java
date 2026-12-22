package com.superfast.delivery.repository;

import com.superfast.delivery.entity.ManifestEntity;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ManifestRepository extends JpaRepository<ManifestEntity, String> {
}
