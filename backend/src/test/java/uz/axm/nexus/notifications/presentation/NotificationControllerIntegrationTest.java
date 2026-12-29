package uz.axm.nexus.notifications.presentation;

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
import uz.axm.nexus.notifications.domain.Notification;
import uz.axm.nexus.notifications.domain.NotificationType;
import uz.axm.nexus.notifications.infrastructure.NotificationRepository;
import uz.axm.nexus.support.TestActors;
import uz.axm.nexus.users.domain.User;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class NotificationControllerIntegrationTest {

    private static final String BASE = "/api/v1/notifications";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TestActors actors;

    @Autowired
    private NotificationRepository notificationRepository;

    private User userA;
    private String tokenA;
    private String tokenB;
    private Notification notificationOfA;

    @BeforeEach
    void setUp() {
        userA = actors.user("STUDENT");
        tokenA = actors.token(userA);
        tokenB = actors.tokenFor("STUDENT");
        notificationOfA = notificationRepository.save(Notification.builder()
                .recipientUserId(userA.getId())
                .title("Dars ko'chirildi")
                .message("Ertangi dars 15:00 da")
                .type(NotificationType.LESSON_RESCHEDULED.name())
                .read(false)
                .build());
    }

    @Test
    @DisplayName("Anonim 401")
    void anonymous() throws Exception {
        mockMvc.perform(get(BASE)).andExpect(status().isUnauthorized());
        mockMvc.perform(get(BASE + "/unread-count")).andExpect(status().isUnauthorized());
    }

    @Test
    @DisplayName("Foydalanuvchi faqat o'z bildirishnomalarini ko'radi va o'qilgan deb belgilaydi")
    void ownNotificationsOnly() throws Exception {
        mockMvc.perform(get(BASE).header("Authorization", tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].title").value("Dars ko'chirildi"));
        mockMvc.perform(get(BASE + "/unread-count").header("Authorization", tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.unreadCount").value(1));

        // B foydalanuvchi A ning bildirishnomasini ko'rmaydi
        mockMvc.perform(get(BASE + "/unread-count").header("Authorization", tokenB))
                .andExpect(jsonPath("$.data.unreadCount").value(0));

        mockMvc.perform(put(BASE + "/" + notificationOfA.getId() + "/read").header("Authorization", tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.read").value(true));
    }

    @Test
    @DisplayName("Boshqa foydalanuvchining bildirishnomasini o'qish/o'chirish 404 (mavjudligi oshkor qilinmaydi)")
    void cannotTouchOthersNotification() throws Exception {
        mockMvc.perform(put(BASE + "/" + notificationOfA.getId() + "/read").header("Authorization", tokenB))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete(BASE + "/" + notificationOfA.getId()).header("Authorization", tokenB))
                .andExpect(status().isNotFound());
        assertThat(notificationRepository.findById(notificationOfA.getId())).isPresent();

        mockMvc.perform(delete(BASE + "/" + notificationOfA.getId()).header("Authorization", tokenA))
                .andExpect(status().isOk());
        assertThat(notificationRepository.findById(notificationOfA.getId())).isEmpty();
    }

    @Test
    @DisplayName("Broadcast: talaba/mentor 403, bo'sh sarlavha 400, ROLE_STUDENT maqsadi talabaga yetadi")
    void broadcast() throws Exception {
        Map<String, Object> body = Map.of("title", "E'lon", "message", "Ertaga dars yo'q", "targetRole", "ROLE_STUDENT");

        mockMvc.perform(post(BASE + "/broadcast").header("Authorization", tokenA)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isForbidden());
        mockMvc.perform(post(BASE + "/broadcast").header("Authorization", actors.tokenFor("MENTOR"))
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isForbidden());

        String adminToken = actors.tokenFor("ADMIN");
        mockMvc.perform(post(BASE + "/broadcast").header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", " ", "message", "x"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post(BASE + "/broadcast").header("Authorization", adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(objectMapper.writeValueAsString(body)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.deliveredCount").value(greaterThanOrEqualTo(2)));

        mockMvc.perform(get(BASE + "/unread-count").header("Authorization", tokenA))
                .andExpect(jsonPath("$.data.unreadCount").value(2));
    }
}
