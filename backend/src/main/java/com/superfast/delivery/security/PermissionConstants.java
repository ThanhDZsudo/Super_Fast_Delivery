package com.superfast.delivery.security;

import java.util.List;
import java.util.Set;

public final class PermissionConstants {
    private PermissionConstants() {}

    public static final String MANAGE_DRIVERS = "MANAGE_DRIVERS";
    public static final String MANAGE_STAFF = "MANAGE_STAFF";
    public static final String MANAGE_HUBS = "MANAGE_HUBS";
    public static final String MANAGE_PRICING = "MANAGE_PRICING";
    public static final String MANAGE_COD = "MANAGE_COD";
    public static final String VIEW_REPORTS = "VIEW_REPORTS";

    public static final List<String> ALL_PERMISSIONS = List.of(
            MANAGE_DRIVERS,
            MANAGE_STAFF,
            MANAGE_HUBS,
            MANAGE_PRICING,
            MANAGE_COD,
            VIEW_REPORTS
    );

    public static final Set<String> VALID_SET = Set.copyOf(ALL_PERMISSIONS);
    public static final Set<String> VALID_REGIONS = Set.of("ALL", "NORTH", "CENTRAL", "SOUTH");
}
