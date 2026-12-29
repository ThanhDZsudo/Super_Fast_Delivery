package com.superfast.delivery.service;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Chuẩn hóa việc che/ẩn thông tin định danh cá nhân (PII), tài chính và nội bộ vận hành
 * trước khi trả dữ liệu ra API công khai, AI/MCP hoặc màn hình tóm tắt.
 */
public final class SensitiveDataMasker {

    private static final Pattern PHONE_PATTERN = Pattern.compile("(?<!\\d)(0\\d{8,10}|\\+?84\\d{8,10})(?!\\d)");
    private static final Pattern PLATE_PATTERN = Pattern.compile("\\b\\d{2}[A-Z]{1,2}[- ]?\\d{3,5}(?:\\.\\d{2})?\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern DRIVER_PREFIX_PATTERN = Pattern.compile("(Tài xế\\s+)([^(\\n,.]+)", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
    private static final Pattern EMAIL_PATTERN = Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");

    private SensitiveDataMasker() {
    }

    public static String extractPhoneLast4(String phone) {
        if (phone == null) {
            return "";
        }
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() < 4) {
            return "";
        }
        return digits.substring(digits.length() - 4);
    }

    public static boolean matchesPhoneLast4(String candidateLast4, String... phones) {
        if (candidateLast4 == null) {
            return false;
        }
        String normalized = candidateLast4.trim();
        if (!normalized.matches("^\\d{4}$")) {
            return false;
        }
        if (phones == null) {
            return false;
        }
        for (String p : phones) {
            if (normalized.equals(extractPhoneLast4(p))) {
                return true;
            }
        }
        return false;
    }

    public static String maskPhone(String phone) {
        if (phone == null || phone.isBlank()) {
            return "***";
        }
        String trimmed = phone.trim();
        if (trimmed.length() < 7) {
            return "***";
        }
        return trimmed.substring(0, 3) + "***" + trimmed.substring(trimmed.length() - 4);
    }

    public static String maskEmail(String email) {
        if (email == null || email.isBlank()) {
            return "***";
        }
        String trimmed = email.trim();
        int at = trimmed.indexOf('@');
        if (at <= 0 || at >= trimmed.length() - 1) {
            return "***";
        }
        String local = trimmed.substring(0, at);
        String domain = trimmed.substring(at + 1);
        String maskedLocal = local.length() <= 2
                ? local.charAt(0) + "***"
                : local.substring(0, 2) + "***" + local.charAt(local.length() - 1);
        return maskedLocal + "@" + domain;
    }

    public static String maskName(String name) {
        if (name == null || name.isBlank()) {
            return "Khách hàng ***";
        }
        String[] parts = name.trim().split("\\s+");
        if (parts.length == 1) {
            String w = parts[0];
            return w.length() <= 2 ? w.charAt(0) + "***" : w.substring(0, 2) + "***";
        }
        String first = parts[0];
        String last = parts[parts.length - 1];
        String firstMasked = first.length() <= 2 ? first.charAt(0) + "*" : first.substring(0, 2) + "*";
        return firstMasked + " *** " + last;
    }

    public static String maskAddress(String address, String province) {
        if (address == null || address.isBlank()) {
            return province != null && !province.isBlank() ? "***, " + province : "***";
        }
        String[] segments = address.split(",");
        if (segments.length >= 2) {
            StringBuilder tail = new StringBuilder("***");
            int start = Math.max(1, segments.length - 2);
            for (int i = start; i < segments.length; i++) {
                String seg = segments[i].trim();
                if (!seg.isBlank()) {
                    tail.append(", ").append(seg);
                }
            }
            return tail.toString();
        }
        return province != null && !province.isBlank() ? "***, " + province : "***";
    }

    public static String maskBankAccount(String accountNumber) {
        if (accountNumber == null || accountNumber.isBlank()) {
            return "";
        }
        String clean = accountNumber.trim();
        if (clean.length() <= 4) {
            return "****";
        }
        return "****" + clean.substring(clean.length() - 4);
    }

    public static String maskTaxCode(String taxCode) {
        if (taxCode == null || taxCode.isBlank()) {
            return taxCode;
        }
        String clean = taxCode.trim();
        if (clean.length() <= 5) {
            return "***";
        }
        return clean.substring(0, 3) + "***" + clean.substring(clean.length() - 2);
    }

    public static String maskLicenseNumber(String licenseNumber) {
        if (licenseNumber == null || licenseNumber.isBlank()) {
            return "***";
        }
        String clean = licenseNumber.trim();
        if (clean.length() <= 4) {
            return "***";
        }
        return clean.substring(0, 2) + "***" + clean.substring(clean.length() - 3);
    }

    public static String sanitizePublicText(String text) {
        if (text == null || text.isBlank()) {
            return text;
        }
        String result = text;

        Matcher driverMatcher = DRIVER_PREFIX_PATTERN.matcher(result);
        StringBuffer driverBuf = new StringBuffer();
        while (driverMatcher.find()) {
            driverMatcher.appendReplacement(driverBuf, Matcher.quoteReplacement(driverMatcher.group(1) + "*** "));
        }
        driverMatcher.appendTail(driverBuf);
        result = driverBuf.toString();

        Matcher plateMatcher = PLATE_PATTERN.matcher(result);
        result = plateMatcher.replaceAll(m -> {
            String p = m.group().toUpperCase(Locale.ROOT);
            return p.length() >= 5 ? p.substring(0, 3) + "***" : "***";
        });

        Matcher phoneMatcher = PHONE_PATTERN.matcher(result);
        result = phoneMatcher.replaceAll(m -> maskPhone(m.group()));

        Matcher emailMatcher = EMAIL_PATTERN.matcher(result);
        result = emailMatcher.replaceAll(m -> maskEmail(m.group()));

        return result.replaceAll("\\s{2,}", " ").trim();
    }
}
