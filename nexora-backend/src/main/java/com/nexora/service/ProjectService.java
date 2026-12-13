package com.nexora.service;

import com.nexora.dto.ProjectRequest;
import com.nexora.dto.ProjectResponse;
import com.nexora.entity.Project;
import com.nexora.entity.ProjectBookmark;
import com.nexora.entity.ProjectLike;
import com.nexora.entity.User;
import com.nexora.enums.ActivityType;
import com.nexora.repository.CommentRepository;
import com.nexora.repository.ProjectBookmarkRepository;
import com.nexora.repository.ProjectLikeRepository;
import com.nexora.repository.ProjectRepository;
import com.nexora.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final UserRepository userRepository;
    private final ProjectLikeRepository projectLikeRepository;
    private final ProjectBookmarkRepository projectBookmarkRepository;
    private final CommentRepository commentRepository;
    private final DevScoreService devScoreService;
    private final NotificationService notificationService;
    private final ActivityService activityService;

    private static final long MAX_IMAGE_BYTES = 5L * 1024 * 1024;

    public String addProject(ProjectRequest request, MultipartFile file) {
        User user = getRequiredCurrentUser();

        Project project = Project.builder()
                .title(request.getTitle())
                .description(request.getDescription())
                .techStack(request.getTechStack())
                .githubLink(request.getGithubLink())
                .liveDemoLink(request.getLiveDemoLink())
                .likeCount(0)
                .user(user)
                .build();

        if (file != null && !file.isEmpty()) {
            applyUploadedImage(project, file);
        }

        projectRepository.save(project);
        if (project.getImageData() != null && project.getImageData().length > 0) {
            project.setImage("/api/projects/" + project.getId() + "/image");
            projectRepository.save(project);
        }

        activityService.log(
                user,
                ActivityType.PROJECT_CREATED,
                project.getId(),
                user.getName() + " created a new project"
        );

        return "Project added successfully!";
    }

    public List<ProjectResponse> getAllProjects() {
        return getAllProjects(null, null, "latest");
    }

    public List<ProjectResponse> getAllProjects(String search, String tech, String sort) {
        User currentUser = getOptionalCurrentUser();
        String searchLower = search != null && !search.isBlank() ? search.trim().toLowerCase() : null;
        String techLower = tech != null && !tech.isBlank() ? tech.trim().toLowerCase() : null;

        Comparator<Project> comparator = "likes".equalsIgnoreCase(sort)
                ? Comparator.comparing((Project p) -> p.getLikeCount() != null ? p.getLikeCount() : 0).reversed()
                        .thenComparing(Project::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                : Comparator.comparing(Project::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Project::getId, Comparator.reverseOrder());

        return projectRepository.findAll()
                .stream()
                .filter(p -> searchLower == null
                        || (p.getTitle() != null && p.getTitle().toLowerCase().contains(searchLower))
                        || (p.getDescription() != null && p.getDescription().toLowerCase().contains(searchLower))
                        || (p.getTechStack() != null && p.getTechStack().toLowerCase().contains(searchLower)))
                .filter(p -> techLower == null
                        || (p.getTechStack() != null && p.getTechStack().toLowerCase().contains(techLower)))
                .sorted(comparator)
                .map(p -> toResponse(p, currentUser))
                .toList();
    }

    public Page<ProjectResponse> getProjectsPaged(String search, String tech, String sort, int page, int size) {
        List<ProjectResponse> all = getAllProjects(search, tech, sort);
        int safePage = Math.max(0, page);
        int safeSize = Math.min(50, Math.max(1, size));
        int start = Math.min(safePage * safeSize, all.size());
        int end = Math.min(start + safeSize, all.size());
        return new PageImpl<>(all.subList(start, end), PageRequest.of(safePage, safeSize), all.size());
    }

    public List<ProjectResponse> getProjectsByUser(Long userId) {
        User currentUser = getOptionalCurrentUser();
        return projectRepository.findByUserId(userId)
                .stream()
                .map(p -> toResponse(p, currentUser))
                .toList();
    }

    public List<ProjectResponse> getBookmarkedProjects() {
        User currentUser = getRequiredCurrentUser();
        return projectBookmarkRepository.findByUser_IdOrderByCreatedAtDesc(currentUser.getId())
                .stream()
                .map(ProjectBookmark::getProject)
                .map(p -> toResponse(p, currentUser))
                .toList();
    }

    public ProjectResponse getProjectById(Long projectId) {
        User currentUser = getOptionalCurrentUser();
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        return toResponse(project, currentUser);
    }

    @Transactional
    public String likeProject(Long projectId) {
        User user = getRequiredCurrentUser();
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        if (project.getUser().getId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "You cannot like your own project!");
        }

        if (projectLikeRepository.findByUser_IdAndProject_Id(user.getId(), projectId).isPresent()) {
            return "You already liked this project!";
        }

        projectLikeRepository.save(ProjectLike.builder().user(user).project(project).build());

        Long totalLikes = projectLikeRepository.countByProject_Id(projectId);
        project.setLikeCount(totalLikes.intValue());
        projectRepository.save(project);

        devScoreService.addPoints(project.getUser(), 5);

        notificationService.createNotification(
                project.getUser(),
                user.getName() + " liked your project: " + project.getTitle()
        );

        activityService.log(
                user,
                ActivityType.PROJECT_LIKED,
                project.getId(),
                user.getName() + " liked a project"
        );

        return "Project liked successfully!";
    }

    @Transactional
    public String unlikeProject(Long projectId) {
        User user = getRequiredCurrentUser();
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        ProjectLike like = projectLikeRepository.findByUser_IdAndProject_Id(user.getId(), projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "You have not liked this project"));

        projectLikeRepository.delete(like);

        Long totalLikes = projectLikeRepository.countByProject_Id(projectId);
        project.setLikeCount(totalLikes.intValue());
        projectRepository.save(project);

        devScoreService.subtractPoints(project.getUser(), 5);

        return "Project unliked successfully!";
    }

    @Transactional
    public Map<String, Object> toggleBookmark(Long projectId) {
        User user = getRequiredCurrentUser();
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        var existing = projectBookmarkRepository.findByUser_IdAndProject_Id(user.getId(), projectId);
        if (existing.isPresent()) {
            projectBookmarkRepository.delete(existing.get());
            return Map.of("bookmarked", false, "message", "Bookmark removed");
        } else {
            projectBookmarkRepository.save(ProjectBookmark.builder().user(user).project(project).build());
            return Map.of("bookmarked", true, "message", "Project bookmarked");
        }
    }

    public String updateProject(Long projectId,
                                String title,
                                String description,
                                String techStack,
                                String githubLink,
                                String liveDemoLink,
                                MultipartFile file) {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        if (!project.getUser().getEmail().equals(email)) {
            throw new AccessDeniedException("You are not allowed to edit this project");
        }

        project.setTitle(title);
        project.setDescription(description);
        project.setTechStack(techStack);
        project.setGithubLink(githubLink);
        project.setLiveDemoLink(liveDemoLink);

        if (file != null && !file.isEmpty()) {
            applyUploadedImage(project, file);
            project.setImage("/api/projects/" + project.getId() + "/image");
        }

        projectRepository.save(project);
        return "Project updated successfully!";
    }

    @Transactional(readOnly = true)
    public Project getProjectWithImage(Long projectId) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));
        if (project.getImageData() == null || project.getImageData().length == 0) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Project image not found");
        }
        return project;
    }

    @Transactional
    public String deleteProject(Long projectId) {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        if (!project.getUser().getEmail().equals(email)) {
            throw new AccessDeniedException("You are not allowed to delete this project");
        }

        deleteProjectDependenciesAndEntity(project);
        return "Project deleted successfully!";
    }

    @Transactional
    public String adminDeleteProject(Long projectId) {
        Project project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Project not found"));

        deleteProjectDependenciesAndEntity(project);
        return "Project deleted by admin!";
    }

    private void deleteProjectDependenciesAndEntity(Project project) {
        commentRepository.deleteByProject_Id(project.getId());
        projectBookmarkRepository.deleteByProject_Id(project.getId());
        projectRepository.delete(project);
    }

    private void applyUploadedImage(Project project, MultipartFile file) {
        if (file.getSize() > MAX_IMAGE_BYTES) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Image must be 5MB or smaller");
        }
        try {
            project.setImageData(file.getBytes());
            String contentType = file.getContentType();
            project.setImageContentType(
                    contentType != null && !contentType.isBlank() ? contentType : "image/jpeg"
            );
        } catch (Exception e) {
            throw new RuntimeException("Image upload failed: " + e.getMessage());
        }
    }

    private ProjectResponse toResponse(Project project, User currentUser) {
        boolean liked = currentUser != null && projectLikeRepository
                .findByUser_IdAndProject_Id(currentUser.getId(), project.getId())
                .isPresent();
        boolean bookmarked = currentUser != null && projectBookmarkRepository
                .findByUser_IdAndProject_Id(currentUser.getId(), project.getId())
                .isPresent();

        String imageUrl = null;
        if (project.getImageData() != null && project.getImageData().length > 0) {
            imageUrl = "/api/projects/" + project.getId() + "/image";
        } else if (project.getImage() != null
                && (project.getImage().startsWith("http://") || project.getImage().startsWith("https://"))) {
            imageUrl = project.getImage();
        }

        return new ProjectResponse(
                project.getId(),
                project.getTitle(),
                project.getDescription(),
                project.getTechStack(),
                project.getGithubLink(),
                project.getLiveDemoLink(),
                project.getLikeCount() != null ? project.getLikeCount() : 0,
                project.getUser().getId(),
                project.getUser().getName(),
                project.getUser().getEmail(),
                UserService.resolveProfileImageUrl(project.getUser()),
                imageUrl,
                project.getCreatedAt(),
                liked,
                bookmarked
        );
    }

    private User getRequiredCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }

    private User getOptionalCurrentUser() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || auth.getName() == null) {
            return null;
        }
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }
}
