package uz.axm.nexus.shared.presentation;

import java.util.Map;

/**
 * Map ko'rinishidagi JSON so'rov tanasidan qiymatlarni xavfsiz o'qish.
 * Noto'g'ri turdagi qiymatlar ClassCastException (500) o'rniga IllegalArgumentException (400) beradi.
 */
public final class PayloadValues {

    private PayloadValues() {
    }

    public static Long optionalLong(Map<String, ?> payload, String field) {
        if (payload == null) {
            return null;
        }
        Object value = payload.get(field);
        if (value == null) {
            return null;
        }
        if (value instanceof Number n) {
            double d = n.doubleValue();
            if (Double.isNaN(d) || Double.isInfinite(d) || d != Math.floor(d)) {
                throw invalidNumber(field);
            }
            return n.longValue();
        }
        if (value instanceof String str) {
            if (str.isBlank()) {
                return null;
            }
            try {
                return Long.parseLong(str.trim());
            } catch (NumberFormatException e) {
                throw invalidNumber(field);
            }
        }
        throw invalidNumber(field);
    }

    public static Long requiredLong(Map<String, ?> payload, String field) {
        Long value = optionalLong(payload, field);
        if (value == null) {
            throw new IllegalArgumentException("'" + field + "' maydoni kiritilishi shart");
        }
        return value;
    }

    public static Integer optionalInt(Map<String, ?> payload, String field) {
        Long value = optionalLong(payload, field);
        if (value == null) {
            return null;
        }
        if (value < Integer.MIN_VALUE || value > Integer.MAX_VALUE) {
            throw invalidNumber(field);
        }
        return value.intValue();
    }

    public static Integer requiredInt(Map<String, ?> payload, String field) {
        Integer value = optionalInt(payload, field);
        if (value == null) {
            throw new IllegalArgumentException("'" + field + "' maydoni kiritilishi shart");
        }
        return value;
    }

    public static String optionalString(Map<String, ?> payload, String field) {
        if (payload == null) {
            return null;
        }
        Object value = payload.get(field);
        if (value == null) {
            return null;
        }
        if (value instanceof String str) {
            return str;
        }
        throw new IllegalArgumentException("'" + field + "' maydoni matn bo'lishi kerak");
    }

    private static IllegalArgumentException invalidNumber(String field) {
        return new IllegalArgumentException("'" + field + "' maydoni butun son bo'lishi kerak");
    }
}
