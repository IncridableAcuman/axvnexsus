package uz.axm.nexus.lessons.presentation;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jayway.jsonpath.JsonPath;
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
import uz.axm.nexus.classrooms.domain.StudyGroup;
import uz.axm.nexus.lessons.domain.Lesson;
import uz.axm.nexus.lessons.infrastructure.LessonRepository;
import uz.axm.nexus.mentors.domain.Mentor;
import uz.axm.nexus.support.TestActors;
import uz.axm.nexus.users.domain.Student;
import uz.axm.nexus.users.domain.User;

import java.util.HashMap;
import java.util.Map;

import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class LessonControllerIntegrationTest {

    private static final String BASE = "/api/lesson-plans";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TestActors actors;

    @Autowired
    private LessonRepository lessonRepository;

    private String mentorToken;
    private String studentToken;
    private String adminToken;
    private Mentor mentor;
    private StudyGroup group;
    private Student student;

    @BeforeEach
    void setUp() {
        User mentorUser = actors.user("MENTOR");
        mentor = actors.mentor(mentorUser);
        mentorToken = actors.token(mentorUser);
        group = actors.group(mentor);
        User studentUser = actors.user("STUDENT");
        student = actors.student(studentUser, group, mentor);
        studentToken = actors.token(studentUser);
        adminToken = actors.tokenFor("ADMIN");
    }

    private Lesson draft(Long groupId) {
        return lessonRepository.save(Lesson.builder()
                .title("HTML asoslari")
                .subject("Web Full-Stack")
                .gradeLevel("8-sinf")
                .groupId(groupId)
                .mentorId(mentor.getId())
                .status("DRAFT")
                .build());
    }

    private String json(Object o) throws Exception {
        return objectMapper.writeValueAsString(o);
    }

    private Map<String, Object> validLessonBody() {
        Map<String, Object> body = new HashMap<>();
        body.put("title", "CSS Flexbox");
        body.put("subject", "Web Full-Stack");
        body.put("gradeLevel", "8-sinf");
        body.put("groupId", group.getId());
        return body;
    }

    // ------------------------------------------------------------------ authorization matrix

    @Test
    @DisplayName("Anonim so'rovlar 401")
    void anonymousIsRejected() throws Exception {
        mockMvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(BASE + "/templates")).andExpect(status().isUnauthorized());
        mockMvc.perform(post(BASE).contentType(MediaType.APPLICATION_JSON).content(json(validLessonBody())))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Talaba dars rejalarini o'qiy oladi, lekin yarata/tahrirlay/o'chira olmaydi")
    void studentReadOnly() throws Exception {
        Lesson lesson = draft(group.getId());

        mockMvc.perform(get(BASE).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))));
        mockMvc.perform(get(BASE + "/" + lesson.getId()).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("HTML asoslari"));

        mockMvc.perform(post(BASE).header("Authorization", studentToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(validLessonBody())))
                .andExpect(status().isForbidden());
        mockMvc.perform(put(BASE + "/" + lesson.getId()).header("Authorization", studentToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(validLessonBody())))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch(BASE + "/" + lesson.getId() + "/status").header("Authorization", studentToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("status", "REVIEW"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(post(BASE + "/" + lesson.getId() + "/progress").header("Authorization", studentToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("studentId", student.getId()))))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete(BASE + "/" + lesson.getId()).header("Authorization", studentToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Mentor dars o'chira olmaydi (faqat ADMIN/SUPER_ADMIN)")
    void mentorCannotDelete() throws Exception {
        Lesson lesson = draft(group.getId());
        mockMvc.perform(delete(BASE + "/" + lesson.getId()).header("Authorization", mentorToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete(BASE + "/" + lesson.getId()).header("Authorization", adminToken))
                .andExpect(status().isNoContent());
        mockMvc.perform(get(BASE + "/" + lesson.getId()).header("Authorization", adminToken))
                .andExpect(status().isNotFound());
    }

    // ------------------------------------------------------------------ CRUD & lifecycle

    @Test
    @DisplayName("Mentor dars yaratadi (DRAFT, 80 daqiqa), tahrirlaydi, filtrlaydi")
    void createUpdateAndFilter() throws Exception {
        String response = mockMvc.perform(post(BASE).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(validLessonBody())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.durationMinutes").value(80))
                .andReturn().getResponse().getContentAsString();
        Number id = JsonPath.read(response, "$.id");

        Map<String, Object> update = validLessonBody();
        update.put("title", "CSS Grid");
        mockMvc.perform(put(BASE + "/" + id).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(update)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("CSS Grid"));

        mockMvc.perform(get(BASE).param("groupId", String.valueOf(group.getId())).header("Authorization", mentorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title").value("CSS Grid"));

        mockMvc.perform(get(BASE).param("mentorId", "987654").header("Authorization", mentorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(0)));
    }

    @Test
    @DisplayName("Majburiy maydonlarsiz yaratish/tahrirlash 400")
    void validationErrors() throws Exception {
        Map<String, Object> noTitle = validLessonBody();
        noTitle.remove("title");
        mockMvc.perform(post(BASE).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(noTitle)))
                .andExpect(status().isBadRequest());

        Lesson lesson = draft(group.getId());
        Map<String, Object> noGrade = validLessonBody();
        noGrade.remove("gradeLevel");
        mockMvc.perform(put(BASE + "/" + lesson.getId()).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(noGrade)))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Mavjud bo'lmagan darsga murojaat 404")
    void unknownLessonIs404() throws Exception {
        mockMvc.perform(get(BASE + "/987654").header("Authorization", mentorToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(put(BASE + "/987654").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(validLessonBody())))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch(BASE + "/987654/status").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("status", "REVIEW"))))
                .andExpect(status().isNotFound());
        mockMvc.perform(post(BASE + "/987654/clone").header("Authorization", mentorToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(post(BASE + "/987654/progress").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("studentId", student.getId()))))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete(BASE + "/987654").header("Authorization", adminToken))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Status o'tishlari: to'g'ri o'tish 200, taqiqlangan o'tish 409, noto'g'ri/bo'sh status 400")
    void statusTransitions() throws Exception {
        Lesson lesson = draft(group.getId());
        String url = BASE + "/" + lesson.getId() + "/status";

        mockMvc.perform(patch(url).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("status", "published", "reason", "tayyor"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"));

        // PUBLISHED -> DRAFT taqiqlangan
        mockMvc.perform(patch(url).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("status", "DRAFT"))))
                .andExpect(status().isConflict());

        mockMvc.perform(patch(url).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("status", "FOO"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(patch(url).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("reason", "status yo'q"))))
                .andExpect(status().isBadRequest());

        // Chop etilgan darsni o'chirib bo'lmaydi -> 409
        mockMvc.perform(delete(BASE + "/" + lesson.getId()).header("Authorization", adminToken))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Guruhsiz darsni chop etish 409")
    void publishWithoutGroupIsConflict() throws Exception {
        Lesson lesson = draft(null);
        mockMvc.perform(patch(BASE + "/" + lesson.getId() + "/status").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("status", "PUBLISHED"))))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Taqdimot slaydlarini yangilash va reviziyalar ro'yxati")
    void presentationAndRevisions() throws Exception {
        Lesson lesson = draft(group.getId());
        mockMvc.perform(patch(BASE + "/" + lesson.getId() + "/presentation").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("presentationSlides", "# Slayd 1"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.presentationSlides").value("# Slayd 1"));

        lesson.setStatus("PUBLISHED");
        lessonRepository.save(lesson);
        mockMvc.perform(put(BASE + "/" + lesson.getId()).header("Authorization", mentorToken)
                        .param("changedBy", "mentor").param("summary", "Yangilandi")
                        .contentType(MediaType.APPLICATION_JSON).content(json(validLessonBody())))
                .andExpect(status().isOk());

        mockMvc.perform(get(BASE + "/" + lesson.getId() + "/revisions").header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].revisionNumber").value(1))
                .andExpect(jsonPath("$[0].changeSummary").value("Yangilandi"));
    }

    @Test
    @DisplayName("Nusxalash: bo'sh body, raqamli groupId, va noto'g'ri turdagi groupId (400)")
    void cloneLesson() throws Exception {
        Lesson lesson = draft(group.getId());

        mockMvc.perform(post(BASE + "/" + lesson.getId() + "/clone").header("Authorization", mentorToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("HTML asoslari (Nusxa)"))
                .andExpect(jsonPath("$.status").value("DRAFT"));

        mockMvc.perform(post(BASE + "/" + lesson.getId() + "/clone").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("title", "Yangi nusxa", "groupId", group.getId()))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("Yangi nusxa"))
                .andExpect(jsonPath("$.groupId").value(group.getId()));

        mockMvc.perform(post(BASE + "/" + lesson.getId() + "/clone").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("groupId", "abc"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("O'quvchi natijasini qayd qilish: ball 0..100 oralig'iga keltiriladi, noto'g'ri payload 400")
    void recordProgress() throws Exception {
        Lesson lesson = draft(group.getId());
        String url = BASE + "/" + lesson.getId() + "/progress";

        mockMvc.perform(post(url).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("studentId", student.getId(), "status", "completed", "score", 130, "feedback", "Yaxshi"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.score").value(100));

        mockMvc.perform(get(url).header("Authorization", mentorToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].studentId").value(student.getId()));

        // studentId yo'q -> 400 (avval NullPointerException -> 500 edi)
        mockMvc.perform(post(url).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("status", "COMPLETED"))))
                .andExpect(status().isBadRequest());

        // score matn -> 400 (avval ClassCastException -> 500 edi)
        mockMvc.perform(post(url).header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("studentId", student.getId(), "score", "yuz"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Andozalar ro'yxati")
    void templates() throws Exception {
        Lesson template = draft(group.getId());
        template.setIsTemplate(true);
        lessonRepository.save(template);

        mockMvc.perform(get(BASE + "/templates").header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + template.getId() + ")]").exists());
    }
}
