package uz.axm.nexus.education.presentation;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class CurriculumControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    @DisplayName("Anonim foydalanuvchi o'quv yo'nalishlarini ko'ra olmaydi (401)")
    void anonymousIsRejected() throws Exception {
        mockMvc.perform(get("/api/curriculum/tracks")).andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "student", roles = "STUDENT")
    @DisplayName("Har qanday autentifikatsiyadan o'tgan foydalanuvchi 4 ta yo'nalishni oladi")
    void authenticatedUserGetsTracks() throws Exception {
        mockMvc.perform(get("/api/curriculum/tracks"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(4)))
                .andExpect(jsonPath("$[0].id").value("cs-foundation-8"))
                .andExpect(jsonPath("$[1].gradeLevel").value("8-sinf"))
                .andExpect(jsonPath("$[3].totalHours").value(80))
                .andExpect(jsonPath("$[2].modules", hasSize(4)));
    }
}
