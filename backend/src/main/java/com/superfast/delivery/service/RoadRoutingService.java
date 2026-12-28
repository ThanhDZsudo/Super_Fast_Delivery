package com.superfast.delivery.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.superfast.delivery.config.CacheConfig;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Computes and caches real OpenStreetMap road-network geometry via OSRM (primary)
 * and Valhalla (secondary) while keeping domestic Vietnam corridors strictly inland.
 */
@Service
public class RoadRoutingService {

    private static final double[][] CT01_CHECKPOINTS = {
            {105.9130, 20.5450}, // Phủ Lý
            {105.9300, 20.2100}, // Ninh Bình
            {105.7500, 19.7900}, // Đông Sơn (Thanh Hóa CT01)
            {105.5450, 18.9700}, // Diễn Châu
            {105.8200, 18.3400}, // Tây Hà Tĩnh
            {106.2700, 18.0600}, // Kỳ Anh inland
            {106.5400, 17.4600}, // Tây Đồng Hới
            {107.0600, 16.8100}, // Cam Lộ (Quảng Trị)
            {107.6200, 16.3600}, // La Sơn
            {108.1100, 16.0300}, // Túy Loan (Đà Nẵng)
            {108.3500, 15.6200}, // Tây Tam Kỳ
            {108.7300, 15.1300}, // Tây Quảng Ngãi
            {109.0400, 13.8400}, // Diêu Trì (Bình Định)
            {109.2300, 13.0600}, // Tây Tuy Hòa
            {109.0800, 12.2500}, // Diên Khánh (Nha Trang)
            {108.9200, 11.5800}, // Tây Phan Rang
            {108.0100, 10.9700}, // Tây Phan Thiết
            {107.1200, 10.9400}, // Dầu Giây
            {106.8427, 10.9574}, // Biên Hòa / Long Thành
            {106.6297, 10.8231}, // TP. Hồ Chí Minh
            {106.3500, 10.3700}, // Trung Lương (Tiền Giang)
            {105.7469, 10.0452}  // Cần Thơ
    };

    private static final double[][] QL1A_CHECKPOINTS = {
            {105.9150, 20.5380}, // Phủ Lý QL1A
            {105.7852, 19.8067}, // TP. Thanh Hóa
            {105.6813, 18.6796}, // TP. Vinh
            {106.6223, 17.4689}, // Đồng Hới
            {107.5909, 16.4637}, // TP. Huế
            {108.2022, 16.0544}, // Đà Nẵng
            {108.4740, 15.5736}, // Tam Kỳ
            {109.2197, 13.7829}, // Quy Nhơn
            {109.0929, 13.0882}, // Tuy Hòa
            {109.1967, 12.2388}, // Nha Trang
            {108.9886, 11.5643}, // Phan Rang
            {108.1021, 10.9289}, // Phan Thiết
            {106.8427, 10.9574}  // Biên Hòa
    };

    private static final double[][] HCM_HIGHWAY_CHECKPOINTS = {
            {105.5740, 20.8920}, // Xuân Mai
            {105.3820, 20.0840}, // Ngọc Lặc
            {105.4320, 18.5120}, // Phố Châu (Hương Sơn)
            {106.3400, 17.5700}, // Phong Nha / Đường HCM Đông
            {106.7300, 16.6200}, // Khe Sanh / Hướng Hóa
            {107.2300, 16.2800}, // A Lưới
            {107.7900, 15.4400}, // Khâm Đức
            {108.0005, 14.3498}, // Kon Tum
            {108.0000, 13.9833}, // Pleiku
            {108.0500, 12.6667}, // Buôn Ma Thuột
            {107.6907, 12.0033}, // Gia Nghĩa
            {106.6200, 11.4200}  // Chơn Thành
    };

    private final DynamicRedisCacheService dynamicRedisCacheService;
    private final ObjectMapper objectMapper;
    private final boolean externalEnabled;
    private final String osrmBaseUrl;
    private final String valhallaUrl;
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .build();

    public RoadRoutingService(
            DynamicRedisCacheService dynamicRedisCacheService,
            ObjectMapper objectMapper,
            @Value("${app.routing.external-enabled:true}") boolean externalEnabled,
            @Value("${app.routing.osrm-base-url:https://router.project-osrm.org}") String osrmBaseUrl,
            @Value("${app.routing.valhalla-url:https://valhalla1.openstreetmap.de/route}") String valhallaUrl) {
        this.dynamicRedisCacheService = dynamicRedisCacheService;
        this.objectMapper = objectMapper;
        this.externalEnabled = externalEnabled;
        this.osrmBaseUrl = osrmBaseUrl.endsWith("/") ? osrmBaseUrl.substring(0, osrmBaseUrl.length() - 1) : osrmBaseUrl;
        this.valhallaUrl = valhallaUrl;
    }

    @Cacheable(
            cacheNames = CacheConfig.CACHE_ROAD_ROUTES_RAM,
            key = "#variant + ':' + T(java.lang.String).format(T(java.util.Locale).US, '%.4f,%.4f->%.4f,%.4f', #originLng, #originLat, #destLng, #destLat)"
    )
    public Map<String, Object> resolveRoadRoute(
            double originLng,
            double originLat,
            double destLng,
            double destLat,
            String variant) {
        String safeVariant = (variant == null || variant.isBlank()) ? "CT01" : variant.trim().toUpperCase(Locale.ROOT);
        String cacheKey = String.format(
                Locale.US,
                "route:road:%s:%.4f,%.4f->%.4f,%.4f",
                safeVariant,
                originLng,
                originLat,
                destLng,
                destLat
        );

        return dynamicRedisCacheService.getOrLoad(
                cacheKey,
                Duration.ofHours(24),
                new TypeReference<>() {},
                () -> computeRoadRouteUncached(originLng, originLat, destLng, destLat, safeVariant)
        );
    }

    private Map<String, Object> computeRoadRouteUncached(
            double oLng,
            double oLat,
            double dLng,
            double dLat,
            String variant) {
        double straightKm = haversineKm(oLat, oLng, dLat, dLng);
        if (straightKm < 0.12) {
            return buildResponse(
                    List.of(List.of(oLng, oLat), List.of(dLng, dLat)),
                    0.5,
                    2,
                    "DIRECT_POINT",
                    variant
            );
        }

        List<double[]> waypoints = buildWaypoints(oLng, oLat, dLng, dLat, straightKm, variant);

        if (externalEnabled) {
            // For short intra-province routes, first try genuine OSRM alternatives on raw [origin, dest]
            if (straightKm <= 85.0 && ("LOCAL_SHORT".equals(variant) || "LOCAL_SAFE".equals(variant))) {
                Map<String, Object> directAlt = fetchFromOsrm(
                        List.of(new double[]{oLng, oLat}, new double[]{dLng, dLat}),
                        straightKm,
                        variant,
                        true
                );
                if (directAlt != null) {
                    return directAlt;
                }
            }

            Map<String, Object> osrm = fetchFromOsrm(waypoints, straightKm, variant, false);
            if (osrm != null) {
                return osrm;
            }

            Map<String, Object> valhalla = fetchFromValhalla(waypoints, variant);
            if (valhalla != null) {
                return valhalla;
            }
        }

        // Deterministic offline inland corridor fallback
        List<List<Double>> fallbackPts = new ArrayList<>();
        for (double[] wp : waypoints) {
            fallbackPts.add(List.of(round4(wp[0]), round4(wp[1])));
        }
        double estKm = Math.max(1.0, Math.round(straightKm * 1.28 * 10.0) / 10.0);
        int estMin = Math.max(3, (int) Math.round((estKm / (straightKm > 80 ? 55.0 : 28.0)) * 60));
        return buildResponse(fallbackPts, estKm, estMin, "CORRIDOR_FALLBACK", variant);
    }

    private Map<String, Object> fetchFromOsrm(
            List<double[]> waypoints,
            double straightKm,
            String variant,
            boolean requireDistinctAlternative) {
        try {
            StringBuilder coordStr = new StringBuilder();
            for (int i = 0; i < waypoints.size(); i++) {
                if (i > 0) coordStr.append(';');
                coordStr.append(String.format(Locale.US, "%.5f,%.5f", waypoints.get(i)[0], waypoints.get(i)[1]));
            }

            boolean requestAlternatives = waypoints.size() == 2 && straightKm <= 90.0 && !variant.equals("CT01") && !variant.equals("LOCAL_FAST");
            String url = osrmBaseUrl + "/route/v1/driving/" + coordStr
                    + "?overview=full&geometries=geojson&steps=false&alternatives=" + (requestAlternatives ? "3" : "false");

            HttpRequest req = HttpRequest.newBuilder(URI.create(url))
                    .header("Accept", "application/json")
                    .header("User-Agent", "SuperFastDelivery-Routing/1.0")
                    .timeout(Duration.ofSeconds(12))
                    .GET()
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 200 && res.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(res.body());
                if ("Ok".equalsIgnoreCase(root.path("code").asText())) {
                    JsonNode routesNode = root.path("routes");
                    if (routesNode.isArray() && !routesNode.isEmpty()) {
                        int targetIdx = 0;
                        if (requestAlternatives) {
                            int desired = ("LOCAL_SAFE".equals(variant) || "HCM".equals(variant)) ? 2 : 1;
                            if (requireDistinctAlternative && routesNode.size() <= desired) {
                                return null;
                            }
                            targetIdx = Math.min(desired, routesNode.size() - 1);
                        }
                        JsonNode route = routesNode.get(targetIdx);
                        JsonNode coordsNode = route.path("geometry").path("coordinates");
                        List<List<Double>> points = new ArrayList<>();
                        if (coordsNode.isArray()) {
                            for (JsonNode c : coordsNode) {
                                if (c.isArray() && c.size() >= 2) {
                                    points.add(List.of(c.get(0).asDouble(), c.get(1).asDouble()));
                                }
                            }
                        }
                        if (points.size() >= 2) {
                            List<List<Double>> optimized = simplifyIfNeeded(points);
                            double km = Math.round((route.path("distance").asDouble(0.0) / 1000.0) * 10.0) / 10.0;
                            int mins = Math.max(1, (int) Math.round(route.path("duration").asDouble(0.0) / 60.0));
                            return buildResponse(optimized, km, mins, "OSRM_OSM", variant);
                        }
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall through cleanly to secondary OSM provider / local fallback
        }
        return null;
    }

    private Map<String, Object> fetchFromValhalla(List<double[]> waypoints, String variant) {
        try {
            List<Map<String, Object>> locations = new ArrayList<>();
            for (int i = 0; i < waypoints.size(); i++) {
                locations.add(Map.of(
                        "lon", waypoints.get(i)[0],
                        "lat", waypoints.get(i)[1],
                        "type", (i == 0 || i == waypoints.size() - 1) ? "break" : "through"
                ));
            }
            String payload = objectMapper.writeValueAsString(Map.of(
                    "locations", locations,
                    "costing", "auto",
                    "directions_options", Map.of("units", "kilometers")
            ));

            HttpRequest req = HttpRequest.newBuilder(URI.create(valhallaUrl))
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .timeout(Duration.ofSeconds(12))
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> res = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
            if (res.statusCode() >= 200 && res.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(res.body());
                JsonNode legs = root.path("trip").path("legs");
                if (legs.isArray() && !legs.isEmpty()) {
                    List<List<Double>> combined = new ArrayList<>();
                    for (JsonNode leg : legs) {
                        String shape = leg.path("shape").asText("");
                        if (!shape.isBlank()) {
                            List<List<Double>> decoded = decodePolyline(shape, 1e6);
                            if (!combined.isEmpty() && !decoded.isEmpty()) {
                                decoded = decoded.subList(1, decoded.size());
                            }
                            combined.addAll(decoded);
                        }
                    }
                    if (combined.size() >= 2) {
                        double km = Math.round(root.path("trip").path("summary").path("length").asDouble(0.0) * 10.0) / 10.0;
                        int mins = Math.max(1, (int) Math.round(root.path("trip").path("summary").path("time").asDouble(0.0) / 60.0));
                        return buildResponse(simplifyIfNeeded(combined), km, mins, "VALHALLA_OSM", variant);
                    }
                }
            }
        } catch (Exception ignored) {
            // Fall through cleanly to offline corridor fallback
        }
        return null;
    }

    /**
     * Picks balanced inland Vietnam checkpoints strictly along the origin -> dest corridor
     * so OSRM follows real Vietnamese expressways/highways without exiting into Laos/Cambodia.
     */
    List<double[]> buildWaypoints(
            double oLng,
            double oLat,
            double dLng,
            double dLat,
            double straightKm,
            String variant) {
        List<double[]> waypoints = new ArrayList<>();
        waypoints.add(new double[]{oLng, oLat});

        // Intra-city / neighboring short hops let OSRM find street-level routes directly,
        // applying a tiny urban road offset only when generating distinct local alternative variants.
        if (straightKm <= 85.0) {
            if ("LOCAL_SAFE".equals(variant)) {
                double dx = dLng - oLng;
                double dy = dLat - oLat;
                double len = Math.max(0.001, Math.hypot(dx, dy));
                double midLng = (oLng + dLng) / 2.0 + (-dy / len) * 0.012;
                double midLat = (oLat + dLat) / 2.0 + (dx / len) * 0.012;
                waypoints.add(new double[]{midLng, midLat});
            } else if ("LOCAL_SHORT".equals(variant)) {
                double dx = dLng - oLng;
                double dy = dLat - oLat;
                double len = Math.max(0.001, Math.hypot(dx, dy));
                double midLng = (oLng + dLng) / 2.0 - (-dy / len) * 0.008;
                double midLat = (oLat + dLat) / 2.0 - (dx / len) * 0.008;
                waypoints.add(new double[]{midLng, midLat});
            }
            waypoints.add(new double[]{dLng, dLat});
            return waypoints;
        }

        // Only inject North-South Vietnam spine checkpoints when latitude span >= 1.25 deg
        // so East-West corridors (e.g. Hanoi -> Hai Phong via CT04/QL5B, HCM -> Can Tho) take the direct highway.
        if (Math.abs(dLat - oLat) < 1.25) {
            waypoints.add(new double[]{dLng, dLat});
            return waypoints;
        }

        double[][] pool = switch (variant) {
            case "QL1A" -> QL1A_CHECKPOINTS;
            case "HCM" -> HCM_HIGHWAY_CHECKPOINTS;
            default -> CT01_CHECKPOINTS;
        };

        double vx = dLng - oLng;
        double vy = dLat - oLat;
        double lenSq = vx * vx + vy * vy;
        double maxCrossDistDeg = "HCM".equals(variant) ? 1.85 : 0.65;

        record ProjectedCheckpoint(double[] pt, double t) {}
        List<ProjectedCheckpoint> candidates = new ArrayList<>();

        for (double[] cp : pool) {
            double wx = cp[0] - oLng;
            double wy = cp[1] - oLat;
            double t = lenSq > 0 ? (wx * vx + wy * vy) / lenSq : 0.0;
            if (t <= 0.14 || t >= 0.86) continue;

            // Avoid near-endpoint loops
            if (haversineKm(oLat, oLng, cp[1], cp[0]) < 45.0 || haversineKm(dLat, dLng, cp[1], cp[0]) < 45.0) {
                continue;
            }
            double projLng = oLng + t * vx;
            double projLat = oLat + t * vy;
            double crossDeg = Math.hypot(cp[0] - projLng, cp[1] - projLat);
            if (crossDeg <= maxCrossDistDeg) {
                candidates.add(new ProjectedCheckpoint(cp, t));
            }
        }

        candidates.sort(Comparator.comparingDouble(ProjectedCheckpoint::t));

        // Sample up to 3 well-spaced inland anchor checkpoints along the route
        int maxAnchors = straightKm > 700 ? 3 : 2;
        if (candidates.size() <= maxAnchors) {
            for (ProjectedCheckpoint c : candidates) {
                waypoints.add(c.pt());
            }
        } else {
            for (int k = 1; k <= maxAnchors; k++) {
                int idx = (int) Math.floor((k * (candidates.size() - 1)) / (double) (maxAnchors + 1));
                waypoints.add(candidates.get(idx).pt());
            }
        }

        waypoints.add(new double[]{dLng, dLat});
        return waypoints;
    }

    static List<List<Double>> simplifyIfNeeded(List<List<Double>> points) {
        if (points.size() <= 900) return points;
        List<List<Double>> pass1 = ramerDouglasPeucker(points, 0.00012);
        if (pass1.size() <= 1300) return pass1;
        return ramerDouglasPeucker(pass1, 0.00028);
    }

    private static List<List<Double>> ramerDouglasPeucker(List<List<Double>> pts, double epsilon) {
        if (pts.size() <= 2) return pts;
        boolean[] keep = new boolean[pts.size()];
        keep[0] = true;
        keep[pts.size() - 1] = true;
        rdpRecurse(pts, 0, pts.size() - 1, epsilon, keep);

        List<List<Double>> out = new ArrayList<>();
        for (int i = 0; i < pts.size(); i++) {
            if (keep[i]) out.add(pts.get(i));
        }
        return out;
    }

    private static void rdpRecurse(List<List<Double>> pts, int start, int end, double eps, boolean[] keep) {
        if (end <= start + 1) return;
        double maxDist = 0.0;
        int maxIdx = start;
        List<Double> a = pts.get(start);
        List<Double> b = pts.get(end);
        for (int i = start + 1; i < end; i++) {
            double d = perpendicularDistance(pts.get(i), a, b);
            if (d > maxDist) {
                maxDist = d;
                maxIdx = i;
            }
        }
        if (maxDist > eps && maxIdx != start) {
            keep[maxIdx] = true;
            rdpRecurse(pts, start, maxIdx, eps, keep);
            rdpRecurse(pts, maxIdx, end, eps, keep);
        }
    }

    private static double perpendicularDistance(List<Double> p, List<Double> a, List<Double> b) {
        double dx = b.get(0) - a.get(0);
        double dy = b.get(1) - a.get(1);
        double lenSq = dx * dx + dy * dy;
        if (lenSq == 0.0) {
            return Math.hypot(p.get(0) - a.get(0), p.get(1) - a.get(1));
        }
        double t = Math.max(0.0, Math.min(1.0, ((p.get(0) - a.get(0)) * dx + (p.get(1) - a.get(1)) * dy) / lenSq));
        double projX = a.get(0) + t * dx;
        double projY = a.get(1) + t * dy;
        return Math.hypot(p.get(0) - projX, p.get(1) - projY);
    }

    private static List<List<Double>> decodePolyline(String encoded, double precision) {
        List<List<Double>> coords = new ArrayList<>();
        int index = 0;
        int lat = 0;
        int lng = 0;
        while (index < encoded.length()) {
            int result = 0;
            int shift = 0;
            int b;
            do {
                b = encoded.charAt(index++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20 && index < encoded.length());
            lat += (result & 1) != 0 ? ~(result >> 1) : (result >> 1);

            result = 0;
            shift = 0;
            do {
                b = encoded.charAt(index++) - 63;
                result |= (b & 0x1f) << shift;
                shift += 5;
            } while (b >= 0x20 && index < encoded.length());
            lng += (result & 1) != 0 ? ~(result >> 1) : (result >> 1);

            coords.add(List.of(lng / precision, lat / precision));
        }
        return coords;
    }

    private static Map<String, Object> buildResponse(
            List<List<Double>> points,
            double distanceKm,
            int etaMinutes,
            String source,
            String variant) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("points", points);
        out.put("pointCount", points.size());
        out.put("distanceKm", distanceKm);
        out.put("etaMinutes", etaMinutes);
        out.put("source", source);
        out.put("variant", variant);
        return out;
    }

    private static double round4(double val) {
        return Math.round(val * 10_000.0) / 10_000.0;
    }

    private static double haversineKm(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 6371.0 * 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
    }
}
