package uz.axm.nexus.resources.presentation;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import uz.axm.nexus.resources.domain.LearningResource;
import uz.axm.nexus.resources.infrastructure.LearningResourceRepository;
import uz.axm.nexus.support.TestActors;

import java.util.HashMap;
import java.util.Map;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class ResourceControllerIntegrationTest {

    private static final String BASE = "/api/resources";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TestActors actors;

    @Autowired
    private LearningResourceRepository resourceRepository;

    private String mentorToken;
    private String studentToken;
    private String adminToken;

    @BeforeEach
    void setUp() {
        mentorToken = actors.tokenFor("MENTOR");
        studentToken = actors.tokenFor("STUDENT");
        adminToken = actors.tokenFor("ADMIN");
    }

    private String json(Object o) throws Exception {
        return objectMapper.writeValueAsString(o);
    }

    private LearningResource linkResource() {
        return resourceRepository.save(LearningResource.builder()
                .title("MDN HTML")
                .resourceType("LINK")
                .externalUrl("https://developer.mozilla.org")
                .subject("Web Full-Stack")
                .gradeLevel("8-sinf")
                .lessonId(4242L)
                .publicationStatus("PUBLISHED")
                .isPublic(true)
                .downloadCount(0)
                .build());
    }

    @Test
    @DisplayName("Anonim foydalanuvchi resurslarni ko'ra olmaydi (401)")
    void anonymousIsRejected() throws Exception {
        mockMvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mockMvc.perform(post(BASE + "/link").contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("externalUrl", "https://a.uz"))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Talaba qidiradi, ID va dars bo'yicha oladi; mavjud bo'lmagan resurs 404")
    void studentCanReadAndUnknownIs404() throws Exception {
        LearningResource res = linkResource();

        mockMvc.perform(get(BASE).param("query", "MDN").param("type", "link").header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id == " + res.getId() + ")]").exists());

        mockMvc.perform(get(BASE + "/" + res.getId()).header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.externalUrl").value("https://developer.mozilla.org"));

        mockMvc.perform(get(BASE + "/by-lesson/4242").header("Authorization", studentToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(res.getId()));

        mockMvc.perform(get(BASE + "/987654").header("Authorization", studentToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(get(BASE + "/987654/download").header("Authorization", studentToken))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete(BASE + "/987654").header("Authorization", adminToken))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("Havolani yuklab olish (fayl emas) 409 qaytaradi")
    void downloadingLinkIsConflict() throws Exception {
        LearningResource res = linkResource();
        mockMvc.perform(get(BASE + "/" + res.getId() + "/download").header("Authorization", studentToken))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Talaba havola qo'sha olmaydi va o'chira olmaydi (403)")
    void studentCannotWrite() throws Exception {
        LearningResource res = linkResource();
        mockMvc.perform(post(BASE + "/link").header("Authorization", studentToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("externalUrl", "https://a.uz"))))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete(BASE + "/" + res.getId()).header("Authorization", studentToken))
                .andExpect(status().isForbidden());
        mockMvc.perform(multipart(BASE + "/upload")
                        .file(new MockMultipartFile("file", "a.pdf", "application/pdf", new byte[]{1, 2}))
                        .header("Authorization", studentToken))
                .andExpect(status().isForbidden());
    }

    @Test
    @DisplayName("Mentor havola qo'shadi (201); URL yo'q, xavfli sxema yoki noto'g'ri turdagi lessonId 400")
    void createLinkResource() throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("title", "React docs");
        body.put("externalUrl", "  https://react.dev  ");
        body.put("resourceType", "video");
        body.put("lessonId", 77);

        mockMvc.perform(post(BASE + "/link").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(body)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.externalUrl").value("https://react.dev"))
                .andExpect(jsonPath("$.resourceType").value("VIDEO"))
                .andExpect(jsonPath("$.lessonId").value(77));

        mockMvc.perform(post(BASE + "/link").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("title", "url yo'q"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post(BASE + "/link").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON).content(json(Map.of("externalUrl", "javascript:alert(1)"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post(BASE + "/link").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("externalUrl", "https://a.uz", "lessonId", "birinchi"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post(BASE + "/link").header("Authorization", mentorToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json(Map.of("externalUrl", "https://a.uz", "title", 5))))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Bo'sh fayl yuklash 400, file parametri yo'q 400")
    void uploadValidation() throws Exception {
        mockMvc.perform(multipart(BASE + "/upload")
                        .file(new MockMultipartFile("file", "empty.pdf", "application/pdf", new byte[0]))
                        .header("Authorization", mentorToken))
                .andExpect(status().isBadRequest());

        mockMvc.perform(multipart(BASE + "/upload").param("title", "faylsiz")
                        .header("Authorization", mentorToken))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Fayl yuklash -> yuklab olish -> ko'rish -> o'chirish to'liq sikli; HTML preview inline berilmaydi")
    void uploadDownloadPreviewDelete() throws Exception {
        byte[] content = "<html><script>alert(1)</script></html>".getBytes();
        String response = mockMvc.perform(multipart(BASE + "/upload")
                        .file(new MockMultipartFile("file", "dars \"1\".html", "text/html", content))
                        .param("subject", "Web Full-Stack")
                        .header("Authorization", mentorToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.fileExtension").value("html"))
                .andExpect(jsonPath("$.resourceType").value("DOCUMENT"))
                .andReturn().getResponse().getContentAsString();
        Number id = JsonPath.read(response, "$.id");

        try {
            mockMvc.perform(get(BASE + "/" + id + "/download").header("Authorization", studentToken))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Disposition", containsString("attachment")))
                    .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                    .andExpect(content().bytes(content));

            mockMvc.perform(get(BASE + "/" + id + "/preview").header("Authorization", studentToken))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Disposition", containsString("attachment")))
                    .andExpect(content().contentType(MediaType.APPLICATION_OCTET_STREAM));

            mockMvc.perform(get(BASE + "/" + id).header("Authorization", studentToken))
                    .andExpect(jsonPath("$.downloadCount").value(2));
        } finally {
            mockMvc.perform(delete(BASE + "/" + id).header("Authorization", mentorToken))
                    .andExpect(status().isNoContent());
        }
        mockMvc.perform(get(BASE + "/" + id).header("Authorization", studentToken))
                .andExpect(status().isNotFound());
    }

    @Test
    @DisplayName("PDF preview inline beriladi")
    void pdfPreviewIsInline() throws Exception {
        String response = mockMvc.perform(multipart(BASE + "/upload")
                        .file(new MockMultipartFile("file", "slides.pdf", "application/pdf", new byte[]{37, 80, 68, 70}))
                        .header("Authorization", adminToken))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        Number id = JsonPath.read(response, "$.id");
        try {
            mockMvc.perform(get(BASE + "/" + id + "/preview").header("Authorization", studentToken))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Content-Disposition", containsString("inline")))
                    .andExpect(content().contentType(MediaType.APPLICATION_PDF));
        } finally {
            mockMvc.perform(delete(BASE + "/" + id).header("Authorization", adminToken))
                    .andExpect(status().isNoContent());
        }
    }
}
