package com.superfast.delivery.repository;

import com.superfast.delivery.entity.HeroBannerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface HeroBannerRepository extends JpaRepository<HeroBannerEntity, String> {
    List<HeroBannerEntity> findAllByActiveTrueOrderByDisplayOrderAscCreatedAtAsc();
    List<HeroBannerEntity> findAllByOrderByActiveDescDisplayOrderAscUpdatedAtDesc();
}
