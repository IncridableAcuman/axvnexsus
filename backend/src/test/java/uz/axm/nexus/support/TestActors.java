package uz.axm.nexus.support;

import org.springframework.stereotype.Component;
import uz.axm.nexus.access.domain.Role;
import uz.axm.nexus.access.infrastructure.RoleRepository;
import uz.axm.nexus.classrooms.domain.StudyGroup;
import uz.axm.nexus.classrooms.infrastructure.StudyGroupRepository;
import uz.axm.nexus.identity.infrastructure.JwtTokenProvider;
import uz.axm.nexus.mentors.domain.Mentor;
import uz.axm.nexus.mentors.infrastructure.MentorRepository;
import uz.axm.nexus.users.domain.Student;
import uz.axm.nexus.users.domain.User;
import uz.axm.nexus.users.infrastructure.StudentRepository;
import uz.axm.nexus.users.infrastructure.UserRepository;

import java.util.Set;
import java.util.UUID;

/**
 * Integratsion testlar uchun haqiqiy (DB da saqlangan) foydalanuvchilar, mentorlar, guruhlar va o'quvchilar
 * yaratish hamda ular uchun JWT token olish yordamchisi. Test klassi @Transactional bo'lishi kerak.
 */
@Component
public class TestActors {

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final MentorRepository mentorRepository;
    private final StudentRepository studentRepository;
    private final StudyGroupRepository studyGroupRepository;
    private final JwtTokenProvider jwtTokenProvider;

    public TestActors(UserRepository userRepository, RoleRepository roleRepository, MentorRepository mentorRepository,
                      StudentRepository studentRepository, StudyGroupRepository studyGroupRepository,
                      JwtTokenProvider jwtTokenProvider) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.mentorRepository = mentorRepository;
        this.studentRepository = studentRepository;
        this.studyGroupRepository = studyGroupRepository;
        this.jwtTokenProvider = jwtTokenProvider;
    }

    public static String unique(String prefix) {
        return prefix + "_" + UUID.randomUUID().toString().substring(0, 8);
    }

    public User user(String roleName) {
        String username = unique(roleName.toLowerCase());
        Role role = roleRepository.findByName(roleName).orElse(null);
        return userRepository.save(User.builder()
                .username(username)
                .password("pass123")
                .fullName("Test " + username)
                .email(username + "@test.axm.uz")
                .role("ROLE_" + roleName)
                .roles(role != null ? Set.of(role) : Set.of())
                .enabled(true)
                .emailVerified(true)
                .build());
    }

    public String token(User user) {
        return "Bearer " + jwtTokenProvider.generateAccessToken(user);
    }

    public String tokenFor(String roleName) {
        return token(user(roleName));
    }

    public Mentor mentor(User mentorUser) {
        return mentorRepository.save(Mentor.builder()
                .fullName(mentorUser.getFullName())
                .email(mentorUser.getEmail())
                .phone("+99890" + (1000000 + (int) (Math.random() * 8999999)))
                .role("IT mentor")
                .user(mentorUser)
                .build());
    }

    public StudyGroup group(Mentor mentor) {
        return studyGroupRepository.save(StudyGroup.builder()
                .groupCode(unique("GRP"))
                .subject("Web Full-Stack")
                .gradeLevel("8-sinf")
                .mentor(mentor)
                .build());
    }

    public Student student(User studentUser, StudyGroup group, Mentor mentor) {
        return studentRepository.save(Student.builder()
                .fullName(studentUser.getFullName())
                .studentIdNumber(studentUser.getUsername())
                .gradeLevel("8-sinf")
                .branchLocation("IT Park Yangiariq")
                .status("Faol")
                .user(studentUser)
                .studyGroup(group)
                .mentor(mentor)
                .build());
    }
}
