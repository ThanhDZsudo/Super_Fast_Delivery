package com.superfast.delivery.service;

import com.superfast.delivery.entity.ProvinceEntity;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Resolves all 63 Vietnam provinces by official name, major city/district aliases
 * (e.g. Phan Thiet -> Binh Thuan, Nha Trang -> Khanh Hoa, Da Lat -> Lam Dong),
 * common abbreviations, and bounded Vietnamese typos (e.g. "Phan Thien" -> "Phan Thiet").
 */
public final class ProvinceAliasMatcher {

    private record AliasEntry(String phrase, String normalizedProvinceName, boolean allowFuzzy) {}
    private record TokenSpan(String word, int start, int end) {}
    private record MatchSpan(int start, int end, String normalizedProvinceName, boolean exact) {}

    private static final Pattern WORD_TOKEN_PATTERN = Pattern.compile("[a-z0-9]+");

    private static final Set<String> FUZZY_STOPWORDS = Set.of(
            "tao don", "muon tao", "khach nhan", "nhan hang", "giao hang", "gia hang",
            "hang hoa", "hang chuan", "chuan bi", "dien thoai", "so dien", "trung tam",
            "buu cuc", "dia chi", "tiet kiem", "hoa toc", "tien hang", "coc truoc",
            "thanh toan", "chuyen phat", "van chuyen", "thong tin",
            "noi thanh", "ngoai thanh", "noi tinh", "cung tinh"
    );

    private static final Map<String, List<String>> ALIASES_BY_PROVINCE = buildAliasesByProvince();
    private static final List<AliasEntry> SORTED_ALIASES = buildSortedAliases();

    private ProvinceAliasMatcher() {}

    public static String normalize(String input) {
        if (input == null) return "";
        String decomposed = Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'd')
                .replace('-', ' ')
                .replace('–', ' ')
                .replace('—', ' ')
                .toLowerCase();
        return decomposed.replaceAll("\\s+", " ").trim();
    }

    /**
     * Normalize text without collapsing multi-space length relationships badly,
     * preserving exact indices for substring and token span scanning.
     */
    private static String normalizeForScan(String input) {
        if (input == null) return "";
        return Normalizer.normalize(input, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .replace('đ', 'd')
                .replace('Đ', 'd')
                .toLowerCase();
    }

    public static List<ProvinceEntity> findMentionedProvincesOrdered(
            String rawText,
            List<ProvinceEntity> provinces) {
        String scanText = normalizeForScan(rawText);
        if (scanText.isBlank() || provinces == null || provinces.isEmpty()) {
            return List.of();
        }

        Map<String, ProvinceEntity> byNormName = new LinkedHashMap<>();
        for (ProvinceEntity p : provinces) {
            byNormName.put(normalize(p.getName()), p);
        }

        List<MatchSpan> candidates = collectMatches(scanText, provinces, byNormName);
        if (candidates.isEmpty()) {
            return List.of();
        }

        // Claim non-overlapping spans prioritizing exactness first, then longest phrase length, then earliest position
        candidates.sort((a, b) -> {
            if (a.exact() != b.exact()) return a.exact() ? -1 : 1;
            int lenDiff = (b.end() - b.start()) - (a.end() - a.start());
            if (lenDiff != 0) return lenDiff;
            return Integer.compare(a.start(), b.start());
        });

        boolean[] claimed = new boolean[scanText.length()];
        List<MatchSpan> accepted = new ArrayList<>();
        for (MatchSpan m : candidates) {
            boolean overlaps = false;
            for (int i = m.start(); i < m.end(); i++) {
                if (claimed[i]) {
                    overlaps = true;
                    break;
                }
            }
            if (!overlaps) {
                for (int i = m.start(); i < m.end(); i++) {
                    claimed[i] = true;
                }
                accepted.add(m);
            }
        }

        accepted.sort(Comparator.comparingInt(MatchSpan::start));
        Set<String> seenIds = new LinkedHashSet<>();
        List<ProvinceEntity> ordered = new ArrayList<>();
        for (MatchSpan m : accepted) {
            ProvinceEntity entity = byNormName.get(m.normalizedProvinceName());
            if (entity != null && seenIds.add(entity.getId())) {
                ordered.add(entity);
            }
        }
        return ordered;
    }

    public static Optional<ProvinceEntity> findBestProvince(String input, List<ProvinceEntity> provinces) {
        List<ProvinceEntity> mentioned = findMentionedProvincesOrdered(input, provinces);
        if (!mentioned.isEmpty()) {
            return Optional.of(mentioned.get(0));
        }
        String norm = normalize(input);
        if (norm.isBlank()) return Optional.empty();
        return provinces.stream()
                .filter(p -> {
                    String pn = normalize(p.getName());
                    return pn.equals(norm) || pn.contains(norm) || norm.contains(pn);
                })
                .findFirst();
    }

    private static List<MatchSpan> collectMatches(
            String scanText,
            List<ProvinceEntity> provinces,
            Map<String, ProvinceEntity> byNormName) {
        List<MatchSpan> spans = new ArrayList<>();

        // Exact matches against configured aliases (all 63 provinces + cities/towns/abbreviations)
        for (AliasEntry entry : SORTED_ALIASES) {
            if (!byNormName.containsKey(entry.normalizedProvinceName())) continue;
            Pattern p = Pattern.compile("(?<![a-z0-9])" + Pattern.quote(entry.phrase()) + "(?![a-z0-9])");
            Matcher m = p.matcher(scanText);
            while (m.find()) {
                spans.add(new MatchSpan(m.start(), m.end(), entry.normalizedProvinceName(), true));
            }
        }

        // Direct fallback for any province entity name not listed explicitly
        for (ProvinceEntity p : provinces) {
            String pn = normalize(p.getName());
            Pattern pat = Pattern.compile("(?<![a-z0-9])" + Pattern.quote(pn) + "(?![a-z0-9])");
            Matcher m = pat.matcher(scanText);
            while (m.find()) {
                spans.add(new MatchSpan(m.start(), m.end(), pn, true));
            }
        }

        // Bounded fuzzy typo matching across multi-word token windows (e.g. "phan thien" -> "phan thiet")
        List<TokenSpan> tokens = tokenize(scanText);
        for (AliasEntry entry : SORTED_ALIASES) {
            if (!entry.allowFuzzy() || !byNormName.containsKey(entry.normalizedProvinceName())) continue;
            String[] aliasWords = entry.phrase().split(" ");
            int k = aliasWords.length;
            if (k < 2 || entry.phrase().length() < 7 || tokens.size() < k) continue;

            for (int i = 0; i <= tokens.size() - k; i++) {
                boolean contiguous = true;
                StringBuilder windowStr = new StringBuilder();
                int totalEditDist = 0;
                for (int j = 0; j < k; j++) {
                    if (j > 0) {
                        int gap = tokens.get(i + j).start() - tokens.get(i + j - 1).end();
                        if (gap > 3) {
                            contiguous = false;
                            break;
                        }
                        windowStr.append(' ');
                    }
                    String tw = tokens.get(i + j).word();
                    windowStr.append(tw);
                    String aw = aliasWords[j];
                    if (!tw.isEmpty() && !aw.isEmpty() && tw.charAt(0) != aw.charAt(0)) {
                        totalEditDist += 5; // Prevent false cross-word matches
                        break;
                    }
                    int d = levenshtein(tw, aw);
                    totalEditDist += d;
                    if (totalEditDist > 1) break;
                }
                if (!contiguous || totalEditDist != 1) continue;
                String joined = windowStr.toString();
                if (FUZZY_STOPWORDS.contains(joined)) continue;
                spans.add(new MatchSpan(
                        tokens.get(i).start(),
                        tokens.get(i + k - 1).end(),
                        entry.normalizedProvinceName(),
                        false
                ));
            }
        }

        return spans;
    }

    private static List<TokenSpan> tokenize(String scanText) {
        List<TokenSpan> tokens = new ArrayList<>();
        Matcher m = WORD_TOKEN_PATTERN.matcher(scanText);
        while (m.find()) {
            tokens.add(new TokenSpan(m.group(), m.start(), m.end()));
        }
        return tokens;
    }

    private static int levenshtein(String a, String b) {
        int m = a.length();
        int n = b.length();
        if (Math.abs(m - n) > 2) return 3;
        int[] prev = new int[n + 1];
        int[] curr = new int[n + 1];
        for (int j = 0; j <= n; j++) prev[j] = j;
        for (int i = 1; i <= m; i++) {
            curr[0] = i;
            for (int j = 1; j <= n; j++) {
                int cost = (a.charAt(i - 1) == b.charAt(j - 1)) ? 0 : 1;
                curr[j] = Math.min(Math.min(curr[j - 1] + 1, prev[j] + 1), prev[j - 1] + cost);
            }
            int[] tmp = prev;
            prev = curr;
            curr = tmp;
        }
        return prev[n];
    }

    private static List<AliasEntry> buildSortedAliases() {
        List<AliasEntry> list = new ArrayList<>();
        for (Map.Entry<String, List<String>> e : ALIASES_BY_PROVINCE.entrySet()) {
            String provKey = e.getKey();
            for (String alias : e.getValue()) {
                String normAlias = normalize(alias);
                if (normAlias.isBlank()) continue;
                boolean allowFuzzy = normAlias.contains(" ") && normAlias.length() >= 7;
                list.add(new AliasEntry(normAlias, provKey, allowFuzzy));
            }
        }
        list.sort(Comparator.comparingInt((AliasEntry a) -> a.phrase().length()).reversed());
        return list;
    }

    private static Map<String, List<String>> buildAliasesByProvince() {
        Map<String, List<String>> m = new LinkedHashMap<>();
        // 9 Thành phố trực thuộc Trung ương (2026)
        m.put("ha noi", List.of("ha noi", "hn", "cau giay", "hoan kiem", "long bien", "ha dong", "thanh xuan", "dong da", "hoang mai", "ba dinh", "quan hai ba trung", "nam tu liem", "bac tu liem", "my dinh", "tay ho", "gia lam", "dong anh", "soc son", "son tay"));
        m.put("hai phong", List.of("hai phong", "hp", "cat ba", "do son", "le chan", "ngo quyen", "thuy nguyen", "hong bang", "hai duong", "chi linh", "kinh mon", "cam giang"));
        m.put("quang ninh", List.of("quang ninh", "ha long", "cam pha", "uong bi", "mong cai", "dong trieu", "van don", "co to"));
        m.put("bac ninh", List.of("bac ninh", "tu son", "thuan thanh", "que vo", "yen phong", "bac giang", "viet yen", "luc ngan"));
        m.put("hue", List.of("thua thien hue", "tp hue", "thanh pho hue", "hue", "phu bai", "huong thuy", "chan may", "lang co"));
        m.put("da nang", List.of("da nang", "dn", "hai chau", "thanh khe", "son tra", "ngu hanh son", "lien chieu", "cam le", "hoa vang", "quang nam", "tam ky", "hoi an", "dien ban", "chu lai", "nui thanh"));
        m.put("tp. ho chi minh", List.of("tp. ho chi minh", "tp ho chi minh", "ho chi minh", "sai gon", "tphcm", "tp hcm", "hcm", "sg", "thu duc", "binh thanh", "tan binh", "go vap", "phu nhuan", "tan phu", "binh tan", "quan 1", "quan 3", "quan 7", "cu chi", "binh duong", "thu dau mot", "di an", "thuan an", "tan uyen", "ben cat", "song than", "ba ria vung tau", "vung tau", "ba ria", "phu my", "con dao"));
        m.put("dong nai", List.of("dong nai", "bien hoa", "long khanh", "long thanh", "nhon trach", "trang bom", "binh phuoc", "dong xoai", "chon thanh", "phuoc long", "binh long"));
        m.put("can tho", List.of("can tho", "tp can tho", "tp ct", "ninh kieu", "cai rang", "binh thuy", "o mon", "hau giang", "vi thanh", "nga bay", "long my", "soc trang", "vinh chau", "nga nam"));

        // 25 Tỉnh (sau Nghị quyết 202/2025/QH15)
        m.put("tuyen quang", List.of("tuyen quang", "son duong", "ham yen", "ha giang", "dong van", "meo vac"));
        m.put("cao bang", List.of("cao bang", "trung khanh"));
        m.put("lai chau", List.of("lai chau", "phong tho", "than uyen"));
        m.put("lao cai", List.of("lao cai", "sa pa", "sapa", "yen bai", "nghia lo", "mu cang chai"));
        m.put("thai nguyen", List.of("thai nguyen", "song cong", "pho yen", "bac kan", "bac can"));
        m.put("dien bien", List.of("dien bien", "dien bien phu", "muong lay"));
        m.put("lang son", List.of("lang son", "dong dang", "huu nghi"));
        m.put("son la", List.of("son la", "moc chau", "mai son"));
        m.put("phu tho", List.of("phu tho", "viet tri", "lam thao", "vinh phuc", "vinh yen", "phuc yen", "tam dao", "hoa binh", "luong son", "mai chau"));
        m.put("hung yen", List.of("hung yen", "my hao", "van giang", "khoai chau", "ecopark", "thai binh", "tien hai", "kien xuong"));
        m.put("ninh binh", List.of("ninh binh", "tam diep", "trang an", "hoa lu", "ha nam", "phu ly", "duy tien", "kim bang", "nam dinh", "giao thuy", "hai hau"));
        m.put("thanh hoa", List.of("thanh hoa", "sam son", "bim son", "nghi son"));
        m.put("nghe an", List.of("nghe an", "tp vinh", "thanh pho vinh", "vinh", "cua lo", "dien chau", "thai hoa"));
        m.put("ha tinh", List.of("ha tinh", "ky anh", "hong linh", "vung ang"));
        m.put("quang tri", List.of("quang tri", "dong ha", "lao bao", "quang binh", "dong hoi", "ba don", "phong nha"));
        m.put("quang ngai", List.of("quang ngai", "dung quat", "duc pho", "ly son", "kon tum", "ngoc hoi", "mang den"));
        m.put("gia lai", List.of("gia lai", "pleiku", "playku", "an khe", "ayun pa", "binh dinh", "quy nhon", "qui nhon", "an nhon", "hoai nhon"));
        m.put("khanh hoa", List.of("khanh hoa", "nha trang", "cam ranh", "ninh hoa", "van phong", "ninh thuan", "phan rang thap cham", "phan rang", "thap cham"));
        m.put("dak lak", List.of("dak lak", "dac lac", "buon ma thuot", "ban me thuot", "buon ho", "bmt", "phu yen", "tuy hoa", "song cau"));
        m.put("lam dong", List.of("lam dong", "da lat", "bao loc", "duc trong", "di linh", "dak nong", "dac nong", "gia nghia", "cu jut", "binh thuan", "phan thiet", "mui ne", "la gi", "tuy phong", "ham thuan"));
        m.put("tay ninh", List.of("tay ninh", "trang bang", "hoa thanh", "moc bai", "long an", "tan an", "duc hoa", "ben luc", "can giuoc"));
        m.put("dong thap", List.of("dong thap", "cao lanh", "sa dec", "hong ngu", "tien giang", "my tho", "go cong", "cai lay"));
        m.put("vinh long", List.of("vinh long", "binh minh", "long ho", "ben tre", "mo cay", "ba tri", "tra vinh", "duyen hai"));
        m.put("an giang", List.of("an giang", "long xuyen", "chau doc", "tinh bien", "kien giang", "rach gia", "phu quoc", "ha tien"));
        m.put("ca mau", List.of("ca mau", "nam can", "dat mui", "bac lieu", "gia rai"));
        return m;
    }
}
