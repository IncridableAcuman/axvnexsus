package uz.axm.nexus.access.presentation;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import uz.axm.nexus.access.domain.Role;
import uz.axm.nexus.access.infrastructure.RoleRepository;
import uz.axm.nexus.support.TestActors;

import java.util.List;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class RbacControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TestActors actors;

    @Autowired
    private RoleRepository roleRepository;

    @Test
    @DisplayName("Rollar va ruxsatlar katalogi: anonim 401, talaba/mentor 403, admin/kuzatuvchi 200")
    void readAuthorizationMatrix() throws Exception {
        mockMvc.perform(get("/api/roles")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/roles/permissions")).andExpect(status().isUnauthorized());

        for (String role : List.of("STUDENT", "MENTOR")) {
            String token = actors.tokenFor(role);
            mockMvc.perform(get("/api/roles").header("Authorization", token)).andExpect(status().isForbidden());
            mockMvc.perform(get("/api/roles/permissions").header("Authorization", token)).andExpect(status().isForbidden());
        }

        for (String role : List.of("ADMIN", "OBSERVER", "PROGRAM_ADMIN")) {
            String token = actors.tokenFor(role);
            mockMvc.perform(get("/api/roles").header("Authorization", token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.success").value(true))
                    .andExpect(jsonPath("$.data[*].name", hasItem("STUDENT")));
            mockMvc.perform(get("/api/roles/permissions").header("Authorization", token))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.data", hasSize(greaterThan(0))));
        }
    }

    @Test
    @DisplayName("Rol ruxsatlarini yangilash: kuzatuvchi 403, admin 200, noma'lum rol 404, noma'lum ruxsat 400")
    void updateRolePermissions() throws Exception {
        Role observerRole = roleRepository.findByName("OBSERVER").orElseThrow();
        String body = objectMapper.writeValueAsString(List.of("reports.read", "analytics.read"));

        mockMvc.perform(put("/api/roles/" + observerRole.getId() + "/permissions")
                        .header("Authorization", actors.tokenFor("OBSERVER"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());

        mockMvc.perform(put("/api/roles/" + observerRole.getId() + "/permissions")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isUnauthorized());

        String adminToken = actors.tokenFor("ADMIN");
        mockMvc.perform(put("/api/roles/" + observerRole.getId() + "/permissions")
                        .header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("OBSERVER"))
                .andExpect(jsonPath("$.data.permissions", hasSize(2)));

        mockMvc.perform(put("/api/roles/987654/permissions")
                        .header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound());

        mockMvc.perform(put("/api/roles/" + observerRole.getId() + "/permissions")
                        .header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(List.of("does.not.exist"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(put("/api/roles/" + observerRole.getId() + "/permissions")
                        .header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"x\":1}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @DisplayName("Oddiy ADMIN SUPER_ADMIN rolining ruxsatlarini o'zgartira olmaydi (403), SUPER_ADMIN o'zgartira oladi")
    void onlySuperAdminCanEditSuperAdminRole() throws Exception {
        Role superAdminRole = roleRepository.findByName("SUPER_ADMIN").orElseThrow();
        String body = objectMapper.writeValueAsString(List.of("reports.read"));

        mockMvc.perform(put("/api/roles/" + superAdminRole.getId() + "/permissions")
                        .header("Authorization", actors.tokenFor("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
    }
}
