package uz.axm.nexus.mentors.presentation;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import uz.axm.nexus.mentors.domain.Mentor;
import uz.axm.nexus.mentors.domain.MentorProfile;
import uz.axm.nexus.mentors.infrastructure.MentorProfileRepository;
import uz.axm.nexus.support.TestActors;
import uz.axm.nexus.users.domain.User;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Frontend MentorEditProfileModal PUT /api/mentors/{mentorId}/profile uchun mentorId ni profil javobidan oladi
 * (aks holda profile.id ga — noto'g'ri ID ga — tushib qoladi). Profil javoblari doimo mentorId ni o'z ichiga olishi kerak.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class MentorProfileMentorIdIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private TestActors actors;

    @Autowired
    private MentorProfileRepository mentorProfileRepository;

    @Test
    @DisplayName("Avtomatik yaratilgan profil mentorId va user bog'lanishi bilan qaytadi, /me/profile ham uni topadi")
    void defaultProfileIncludesMentorIdAndIsResolvableViaMe() throws Exception {
        User mentorUser = actors.user("MENTOR");
        Mentor mentor = actors.mentor(mentorUser);
        String token = actors.token(mentorUser);

        mockMvc.perform(get("/api/mentors/" + mentor.getId() + "/profile").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mentorId").value(mentor.getId()));

        mockMvc.perform(get("/api/mentors/me/profile").header("Authorization", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.mentorId").value(mentor.getId()));
    }

    @Test
    @DisplayName("Profilga user bog'lanmagan (eski ma'lumot) bo'lsa ham /me/profile mentor orqali topadi va mentorId qaytaradi")
    void legacyProfileWithoutUserLinkIsResolvedViaMentor() throws Exception {
        User mentorUser = actors.user("MENTOR");
        Mentor mentor = actors.mentor(mentorUser);
        MentorProfile profile = mentorProfileRepository.save(MentorProfile.builder()
                .mentor(mentor)
                .displayName(mentor.getFullName())
                .publicationStatus("PUBLISHED")
                .isContactPublic(false)
                .build());

        mockMvc.perform(get("/api/mentors/me/profile").header("Authorization", actors.token(mentorUser)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(profile.getId()))
                .andExpect(jsonPath("$.data.mentorId").value(mentor.getId()));
    }
}
