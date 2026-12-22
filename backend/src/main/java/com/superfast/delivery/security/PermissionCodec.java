package com.superfast.delivery.security;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

public final class PermissionCodec {
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private PermissionCodec() {}

    public static Set<String> parse(String json) {
        if (json == null || json.isBlank()) {
            return Collections.emptySet();
        }
        try {
            List<String> list = MAPPER.readValue(json, new TypeReference<>() {});
            return new LinkedHashSet<>(list);
        } catch (Exception e) {
            return Collections.emptySet();
        }
    }

    public static String encode(Collection<String> permissions) {
        if (permissions == null || permissions.isEmpty()) {
            return "[]";
        }
        try {
            List<String> clean = permissions.stream()
                    .filter(p -> p != null && PermissionConstants.VALID_SET.contains(p))
                    .distinct()
                    .toList();
            return MAPPER.writeValueAsString(clean);
        } catch (Exception e) {
            return "[]";
        }
    }
}
