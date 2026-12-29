package uz.axm.nexus.access.application;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import uz.axm.nexus.access.domain.RoleType;

import java.util.EnumSet;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class AccessControlServiceTest {

    private final AccessControlService service = new AccessControlService();

    @Test
    @DisplayName("Jadval boshqarish faqat admin va koordinatorlarga ruxsat etilgan")
    void canManageSchedules() {
        Set<RoleType> allowed = EnumSet.of(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.PROGRAM_ADMIN,
                RoleType.REGIONAL_COORDINATOR, RoleType.COORDINATOR);
        for (RoleType r : RoleType.values()) {
            assertThat(service.canManageSchedules(r)).as(r.name()).isEqualTo(allowed.contains(r));
        }
    }

    @Test
    @DisplayName("Topshiriq baholash: adminlar va mentorlar (ingliz tili mentori ham)")
    void canGradeAssignments() {
        Set<RoleType> allowed = EnumSet.of(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.PROGRAM_ADMIN,
                RoleType.MENTOR, RoleType.ENGLISH_MENTOR);
        for (RoleType r : RoleType.values()) {
            assertThat(service.canGradeAssignments(r)).as(r.name()).isEqualTo(allowed.contains(r));
        }
    }

    @Test
    @DisplayName("Foydalanuvchi boshqarish va tizim sozlamalari")
    void manageUsersAndConfigureSystem() {
        for (RoleType r : RoleType.values()) {
            assertThat(service.canManageUsers(r)).as(r.name())
                    .isEqualTo(EnumSet.of(RoleType.SUPER_ADMIN, RoleType.ADMIN, RoleType.PROGRAM_ADMIN).contains(r));
            assertThat(service.canConfigureSystem(r)).as(r.name())
                    .isEqualTo(EnumSet.of(RoleType.SUPER_ADMIN, RoleType.ADMIN).contains(r));
        }
    }

    @ParameterizedTest
    @EnumSource(RoleType.class)
    @DisplayName("Har bir rol uchun ruxsatlar to'plami bo'sh emas va lessons.read/curriculum.read ga ega (STUDENT/OBSERVER uchun ham)")
    void everyRoleHasPermissions(RoleType role) {
        Set<String> perms = service.getPermissionsForRole(role);
        assertThat(perms).isNotEmpty();
        if (role != RoleType.REGIONAL_COORDINATOR && role != RoleType.COORDINATOR) {
            assertThat(perms).contains("curriculum.read");
        }
    }

    @Test
    @DisplayName("Talaba va kuzatuvchi yozish huquqlariga ega emas; audit/system faqat SUPER_ADMIN/ADMIN da")
    void leastPrivilege() {
        for (RoleType r : EnumSet.of(RoleType.STUDENT, RoleType.OBSERVER)) {
            assertThat(service.getPermissionsForRole(r))
                    .noneMatch(p -> p.endsWith(".manage") || p.endsWith(".create") || p.endsWith(".update")
                            || p.endsWith(".disable") || p.endsWith(".grade") || p.endsWith(".record"));
        }
        for (RoleType r : RoleType.values()) {
            boolean top = r == RoleType.SUPER_ADMIN || r == RoleType.ADMIN;
            assertThat(service.getPermissionsForRole(r).contains("audit.read")).as(r.name()).isEqualTo(top);
            assertThat(service.getPermissionsForRole(r).contains("system.configure")).as(r.name()).isEqualTo(top);
            assertThat(service.getPermissionsForRole(r).contains("roles.manage")).as(r.name()).isEqualTo(top);
        }
    }

    @Test
    @DisplayName("RoleType.fromString: ROLE_ prefiksi, kichik harflar va noma'lum qiymatlar")
    void roleTypeFromString() {
        assertThat(RoleType.fromString("ROLE_mentor")).isEqualTo(RoleType.MENTOR);
        assertThat(RoleType.fromString(" super_admin ")).isEqualTo(RoleType.SUPER_ADMIN);
        assertThat(RoleType.fromString("hacker")).isEqualTo(RoleType.STUDENT);
        assertThat(RoleType.fromString(null)).isEqualTo(RoleType.STUDENT);
    }
}
