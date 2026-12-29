package uz.axm.nexus.identity.infrastructure;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import uz.axm.nexus.access.domain.Permission;
import uz.axm.nexus.access.domain.Role;
import uz.axm.nexus.users.domain.User;
import uz.axm.nexus.users.infrastructure.UserRepository;

import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CustomUserDetailsServiceTest {

    @Mock
    private UserRepository userRepository;

    @InjectMocks
    private CustomUserDetailsService service;

    @Test
    @DisplayName("Rollar ROLE_ prefiksli va prefikssiz, ruxsatlar esa alohida authority sifatida yuklanadi")
    void loadsRolesAndPermissions() {
        Permission perm = Permission.builder().name("lessons.read").build();
        Role role = Role.builder().name("MENTOR").permissions(Set.of(perm)).build();
        User user = User.builder().username("mentor1").password("hash").role("ROLE_MENTOR")
                .roles(Set.of(role)).enabled(true).build();
        when(userRepository.findByUsernameIgnoreCaseOrEmailIgnoreCase("mentor1", "mentor1")).thenReturn(Optional.of(user));

        UserDetails details = service.loadUserByUsername("mentor1");

        assertThat(details.getUsername()).isEqualTo("mentor1");
        assertThat(details.getPassword()).isEqualTo("hash");
        assertThat(details.isEnabled()).isTrue();
        assertThat(details.getAuthorities()).extracting(GrantedAuthority::getAuthority)
                .containsExactlyInAnyOrder("ROLE_MENTOR", "MENTOR", "lessons.read");
    }

    @Test
    @DisplayName("Bloklangan foydalanuvchi enabled=false bilan qaytadi")
    void disabledUser() {
        User user = User.builder().username("x").password("p").role("STUDENT").enabled(false).build();
        when(userRepository.findByUsernameIgnoreCaseOrEmailIgnoreCase("x@axm.uz", "x@axm.uz")).thenReturn(Optional.of(user));

        UserDetails details = service.loadUserByUsername("x@axm.uz");

        assertThat(details.isEnabled()).isFalse();
        assertThat(details.getAuthorities()).extracting(GrantedAuthority::getAuthority)
                .containsExactlyInAnyOrder("ROLE_STUDENT", "STUDENT");
    }

    @Test
    @DisplayName("Mavjud bo'lmagan foydalanuvchi UsernameNotFoundException")
    void unknownUser() {
        when(userRepository.findByUsernameIgnoreCaseOrEmailIgnoreCase("ghost", "ghost")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.loadUserByUsername("ghost"))
                .isInstanceOf(UsernameNotFoundException.class);
    }
}
