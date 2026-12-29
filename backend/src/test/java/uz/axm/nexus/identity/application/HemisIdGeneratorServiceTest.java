package uz.axm.nexus.identity.application;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.RepeatedTest;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import uz.axm.nexus.users.domain.Student;
import uz.axm.nexus.users.infrastructure.StudentRepository;
import uz.axm.nexus.users.infrastructure.UserRepository;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class HemisIdGeneratorServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private StudentRepository studentRepository;

    @InjectMocks
    private HemisIdGeneratorService service;

    @Test
    @DisplayName("Mentor ID: 326 prefiksi bilan birinchi bo'sh tartib raqami")
    void mentorIdSkipsTakenSequences() {
        when(userRepository.existsByUsernameIgnoreCase(anyString())).thenReturn(false);
        when(userRepository.existsByUsernameIgnoreCase("32600001")).thenReturn(true);
        when(userRepository.existsByUsernameIgnoreCase("32600002")).thenReturn(true);

        assertThat(service.generateMentorId()).isEqualTo("32600003");
    }

    @Test
    @DisplayName("Talaba ID: 426 prefiksi, user yoki student jadvalida band bo'lgan raqamlar o'tkazib yuboriladi")
    void studentIdSkipsTakenInEitherTable() {
        lenient().when(userRepository.existsByUsernameIgnoreCase(anyString())).thenReturn(false);
        when(userRepository.existsByUsernameIgnoreCase("42600001")).thenReturn(true);
        when(studentRepository.findByStudentIdNumber(anyString())).thenReturn(Optional.empty());
        when(studentRepository.findByStudentIdNumber("42600002")).thenReturn(Optional.of(new Student()));

        String id = service.generateStudentId();

        assertThat(id).isEqualTo("42600003");
        assertThat(id).hasSize(8);
    }

    @RepeatedTest(20)
    @DisplayName("Parol: 8 belgi, katta/kichik harf, raqam va belgi; chalkash belgilar (0,O,1,l,I) yo'q")
    void passwordComplexity() {
        String password = service.generatePassword();
        assertThat(password).hasSize(8);
        assertThat(password).matches(".*[A-Z].*").matches(".*[a-z].*").matches(".*[2-9].*").matches(".*[!@#$*].*");
        assertThat(password).doesNotContain("0", "O", "1", "l", "I");
    }
}
