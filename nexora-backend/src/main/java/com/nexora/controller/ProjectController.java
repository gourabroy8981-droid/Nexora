package com.nexora.controller;

import com.nexora.dto.ProjectRequest;
import com.nexora.dto.ProjectResponse;
import com.nexora.entity.Project;
import com.nexora.service.ProjectService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile; // ✅ NEW IMPORT

import java.time.Duration;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/projects")
@RequiredArgsConstructor
public class ProjectController {

    private final ProjectService projectService;

    // 🔥 Add project (UPDATED FOR IMAGE UPLOAD)
    @PostMapping(consumes = "multipart/form-data")
    public String addProject(
            @RequestParam String title,
            @RequestParam String description,
            @RequestParam String techStack,
            @RequestParam(required = false) String githubLink,
            @RequestParam(required = false) String liveDemoLink,
            @RequestParam(required = false) MultipartFile file
    ) {
        ProjectRequest request = new ProjectRequest();
        request.setTitle(title);
        request.setDescription(description);
        request.setTechStack(techStack);
        request.setGithubLink(githubLink);
        request.setLiveDemoLink(liveDemoLink);

        return projectService.addProject(request, file);
    }

    // 🔥 Like / Unlike project (JWT-based user)
    @PostMapping("/{projectId}/like")
    public String likeProject(@PathVariable Long projectId) {
        return projectService.likeProject(projectId);
    }

    @DeleteMapping("/{projectId}/like")
    public ResponseEntity<String> unlikeProject(@PathVariable Long projectId) {
        return ResponseEntity.ok(projectService.unlikeProject(projectId));
    }

    // 🔖 Bookmark / Unbookmark project
    @PostMapping("/{projectId}/bookmark")
    public ResponseEntity<Map<String, Object>> toggleBookmark(@PathVariable Long projectId) {
        return ResponseEntity.ok(projectService.toggleBookmark(projectId));
    }

    @GetMapping("/bookmarked")
    public ResponseEntity<List<ProjectResponse>> getBookmarkedProjects() {
        return ResponseEntity.ok(projectService.getBookmarkedProjects());
    }

    // 🔥 Get all projects (feed + optional search/tech/sort)
    @GetMapping
    public ResponseEntity<List<ProjectResponse>> getAllProjects(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String tech,
            @RequestParam(required = false, defaultValue = "latest") String sort
    ) {
        return ResponseEntity.ok(projectService.getAllProjects(search, tech, sort));
    }

    @GetMapping("/paged")
    public ResponseEntity<Page<ProjectResponse>> getProjectsPaged(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String tech,
            @RequestParam(required = false, defaultValue = "latest") String sort,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "6") int size
    ) {
        return ResponseEntity.ok(projectService.getProjectsPaged(search, tech, sort, page, size));
    }

    // 🔥 Get projects by user
    @GetMapping("/user/{userId}")
    public ResponseEntity<List<ProjectResponse>> getUserProjects(@PathVariable Long userId) {
        return ResponseEntity.ok(projectService.getProjectsByUser(userId));
    }

    @GetMapping("/{projectId}")
    public ResponseEntity<ProjectResponse> getProjectById(@PathVariable Long projectId) {
        return ResponseEntity.ok(projectService.getProjectById(projectId));
    }

    @GetMapping("/{projectId}/image")
    public ResponseEntity<byte[]> getProjectImage(@PathVariable Long projectId) {
        Project project = projectService.getProjectWithImage(projectId);
        MediaType mediaType = MediaType.IMAGE_JPEG;
        if (project.getImageContentType() != null && !project.getImageContentType().isBlank()) {
            try {
                mediaType = MediaType.parseMediaType(project.getImageContentType());
            } catch (Exception ignored) {
                mediaType = MediaType.IMAGE_JPEG;
            }
        }
        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic())
                .body(project.getImageData());
    }

    @PutMapping(value = "/{projectId}", consumes = "multipart/form-data")
    public ResponseEntity<String> updateProject(
            @PathVariable Long projectId,
            @RequestParam String title,
            @RequestParam String description,
            @RequestParam String techStack,
            @RequestParam(required = false) String githubLink,
            @RequestParam(required = false) String liveDemoLink,
            @RequestParam(required = false) MultipartFile file
    ) {
        return ResponseEntity.ok(
                projectService.updateProject(projectId, title, description, techStack, githubLink, liveDemoLink, file)
        );
    }
    @DeleteMapping("/{projectId}")
    public ResponseEntity<String> deleteProject(@PathVariable Long projectId) {
        return ResponseEntity.ok(projectService.deleteProject(projectId));
    }
}