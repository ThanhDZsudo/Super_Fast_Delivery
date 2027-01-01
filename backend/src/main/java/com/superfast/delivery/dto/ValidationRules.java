package com.superfast.delivery.dto;

public final class ValidationRules {
    private ValidationRules() {}

    public static final String PASSWORD_REGEX =
            "^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^A-Za-z0-9\\s])\\S{8,72}$";

    public static final String PASSWORD_MESSAGE =
            "Mật khẩu phải dài 8–72 ký tự, không chứa khoảng trắng, gồm chữ in hoa, chữ thường, chữ số và ký tự đặc biệt";

    public static final String VN_PHONE_REGEX = "^0\\d{9}$";

    public static final String VN_PHONE_MESSAGE =
            "Số điện thoại phải gồm đúng 10 chữ số bắt đầu bằng 0";

    public static final String PLATE_REGEX = "^[0-9]{2}[A-Z0-9]{1,2}-[0-9]{3,5}(\\.[0-9]{2})?$";
}
