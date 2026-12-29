package uz.axm.nexus.classrooms.application;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import uz.axm.nexus.classrooms.domain.StudyGroup;
import uz.axm.nexus.classrooms.infrastructure.StudyGroupRepository;
import uz.axm.nexus.mentors.domain.Mentor;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class StudyGroupServiceTest {

    @Mock
    private StudyGroupRepository repository;

    @InjectMocks
    private StudyGroupService service;

    @Test
    @DisplayName("findByCode bo'sh/null kod uchun bazaga murojaat qilmaydi va kodni trim qiladi")
    void findByCode() {
        assertThat(service.findByCode(null)).isEmpty();
        assertThat(service.findByCode("  ")).isEmpty();
        verifyNoInteractions(repository);

        StudyGroup g = StudyGroup.builder().groupCode("WEB-1").build();
        when(repository.findByGroupCodeIgnoreCase("WEB-1")).thenReturn(Optional.of(g));
        assertThat(service.findByCode(" WEB-1 ")).contains(g);
    }

    @Test
    @DisplayName("getOrCreate: yangi guruh standart qiymatlar bilan yaratiladi")
    void createsWithDefaults() {
        when(repository.findByGroupCodeIgnoreCase("NEW-1")).thenReturn(Optional.empty());
        when(repository.save(any(StudyGroup.class))).thenAnswer(i -> i.getArgument(0));

        StudyGroup g = service.getOrCreate(" NEW-1 ", null, null, null, null, "Du,Chor", "14:00", null);

        assertThat(g.getGroupCode()).isEqualTo("NEW-1");
        assertThat(g.getGradeLevel()).isEqualTo("8-sinf");
        assertThat(g.getRoom()).isEqualTo("IT Lab 1");
        assertThat(g.getStudentCount()).isZero();
        assertThat(g.getScheduleDays()).isEqualTo("Du,Chor");
    }

    @Test
    @DisplayName("getOrCreate: mavjud guruh faqat null bo'lmagan maydonlar bilan yangilanadi")
    void updatesExistingOnlyWithProvidedFields() {
        StudyGroup existing = StudyGroup.builder().groupCode("WEB-1").gradeLevel("9-sinf").room("Lab 2").build();
        Mentor mentor = Mentor.builder().fullName("M").build();
        when(repository.findByGroupCodeIgnoreCase("WEB-1")).thenReturn(Optional.of(existing));
        when(repository.save(any(StudyGroup.class))).thenAnswer(i -> i.getArgument(0));

        StudyGroup g = service.getOrCreate("WEB-1", null, "Python", mentor, null, null, null, null);

        assertThat(g).isSameAs(existing);
        assertThat(g.getGradeLevel()).isEqualTo("9-sinf");
        assertThat(g.getRoom()).isEqualTo("Lab 2");
        assertThat(g.getSubject()).isEqualTo("Python");
        assertThat(g.getMentor()).isSameAs(mentor);
    }

    @Test
    @DisplayName("Kod berilmasa avtomatik GURUH- kodi generatsiya qilinadi")
    void generatesCodeWhenMissing() {
        when(repository.findByGroupCodeIgnoreCase(any())).thenReturn(Optional.empty());
        when(repository.save(any(StudyGroup.class))).thenAnswer(i -> i.getArgument(0));

        assertThat(service.getOrCreate(null, null, null, null, null, null, null, null).getGroupCode()).startsWith("GURUH-");
    }

    @Test
    @DisplayName("updateStudentCount mavjud bo'lmagan guruhda jim o'tadi")
    void updateStudentCount() {
        StudyGroup g = StudyGroup.builder().groupCode("A").build();
        when(repository.findById(1L)).thenReturn(Optional.of(g));
        when(repository.findById(2L)).thenReturn(Optional.empty());

        service.updateStudentCount(1L, 12);
        service.updateStudentCount(2L, 5);

        assertThat(g.getStudentCount()).isEqualTo(12);
        verify(repository, times(1)).save(g);
    }
}
