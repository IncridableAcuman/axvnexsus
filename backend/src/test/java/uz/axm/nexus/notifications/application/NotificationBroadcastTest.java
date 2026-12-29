package uz.axm.nexus.notifications.application;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import uz.axm.nexus.access.domain.Role;
import uz.axm.nexus.notifications.domain.Notification;
import uz.axm.nexus.notifications.domain.NotificationPreference;
import uz.axm.nexus.notifications.infrastructure.EmailNotificationDeliveryAdapter;
import uz.axm.nexus.notifications.infrastructure.NotificationPreferenceRepository;
import uz.axm.nexus.notifications.infrastructure.NotificationRepository;
import uz.axm.nexus.users.domain.User;
import uz.axm.nexus.users.infrastructure.UserRepository;

import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

/**
 * Regression: frontend (AiBroadcastModal) targetRole ni "ROLE_STUDENT" / "ROLE_MENTOR" ko'rinishida yuboradi,
 * rollar esa DB da "STUDENT", "MENTOR" deb saqlanadi. Ilgari bunday e'lonlar hech kimga (yoki faqat ba'zilarga) yetmasdi.
 */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class NotificationBroadcastTest {

    @Mock
    private NotificationRepository notificationRepository;
    @Mock
    private NotificationPreferenceRepository preferenceRepository;
    @Mock
    private UserRepository userRepository;
    @Mock
    private EmailNotificationDeliveryAdapter emailDeliveryAdapter;

    @InjectMocks
    private NotificationService notificationService;

    private final Role studentRole = Role.builder().name("STUDENT").build();
    private final Role mentorRole = Role.builder().name("MENTOR").build();
    private final Role englishMentorRole = Role.builder().name("ENGLISH_MENTOR").build();

    private User student1;   // role maydoni "ROLE_STUDENT", rollar to'plami bo'sh
    private User student2;   // role maydoni bare "STUDENT"
    private User student3;   // faqat rollar to'plamida STUDENT
    private User mentor;
    private User englishMentor;
    private User admin;

    @BeforeEach
    void setUp() {
        student1 = user(1L, "ROLE_STUDENT", Set.of());
        student2 = user(2L, "STUDENT", Set.of());
        student3 = user(3L, null, Set.of(studentRole));
        mentor = user(4L, "ROLE_MENTOR", Set.of(mentorRole));
        englishMentor = user(5L, "ENGLISH_MENTOR", Set.of(englishMentorRole));
        admin = user(6L, "ROLE_ADMIN", Set.of());
        when(userRepository.findAll()).thenReturn(List.of(student1, student2, student3, mentor, englishMentor, admin));

        when(preferenceRepository.findByUserId(anyLong())).thenAnswer(inv -> Optional.of(NotificationPreference.builder()
                .userId(inv.getArgument(0))
                .inAppEnabled(true).emailEnabled(false)
                .lessonAlerts(true).assignmentAlerts(true).assessmentAlerts(true).announcementAlerts(true)
                .digestFrequency("INSTANT").build()));
        AtomicLong ids = new AtomicLong(1000);
        when(notificationRepository.save(any(Notification.class))).thenAnswer(inv -> {
            Notification n = inv.getArgument(0);
            n.setId(ids.incrementAndGet());
            return n;
        });
    }

    private static User user(Long id, String role, Set<Role> roles) {
        User u = User.builder().username("u" + id).email("u" + id + "@axm.uz").role(role).roles(roles).build();
        u.setId(id);
        return u;
    }

    private List<Long> recipients() {
        ArgumentCaptor<Notification> captor = ArgumentCaptor.forClass(Notification.class);
        verify(notificationRepository, atLeast(0)).save(captor.capture());
        return captor.getAllValues().stream().map(Notification::getRecipientUserId).sorted().toList();
    }

    private BroadcastNotificationRequest request(String targetRole) {
        return BroadcastNotificationRequest.builder()
                .title("E'lon")
                .message("Ertaga dars yo'q")
                .targetRole(targetRole)
                .build();
    }

    @Test
    @DisplayName("ROLE_STUDENT maqsadi role maydoni yoki rollar to'plami qanday yozilganidan qat'i nazar barcha talabalarga yetadi")
    void prefixedStudentTargetReachesAllStudents() {
        int count = notificationService.broadcastAnnouncement(request("ROLE_STUDENT"));

        assertThat(count).isEqualTo(3);
        assertThat(recipients()).containsExactly(1L, 2L, 3L);
    }

    @Test
    @DisplayName("Prefikssiz 'student' ham ishlaydi")
    void barePrefixlessTargetWorks() {
        assertThat(notificationService.broadcastAnnouncement(request("student"))).isEqualTo(3);
    }

    @Test
    @DisplayName("ROLE_MENTOR maqsadi MENTOR va ENGLISH_MENTOR larga yetadi, talaba/adminlarga emas")
    void mentorTargetIncludesEnglishMentors() {
        int count = notificationService.broadcastAnnouncement(request("ROLE_MENTOR"));

        assertThat(count).isEqualTo(2);
        assertThat(recipients()).containsExactly(4L, 5L);
    }

    @Test
    @DisplayName("ROLE_ENGLISH_MENTOR maqsadi faqat ingliz tili mentorlariga yetadi")
    void englishMentorTargetIsNarrow() {
        assertThat(notificationService.broadcastAnnouncement(request("ROLE_ENGLISH_MENTOR"))).isEqualTo(1);
        assertThat(recipients()).containsExactly(5L);
    }

    @Test
    @DisplayName("Maqsad ko'rsatilmasa barcha foydalanuvchilarga yuboriladi")
    void noTargetBroadcastsToEveryone() {
        assertThat(notificationService.broadcastAnnouncement(request(null))).isEqualTo(6);
    }
}
