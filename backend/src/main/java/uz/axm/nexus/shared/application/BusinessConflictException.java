package uz.axm.nexus.shared.application;

/**
 * Domen holatiga zid amal (masalan, ruxsat etilmagan status o'tishi yoki yakunlangan urinishni qayta topshirish).
 * IllegalStateException dan meros oladi (mavjud chaqiruvchilar bilan moslik uchun) va HTTP 409 ga xaritalanadi.
 */
public class BusinessConflictException extends IllegalStateException {
    public BusinessConflictException(String message) {
        super(message);
    }
}
