package uz.axm.nexus.assignments.application;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import uz.axm.nexus.assignments.domain.Assignment;
import uz.axm.nexus.assignments.domain.AssignmentSubmission;
import uz.axm.nexus.assignments.infrastructure.AssignmentRepository;
import uz.axm.nexus.assignments.infrastructure.AssignmentSubmissionRepository;
import uz.axm.nexus.grading.application.GradingAndGamificationService;
import uz.axm.nexus.grading.domain.PointTransaction;
import uz.axm.nexus.shared.application.BusinessConflictException;
import uz.axm.nexus.shared.application.ResourceNotFoundException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AssignmentServiceTest {

    @Mock
    private AssignmentRepository assignmentRepository;

    @Mock
    private AssignmentSubmissionRepository submissionRepository;

    @Mock
    private GradingAndGamificationService gradingService;

    @InjectMocks
    private AssignmentService assignmentService;

    private Assignment assignment;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(assignmentService, "gradingService", gradingService);
        assignment = Assignment.builder()
                .id(10L)
                .title("Portfolio")
                .subject("Web")
                .maxPoints(100)
                .deadline(LocalDateTime.now().plusDays(3))
                .build();
    }

    private AssignmentSubmission pendingSubmission() {
        return AssignmentSubmission.builder()
                .id(5L)
                .assignmentId(10L)
                .studentId(7L)
                .status("PENDING")
                .build();
    }

    // ---------------------------------------------------------------- queries

    @Test
    @DisplayName("Filtrlar: groupId > subject > barchasi")
    void getAllAssignmentsUsesFilters() {
        when(assignmentRepository.findByGroupId(1L)).thenReturn(List.of(assignment));
        assertThat(assignmentService.getAllAssignments(1L, "Web")).containsExactly(assignment);

        when(assignmentRepository.findBySubject("Web")).thenReturn(List.of(assignment));
        assertThat(assignmentService.getAllAssignments(null, "Web")).containsExactly(assignment);

        when(assignmentRepository.findAll()).thenReturn(List.of());
        assertThat(assignmentService.getAllAssignments(null, "  ")).isEmpty();
    }

    @Test
    @DisplayName("Mavjud bo'lmagan topshiriq ResourceNotFoundException (404) beradi")
    void getAssignmentByIdNotFound() {
        when(assignmentRepository.findById(99L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> assignmentService.getAssignmentById(99L))
                .isInstanceOf(ResourceNotFoundException.class)
                .hasMessageContaining("99");
    }

    // ---------------------------------------------------------------- create

    @Test
    @DisplayName("Yaratishda maxPoints bo'lmasa 100 qilib belgilanadi")
    void createAssignmentDefaultsMaxPoints() {
        when(assignmentRepository.save(any(Assignment.class))).thenAnswer(i -> i.getArgument(0));
        Assignment input = Assignment.builder().title("T").subject("S").maxPoints(0).build();

        Assignment saved = assignmentService.createAssignment(input);

        assertThat(saved.getMaxPoints()).isEqualTo(100);
        assertThat(saved.getCreatedAt()).isNotNull();
    }

    @Test
    @DisplayName("Sarlavha yoki fan bo'sh bo'lsa IllegalArgumentException")
    void createAssignmentValidation() {
        assertThatThrownBy(() -> assignmentService.createAssignment(Assignment.builder().title(" ").subject("S").build()))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> assignmentService.createAssignment(Assignment.builder().title("T").build()))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("subject");
        verify(assignmentRepository, never()).save(any());
    }

    // ---------------------------------------------------------------- submit

    @Test
    @DisplayName("Muddatidan oldin topshirilgan ish PENDING va XP beriladi")
    void submitOnTimeIsPendingAndAwardsXp() {
        when(assignmentRepository.findById(10L)).thenReturn(Optional.of(assignment));
        when(submissionRepository.findByAssignmentIdAndStudentId(10L, 7L)).thenReturn(Optional.empty());
        when(submissionRepository.save(any())).thenAnswer(i -> {
            AssignmentSubmission s = i.getArgument(0);
            s.setId(5L);
            return s;
        });
        when(gradingService.awardAssignmentCompletion(anyLong(), anyLong(), anyLong(), anyString()))
                .thenReturn(PointTransaction.builder().amount(15).build());
        when(gradingService.awardAssignmentOnTime(anyLong(), anyLong(), anyLong(), anyString()))
                .thenReturn(PointTransaction.builder().amount(10).build());

        AssignmentSubmission result = assignmentService.submitAssignment(10L, 7L, "javob", null);

        assertThat(result.getStatus()).isEqualTo("PENDING");
        assertThat(result.getXpEarned()).isEqualTo(25);
    }

    @Test
    @DisplayName("Muddat o'tgach topshirilgan ish LATE bo'ladi va o'z vaqtida bonus berilmaydi")
    void submitAfterDeadlineIsLate() {
        assignment.setDeadline(LocalDateTime.now().minusHours(1));
        when(assignmentRepository.findById(10L)).thenReturn(Optional.of(assignment));
        when(submissionRepository.findByAssignmentIdAndStudentId(10L, 7L)).thenReturn(Optional.empty());
        when(submissionRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        AssignmentSubmission result = assignmentService.submitAssignment(10L, 7L, "javob", null);

        assertThat(result.getStatus()).isEqualTo("LATE");
        verify(gradingService, never()).awardAssignmentOnTime(any(), any(), any(), any());
    }

    @Test
    @DisplayName("BUG-3: baholangan ishni qayta topshirish rad etiladi va ball saqlanib qoladi")
    void resubmittingGradedWorkIsRejected() {
        AssignmentSubmission graded = pendingSubmission();
        graded.setStatus("GRADED");
        graded.setScore(80);
        when(assignmentRepository.findById(10L)).thenReturn(Optional.of(assignment));
        when(submissionRepository.findByAssignmentIdAndStudentId(10L, 7L)).thenReturn(Optional.of(graded));

        assertThatThrownBy(() -> assignmentService.submitAssignment(10L, 7L, "yangi javob", null))
                .isInstanceOf(BusinessConflictException.class)
                .hasMessageContaining("baholangan");

        assertThat(graded.getStatus()).isEqualTo("GRADED");
        assertThat(graded.getScore()).isEqualTo(80);
        verify(submissionRepository, never()).save(any());
    }

    @Test
    @DisplayName("Hali baholanmagan ishni qayta topshirish mumkin")
    void resubmittingPendingWorkIsAllowed() {
        AssignmentSubmission pending = pendingSubmission();
        when(assignmentRepository.findById(10L)).thenReturn(Optional.of(assignment));
        when(submissionRepository.findByAssignmentIdAndStudentId(10L, 7L)).thenReturn(Optional.of(pending));
        when(submissionRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        AssignmentSubmission result = assignmentService.submitAssignment(10L, 7L, "yangilangan", "url");

        assertThat(result.getSubmissionText()).isEqualTo("yangilangan");
        assertThat(result.getFileUrl()).isEqualTo("url");
    }

    // ---------------------------------------------------------------- grade

    @Test
    @DisplayName("BUG-2: ball topshiriqning maxPoints qiymatiga nisbatan tekshiriladi")
    void gradeValidatesAgainstAssignmentMaxPoints() {
        assignment.setMaxPoints(50);
        when(submissionRepository.findById(5L)).thenReturn(Optional.of(pendingSubmission()));
        when(assignmentRepository.findById(10L)).thenReturn(Optional.of(assignment));

        assertThatThrownBy(() -> assignmentService.gradeSubmission(5L, 1L, 60, "ok"))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("50");
        assertThatThrownBy(() -> assignmentService.gradeSubmission(5L, 1L, -1, "ok"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> assignmentService.gradeSubmission(5L, 1L, null, "ok"))
                .isInstanceOf(IllegalArgumentException.class);
        verify(submissionRepository, never()).save(any());
    }

    @Test
    @DisplayName("BUG-2: maxPoints 200 bo'lsa 150 ball qabul qilinadi")
    void gradeAllowsScoresAbove100WhenMaxPointsIsHigher() {
        assignment.setMaxPoints(200);
        when(submissionRepository.findById(5L)).thenReturn(Optional.of(pendingSubmission()));
        when(assignmentRepository.findById(10L)).thenReturn(Optional.of(assignment));
        when(submissionRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        AssignmentSubmission result = assignmentService.gradeSubmission(5L, 3L, 150, "yaxshi");

        assertThat(result.getStatus()).isEqualTo("GRADED");
        assertThat(result.getScore()).isEqualTo(150);
        assertThat(result.getGradedByMentorId()).isEqualTo(3L);
        assertThat(result.getGradedAt()).isNotNull();
        // 150/200 = 75% -> a'lo bonus berilmaydi
        verify(gradingService, never()).awardAssignmentExcellent(any(), any(), any(), any(), anyInt(), any());
    }

    @Test
    @DisplayName("BUG-2: a'lo bonusi maxPoints ning 90% idan boshlanadi (45/50)")
    void excellentBonusIsRelativeToMaxPoints() {
        assignment.setMaxPoints(50);
        when(submissionRepository.findById(5L)).thenReturn(Optional.of(pendingSubmission()));
        when(assignmentRepository.findById(10L)).thenReturn(Optional.of(assignment));
        when(submissionRepository.save(any())).thenAnswer(i -> i.getArgument(0));
        when(gradingService.awardAssignmentExcellent(eq(7L), eq(10L), eq(5L), anyString(), eq(45), eq(3L)))
                .thenReturn(PointTransaction.builder().amount(25).build());

        AssignmentSubmission result = assignmentService.gradeSubmission(5L, 3L, 45, "a'lo");

        assertThat(result.getXpEarned()).isEqualTo(25);
        verify(gradingService).unlockAchievementIfEligible(7L, "EXCELLENT_ASSIGNMENT");
    }

    @Test
    @DisplayName("BUG-2: 90 ball maxPoints=200 da a'lo hisoblanmaydi")
    void absoluteNinetyIsNotExcellentForLargerScale() {
        assignment.setMaxPoints(200);
        when(submissionRepository.findById(5L)).thenReturn(Optional.of(pendingSubmission()));
        when(assignmentRepository.findById(10L)).thenReturn(Optional.of(assignment));
        when(submissionRepository.save(any())).thenAnswer(i -> i.getArgument(0));

        assignmentService.gradeSubmission(5L, 3L, 90, null);

        verify(gradingService, never()).awardAssignmentExcellent(any(), any(), any(), any(), anyInt(), any());
    }

    @Test
    @DisplayName("Mavjud bo'lmagan submission baholansa ResourceNotFoundException")
    void gradeUnknownSubmission() {
        when(submissionRepository.findById(404L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> assignmentService.gradeSubmission(404L, 1L, 10, null))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
