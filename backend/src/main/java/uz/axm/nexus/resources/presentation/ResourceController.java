package uz.axm.nexus.resources.presentation;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.InvalidMediaTypeException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import uz.axm.nexus.resources.application.LearningResourceService;
import uz.axm.nexus.resources.domain.LearningResource;
import uz.axm.nexus.shared.presentation.PayloadValues;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/resources")
@RequiredArgsConstructor
@Tag(name = "Learning Resources", description = "Modul 09: O'quv materiallari, resurslar kutubxonasi va fayllar boshqaruvi")
public class ResourceController {

    private final LearningResourceService resourceService;

    @GetMapping
    @PreAuthorize("hasAuthority('materials.read') or isAuthenticated()")
    @Operation(summary = "Resurslar kutubxonasidan qidirish va filtrlash")
    public ResponseEntity<List<LearningResource>> searchResources(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String subject,
            @RequestParam(required = false) String gradeLevel,
            @RequestParam(required = false) String type
    ) {
        return ResponseEntity.ok(resourceService.searchResources(query, subject, gradeLevel, type));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('materials.read') or isAuthenticated()")
    @Operation(summary = "Resurs ma'lumotlarini ID bo'yicha olish")
    public ResponseEntity<LearningResource> getResourceById(@PathVariable Long id) {
        return ResponseEntity.ok(resourceService.getById(id));
    }

    @GetMapping("/by-lesson/{lessonId}")
    @PreAuthorize("hasAuthority('materials.read') or isAuthenticated()")
    @Operation(summary = "Darsga biriktirilgan resurslarni olish")
    public ResponseEntity<List<LearningResource>> getByLessonId(@PathVariable Long lessonId) {
        return ResponseEntity.ok(resourceService.getByLessonId(lessonId));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN', 'MENTOR', 'ENGLISH_MENTOR')")
    @Operation(summary = "Fayl yuklash (PDF, Prezentatsiya, Kod, Rasm, Video)")
    public ResponseEntity<LearningResource> uploadResource(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "resourceType", required = false) String resourceType,
            @RequestParam(value = "subject", required = false) String subject,
            @RequestParam(value = "gradeLevel", required = false) String gradeLevel,
            @RequestParam(value = "topic", required = false) String topic,
            @RequestParam(value = "tags", required = false) String tags,
            @RequestParam(value = "lessonId", required = false) Long lessonId,
            @RequestParam(value = "mentorId", required = false) Long mentorId
    ) throws IOException {
        LearningResource saved = resourceService.uploadFileResource(
                file, title, description, resourceType, subject, gradeLevel, topic, tags, lessonId, mentorId
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PostMapping("/link")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN', 'MENTOR', 'ENGLISH_MENTOR')")
    @Operation(summary = "Tashqi havola yoki YouTube video resursini qo'shish")
    public ResponseEntity<LearningResource> createLinkResource(@RequestBody Map<String, Object> payload) {
        String title = PayloadValues.optionalString(payload, "title");
        String description = PayloadValues.optionalString(payload, "description");
        String externalUrl = PayloadValues.optionalString(payload, "externalUrl");
        String resourceType = PayloadValues.optionalString(payload, "resourceType");
        String subject = PayloadValues.optionalString(payload, "subject");
        String gradeLevel = PayloadValues.optionalString(payload, "gradeLevel");
        String topic = PayloadValues.optionalString(payload, "topic");
        String tags = PayloadValues.optionalString(payload, "tags");
        Long lessonId = PayloadValues.optionalLong(payload, "lessonId");
        Long mentorId = PayloadValues.optionalLong(payload, "mentorId");

        LearningResource saved = resourceService.createExternalLinkResource(
                title, description, externalUrl, resourceType, subject, gradeLevel, topic, tags, lessonId, mentorId
        );
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @GetMapping("/{id}/download")
    @PreAuthorize("hasAuthority('materials.read') or isAuthenticated()")
    @Operation(summary = "Faylni xavfsiz yuklab olish")
    public ResponseEntity<Resource> downloadResource(@PathVariable Long id) {
        LearningResource entity = resourceService.getById(id);
        Resource fileResource = resourceService.loadResourceForDownload(id);

        String filename = entity.getFileName() != null ? entity.getFileName() : "resource_" + id;
        String contentType = entity.getMimeType() != null ? entity.getMimeType() : MediaType.APPLICATION_OCTET_STREAM_VALUE;

        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(contentType))
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + filename + "\"")
                .body(fileResource);
    }

    @GetMapping("/{id}/preview")
    @PreAuthorize("hasAuthority('materials.read') or isAuthenticated()")
    @Operation(summary = "Faylni brauzerda to'g'ridan-to'g'ri ko'rish (Preview)")
    public ResponseEntity<Resource> previewResource(@PathVariable Long id) {
        LearningResource entity = resourceService.getById(id);
        Resource fileResource = resourceService.loadResourceForDownload(id);

        String filename = entity.getFileName() != null ? entity.getFileName() : "resource_" + id;
        MediaType mediaType = safeMediaType(entity.getMimeType());
        // Brauzerda skript bajarishi mumkin bo'lgan turlar (HTML, SVG, XML, JS) inline ko'rsatilmaydi — saqlangan XSS oldini olish
        boolean active = isActiveContent(mediaType);
        ContentDisposition disposition = (active ? ContentDisposition.attachment() : ContentDisposition.inline())
                .filename(filename, StandardCharsets.UTF_8).build();
        return ResponseEntity.ok()
                .contentType(active ? MediaType.APPLICATION_OCTET_STREAM : mediaType)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header("X-Content-Type-Options", "nosniff")
                .body(fileResource);
    }

    private static MediaType safeMediaType(String mimeType) {
        if (mimeType == null || mimeType.isBlank()) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
        try {
            return MediaType.parseMediaType(mimeType);
        } catch (InvalidMediaTypeException e) {
            return MediaType.APPLICATION_OCTET_STREAM;
        }
    }

    private static boolean isActiveContent(MediaType mediaType) {
        String subtype = mediaType.getSubtype().toLowerCase();
        return MediaType.TEXT_HTML.includes(mediaType)
                || subtype.contains("xml")
                || subtype.contains("svg")
                || subtype.contains("javascript")
                || subtype.contains("ecmascript");
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'SUPER_ADMIN', 'MENTOR')")
    @Operation(summary = "Resursni o'chirish")
    public ResponseEntity<Void> deleteResource(@PathVariable Long id) {
        resourceService.deleteResource(id);
        return ResponseEntity.noContent().build();
    }
}
