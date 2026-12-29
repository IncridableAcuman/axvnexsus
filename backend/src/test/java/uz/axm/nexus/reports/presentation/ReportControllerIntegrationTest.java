package uz.axm.nexus.reports.presentation;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.annotation.Transactional;
import uz.axm.nexus.assessments.domain.Assessment;
import uz.axm.nexus.assessments.infrastructure.AssessmentRepository;
import uz.axm.nexus.classrooms.domain.StudyGroup;
import uz.axm.nexus.mentors.domain.Mentor;
import uz.axm.nexus.support.TestActors;
import uz.axm.nexus.users.domain.Student;
import uz.axm.nexus.users.domain.User;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ReportControllerIntegrationTest {

    private static final String BASE = "/api/reports";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TestActors actors;

    @Autowired
    private AssessmentRepository assessmentRepository;

    private Mentor mentorA;
    private Mentor mentorB;
    private StudyGroup groupA;
    private StudyGroup groupB;
    private Student studentA;
    private Student studentB;
    private String mentorAToken;
    private String studentAToken;
    private String adminToken;
    private String observerToken;

    @BeforeEach
    void setUp() {
        User mentorAUser = actors.user("MENTOR");
        mentorA = actors.mentor(mentorAUser);
        mentorAToken = actors.token(mentorAUser);
        groupA = actors.group(mentorA);

        mentorB = actors.mentor(actors.user("MENTOR"));
        groupB = actors.group(mentorB);

        User studentAUser = actors.user("STUDENT");
        studentA = actors.student(studentAUser, groupA, mentorA);
        studentAToken = actors.token(studentAUser);
        studentB = actors.student(actors.user("STUDENT"), groupB, mentorB);

        adminToken = actors.tokenFor("ADMIN");
        observerToken = actors.tokenFor("OBSERVER");
    }

    private ResultActions getAs(String url, String token) throws Exception {
        return token == null ? mockMvc.perform(get(url)) : mockMvc.perform(get(url).header("Authorization", token));
    }

    private void expectPdf(ResultActions actions) throws Exception {
        byte[] body = actions.andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string("Content-Disposition", containsString("attachment")))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(body, 0, 4)).isEqualTo("%PDF");
    }

    // ------------------------------------------------------------------ student report

    @Test
    @DisplayName("Talaba hisoboti: anonim 401, o'zi 200, boshqa talaba 403")
    void studentReportOwnership() throws Exception {
        getAs(BASE + "/student/" + studentA.getId() + "/pdf", null).andExpect(status().isUnauthorized());
        expectPdf(getAs(BASE + "/student/" + studentA.getId() + "/pdf", studentAToken));
        getAs(BASE + "/student/" + studentB.getId() + "/pdf", studentAToken).andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Talaba hisoboti: mentor o'z o'quvchisini ko'radi, begonasini emas; admin uchun noma'lum talaba 404")
    void studentReportMentorScopeAndNotFound() throws Exception {
        expectPdf(getAs(BASE + "/student/" + studentA.getId() + "/pdf?from=2025-01-01&to=2030-01-01", mentorAToken));
        getAs(BASE + "/student/" + studentB.getId() + "/pdf", mentorAToken).andExpect(status().isForbidden());
        getAs(BASE + "/student/987654/pdf", adminToken).andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Noto'g'ri sana formati 400 (500 emas)")
    void invalidDateParamIs400() throws Exception {
        getAs(BASE + "/student/" + studentA.getId() + "/pdf?from=kecha", adminToken).andExpect(status().isBadRequest());
        getAs(BASE + "/student/abc/pdf", adminToken).andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------------------ group-level reports

    @Test
    @DisplayName("Guruh hisobotlari: talaba 403, o'z guruhi mentori 200, begona guruh 403, noma'lum guruh 404")
    void groupReportsAuthorization() throws Exception {
        for (String kind : new String[]{"group", "attendance", "lesson-completion"}) {
            getAs(BASE + "/" + kind + "/" + groupA.getId() + "/pdf", studentAToken).andExpect(status().isForbidden());
            expectPdf(getAs(BASE + "/" + kind + "/" + groupA.getId() + "/pdf", mentorAToken));
            getAs(BASE + "/" + kind + "/" + groupB.getId() + "/pdf", mentorAToken).andExpect(status().isForbidden());
            getAs(BASE + "/" + kind + "/987654/pdf", adminToken).andExpect(status().isNotFound());
        }
    }

    // ------------------------------------------------------------------ assessment report

    @Test
    @DisplayName("Test hisoboti: admin 200, noma'lum test 404, talaba 403")
    void assessmentReport() throws Exception {
        Assessment assessment = assessmentRepository.save(Assessment.builder()
                .title("JS test")
                .subject("Web Full-Stack")
                .gradeLevel("8-sinf")
                .assessmentType("QUIZ")
                .passingScore(60)
                .durationMinutes(30)
                .totalPoints(100)
                .maxAttempts(3)
                .isPublished(true)
                .build());

        expectPdf(getAs(BASE + "/assessment/" + assessment.getId() + "/pdf", adminToken));
        getAs(BASE + "/assessment/987654/pdf", adminToken).andExpect(status().isNotFound());
        getAs(BASE + "/assessment/" + assessment.getId() + "/pdf", studentAToken).andExpect(status().isForbidden());
    }

    // ------------------------------------------------------------------ mentor report

    @Test
    @DisplayName("Mentor hisoboti: o'zi 200, boshqa mentor 403, kuzatuvchi (OBSERVER) 200, admin uchun noma'lum mentor 404")
    void mentorReport() throws Exception {
        expectPdf(getAs(BASE + "/mentor/" + mentorA.getId() + "/pdf", mentorAToken));
        getAs(BASE + "/mentor/" + mentorB.getId() + "/pdf", mentorAToken).andExpect(status().isForbidden());
        expectPdf(getAs(BASE + "/mentor/" + mentorB.getId() + "/pdf", observerToken));
        getAs(BASE + "/mentor/987654/pdf", adminToken).andExpect(status().isNotFound());
        getAs(BASE + "/mentor/" + mentorA.getId() + "/pdf", studentAToken).andExpect(status().isForbidden());
    }

    // ------------------------------------------------------------------ institution-level reports

    @Test
    @DisplayName("Fanlar va o'quv davri hisobotlari: kuzatuvchi/admin/mentor 200, talaba 403 (reports.read bo'lsa ham)")
    void institutionReports() throws Exception {
        expectPdf(getAs(BASE + "/subjects/pdf", observerToken));
        // MENTOR rolida 'reports.read' ruxsati bor (matritsa), shuning uchun mentor ham ko'ra oladi
        expectPdf(getAs(BASE + "/subjects/pdf", mentorAToken));
        getAs(BASE + "/subjects/pdf", studentAToken).andExpect(status().isForbidden());

        expectPdf(getAs(BASE + "/academic-period/1/pdf", adminToken));
        getAs(BASE + "/academic-period/1/pdf", studentAToken).andExpect(status().isForbidden());
    }
}
