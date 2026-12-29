package uz.axm.nexus.assignments.presentation;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import uz.axm.nexus.assignments.domain.Assignment;
import uz.axm.nexus.assignments.domain.AssignmentSubmission;
import uz.axm.nexus.assignments.infrastructure.AssignmentRepository;
import uz.axm.nexus.assignments.infrastructure.AssignmentSubmissionRepository;
import uz.axm.nexus.classrooms.domain.StudyGroup;
import uz.axm.nexus.mentors.domain.Mentor;
import uz.axm.nexus.support.TestActors;
import uz.axm.nexus.users.domain.Student;
import uz.axm.nexus.users.domain.User;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AssignmentControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TestActors actors;

    @Autowired
    private AssignmentRepository assignmentRepository;

    @Autowired
    private AssignmentSubmissionRepository submissionRepository;

    private Mentor mentorA;
    private String mentorAToken;
    private String mentorBToken;
    private Mentor mentorB;
    private Student studentA;
    private String studentAToken;
    private String studentBToken;
    private String adminToken;
    private Assignment assignment;

    @BeforeEach
    void setUp() {
        User mentorAUser = actors.user("MENTOR");
        mentorA = actors.mentor(mentorAUser);
        mentorAToken = actors.token(mentorAUser);
        StudyGroup groupA = actors.group(mentorA);

        User mentorBUser = actors.user("MENTOR");
        mentorB = actors.mentor(mentorBUser);
        mentorBToken = actors.token(mentorBUser);
        StudyGroup groupB = actors.group(mentorB);

        User studentAUser = actors.user("STUDENT");
        studentA = actors.student(studentAUser, groupA, mentorA);
        studentAToken = actors.token(studentAUser);

        User studentBUser = actors.user("STUDENT");
        actors.student(studentBUser, groupB, mentorB);
        studentBToken = actors.token(studentBUser);

        adminToken = actors.tokenFor("ADMIN");

        assignment = assignmentRepository.save(Assignment.builder()
                .title("Landing page")
                .subject("Web Full-Stack")
                .groupId(groupA.getId())
                .mentorId(mentorA.getId())
                .maxPoints(50)
                .deadline(LocalDateTime.now().plusDays(5))
                .build());
    }

    private AssignmentSubmission pendingSubmissionOfStudentA() {
        return submissionRepository.save(AssignmentSubmission.builder()
                .assignmentId(assignment.getId())
                .studentId(studentA.getId())
                .submissionText("javob")
                .status("PENDING")
                .build());
    }

    private String json(Object o) throws Exception {
        return objectMapper.writeValueAsString(o);
    }

    // ------------------------------------------------------------------ list / details / create

    @Test
    @DisplayName("Anonim foydalanuvchi topshiriqlar ro'yxatini ko'ra olmaydi (401)")
    void anonymousCannotListAssignments() throws Exception {
        mockMvc.perform(get("/api/assignments")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Talaba topshiriqlarni guruh bo'yicha ko'ra oladi, mavjud bo'lmagan topshiriq 404")
    void studentCanListAndUnknownIs404() throws Exception {
        mockMvc.perform(get("/api/assignments").param("groupId", String.valueOf(assignment.getGroupId()))
                        .header("Authorization", studentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("Landing page"));

        mockMvc.perform(get("/api/assignments/" + assignment.getId()).header("Authorization", studentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.maxPoints").value(50));

        mockMvc.perform(get("/api/assignments/987654").header("Authorization", studentAToken))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Talaba topshiriq yarata olmaydi (403), mentor yarata oladi (201), validatsiya 400")
    void createAssignmentAuthorizationAndValidation() throws Exception {
        Map<String, Object> body = Map.of("title", "Yangi vazifa", "subject", "Python");

        mockMvc.perform(post("/api/assignments").header("Authorization", studentAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(body)))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/assignments").header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.maxPoints").value(100));

        mockMvc.perform(post("/api/assignments").header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("title", "Fansiz"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/assignments").header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest());
    }

    // ------------------------------------------------------------------ submit

    @Test
    @DisplayName("BUG-4: admin tomonidan matnli studentId yuborilsa 500 emas 400 qaytadi")
    void submitWithNonNumericStudentIdReturns400() throws Exception {
        mockMvc.perform(post("/api/assignments/" + assignment.getId() + "/submit")
                        .header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("studentId", "abc", "submissionText", "x"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("BUG-4: submissionText matn bo'lmasa 400 qaytadi")
    void submitWithNonStringTextReturns400() throws Exception {
        mockMvc.perform(post("/api/assignments/" + assignment.getId() + "/submit")
                        .header("Authorization", studentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("submissionText", 12345))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Admin raqamli satr ko'rinishidagi studentId bilan topshira oladi")
    void adminCanSubmitOnBehalfOfStudent() throws Exception {
        mockMvc.perform(post("/api/assignments/" + assignment.getId() + "/submit")
                        .header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("studentId", String.valueOf(studentA.getId()), "submissionText", "x"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.studentId").value(studentA.getId()));
    }

    @Test
    @DisplayName("Mavjud bo'lmagan topshiriqqa javob yuborish 404")
    void submitToUnknownAssignmentReturns404() throws Exception {
        mockMvc.perform(post("/api/assignments/987654/submit")
                        .header("Authorization", studentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("submissionText", "x"))))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("BUG-3: baholangan ishni qayta yuborish 409 qaytaradi va bahoni o'zgartirmaydi")
    void resubmitGradedWorkReturns409() throws Exception {
        AssignmentSubmission graded = pendingSubmissionOfStudentA();
        graded.setStatus("GRADED");
        graded.setScore(40);
        submissionRepository.save(graded);

        mockMvc.perform(post("/api/assignments/" + assignment.getId() + "/submit")
                        .header("Authorization", studentAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("submissionText", "qayta"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.success").value(false));

        AssignmentSubmission reloaded = submissionRepository.findById(graded.getId()).orElseThrow();
        assertThat(reloaded.getStatus()).isEqualTo("GRADED");
        assertThat(reloaded.getScore()).isEqualTo(40);
    }

    // ------------------------------------------------------------------ grade

    @Test
    @DisplayName("BUG-1: mentorId body dan olinmaydi — baholovchi JWT dagi mentor bo'ladi")
    void graderIsDerivedFromAuthenticatedMentor() throws Exception {
        AssignmentSubmission submission = pendingSubmissionOfStudentA();

        Map<String, Object> body = new HashMap<>();
        body.put("mentorId", mentorB.getId()); // soxta mentorId
        body.put("score", 45);
        body.put("feedback", "Zo'r");

        mockMvc.perform(post("/api/assignments/submissions/" + submission.getId() + "/grade")
                        .header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("GRADED"))
                .andExpect(jsonPath("$.score").value(45))
                .andExpect(jsonPath("$.gradedByMentorId").value(mentorA.getId()));
    }

    @Test
    @DisplayName("BUG-1: begona mentor boshqa guruh o'quvchisining ishini baholay olmaydi (403)")
    void foreignMentorCannotGrade() throws Exception {
        AssignmentSubmission submission = pendingSubmissionOfStudentA();

        mockMvc.perform(post("/api/assignments/submissions/" + submission.getId() + "/grade")
                        .header("Authorization", mentorBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("score", 30))))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("BUG-1: score yo'q yoki noto'g'ri bo'lsa 500 emas 400")
    void missingOrInvalidScoreReturns400() throws Exception {
        AssignmentSubmission submission = pendingSubmissionOfStudentA();
        String url = "/api/assignments/submissions/" + submission.getId() + "/grade";

        mockMvc.perform(post(url).header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("feedback", "ball yo'q"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post(url).header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("score", "a'lo"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post(url).header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("score", 12.5))))
                .andExpect(status().isBadRequest());

        // BUG-2: maxPoints=50, 60 ball qabul qilinmaydi
        mockMvc.perform(post(url).header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("score", 60))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Mavjud bo'lmagan submission baholansa 404, talaba baholay olmaydi 403, anonim 401")
    void gradeAuthorizationMatrix() throws Exception {
        AssignmentSubmission submission = pendingSubmissionOfStudentA();

        mockMvc.perform(post("/api/assignments/submissions/987654/grade")
                        .header("Authorization", mentorAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("score", 10))))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/assignments/submissions/" + submission.getId() + "/grade")
                        .header("Authorization", studentAToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("score", 10))))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/assignments/submissions/" + submission.getId() + "/grade")
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("score", 10))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Admin (mentor profilisiz) baholay oladi")
    void adminCanGrade() throws Exception {
        AssignmentSubmission submission = pendingSubmissionOfStudentA();

        mockMvc.perform(post("/api/assignments/submissions/" + submission.getId() + "/grade")
                        .header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("score", 20))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.score").value(20));
    }

    // ------------------------------------------------------------------ submissions listing

    @Test
    @DisplayName("Talaba topshiriq bo'yicha barcha ishlarni ko'ra olmaydi (403), mentor ko'radi")
    void submissionsRosterAuthorization() throws Exception {
        pendingSubmissionOfStudentA();

        mockMvc.perform(get("/api/assignments/" + assignment.getId() + "/submissions")
                        .header("Authorization", studentBToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/assignments/" + assignment.getId() + "/submissions")
                        .header("Authorization", mentorAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].studentId").value(studentA.getId()));
    }

    @Test
    @DisplayName("Talaba B talaba A ning ishlarini ko'ra olmaydi, A o'zinikini ko'radi")
    void studentSubmissionOwnership() throws Exception {
        pendingSubmissionOfStudentA();

        mockMvc.perform(get("/api/assignments/students/" + studentA.getId() + "/submissions")
                        .header("Authorization", studentBToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/assignments/students/" + studentA.getId() + "/submissions")
                        .header("Authorization", studentAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].studentId").value(studentA.getId()));
    }
}
