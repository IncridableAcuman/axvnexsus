package uz.axm.nexus.education.application;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import uz.axm.nexus.education.domain.SubjectTrack;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class EducationServiceTest {

    @Test
    @DisplayName("8-11 sinflar uchun 4 ta yo'nalish, ID lar unikal va har birida modul hamda soat mavjud")
    void tracksAreWellFormed() {
        List<SubjectTrack> tracks = new EducationService().getAllTracks();

        assertThat(tracks).hasSize(4);
        assertThat(tracks).extracting(SubjectTrack::getId).doesNotHaveDuplicates();
        assertThat(tracks).allSatisfy(t -> {
            assertThat(t.getTitle()).isNotBlank();
            assertThat(t.getGradeLevel()).contains("sinf");
            assertThat(t.getTotalHours()).isPositive();
            assertThat(t.getModules()).isNotEmpty();
        });
    }
}
