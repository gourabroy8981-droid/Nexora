package com.nexora.controller;

import com.nexora.entity.*;
import com.nexora.repository.*;
import com.nexora.service.NotificationService;
import com.nexora.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.*;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.*;

@RestController
@RequestMapping("/api/posts")
@RequiredArgsConstructor
public class PostController {

    private final PostRepository postRepository;
    private final PostLikeRepository postLikeRepository;
    private final PostCommentRepository postCommentRepository;
    private final PostBookmarkRepository postBookmarkRepository;
    private final UserRepository userRepository;
    private final FollowRepository followRepository;
    private final NotificationService notificationService;

    @GetMapping
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> getFeed(
            @RequestParam(defaultValue = "ALL") String type
    ) {
        User currentUser = getCurrentUser();
        Set<Long> followingIds = new HashSet<>(followRepository.findFollowingUserIds(currentUser.getId()));

        String normalizedType = type.trim().toUpperCase();
        List<Post> posts;
        if ("SAVED".equals(normalizedType)) {
            posts = postBookmarkRepository.findByUser_IdOrderByIdDesc(currentUser.getId())
                    .stream()
                    .map(PostBookmark::getPost)
                    .toList();
        } else if ("IMAGE".equals(normalizedType) || "VIDEO".equals(normalizedType)) {
            posts = postRepository.findByMediaTypeOrderByCreatedAtDesc(normalizedType);
        } else {
            posts = postRepository.findAllByOrderByCreatedAtDesc();
        }

        List<Map<String, Object>> result = posts.stream()
                .map(p -> toPostDto(p, currentUser, followingIds))
                .toList();

        return ResponseEntity.ok(result);
    }

    @GetMapping("/user/{userId}")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> getUserPosts(@PathVariable Long userId) {
        User currentUser = getCurrentUser();
        Set<Long> followingIds = new HashSet<>(followRepository.findFollowingUserIds(currentUser.getId()));
        List<Map<String, Object>> result = postRepository.findByAuthor_IdOrderByCreatedAtDesc(userId)
                .stream()
                .map(p -> toPostDto(p, currentUser, followingIds))
                .toList();
        return ResponseEntity.ok(result);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, Object>> createPost(
            @RequestParam(value = "caption", required = false) String caption,
            @RequestParam(value = "externalMediaUrl", required = false) String externalMediaUrl,
            @RequestParam(value = "mediaType", required = false) String requestedType,
            @RequestParam(value = "file", required = false) MultipartFile file
    ) throws IOException {
        User currentUser = getCurrentUser();
        String cleanCaption = caption != null ? caption.trim() : "";
        String cleanUrl = externalMediaUrl != null ? externalMediaUrl.trim() : "";

        boolean hasFile = file != null && !file.isEmpty();
        boolean hasUrl = !cleanUrl.isEmpty();

        if (cleanCaption.isEmpty() && !hasFile && !hasUrl) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Write a caption or attach a photo/video");
        }

        String mediaType = "TEXT";
        byte[] mediaBytes = null;
        String contentType = null;

        if (hasFile) {
            contentType = file.getContentType() != null ? file.getContentType().toLowerCase() : "";
            if (contentType.startsWith("video/")) {
                mediaType = "VIDEO";
            } else if (contentType.startsWith("image/")) {
                mediaType = "IMAGE";
            } else {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only image or video files are supported");
            }
            mediaBytes = file.getBytes();
        } else if (hasUrl) {
            String lower = cleanUrl.toLowerCase();
            if ("VIDEO".equalsIgnoreCase(requestedType)
                    || lower.contains("youtube.com")
                    || lower.contains("youtu.be")
                    || lower.contains("vimeo.com")
                    || lower.matches(".*\\.(mp4|webm|mov|m4v)(\\?.*)?$")) {
                mediaType = "VIDEO";
            } else {
                mediaType = "IMAGE";
            }
        }

        Post saved = postRepository.save(Post.builder()
                .author(currentUser)
                .caption(cleanCaption)
                .mediaType(mediaType)
                .mediaData(mediaBytes)
                .mediaContentType(contentType)
                .externalMediaUrl(hasUrl ? cleanUrl : null)
                .build());

        return ResponseEntity.ok(toPostDto(saved, currentUser, Set.of()));
    }

    @GetMapping("/{id}/media")
    @Transactional(readOnly = true)
    public ResponseEntity<byte[]> streamMedia(
            @PathVariable Long id,
            @RequestHeader(value = "Range", required = false) String rangeHeader
    ) {
        Post post = postRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));

        byte[] data = post.getMediaData();
        if (data == null || data.length == 0) {
            return ResponseEntity.notFound().build();
        }

        MediaType mediaType = MediaType.APPLICATION_OCTET_STREAM;
        if (post.getMediaContentType() != null) {
            try {
                mediaType = MediaType.parseMediaType(post.getMediaContentType());
            } catch (Exception ignored) {
            }
        }

        long total = data.length;
        if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
            String[] parts = rangeHeader.substring(6).split("-");
            long start = parts[0].isEmpty() ? 0 : Long.parseLong(parts[0]);
            long end = (parts.length > 1 && !parts[1].isEmpty()) ? Long.parseLong(parts[1]) : total - 1;
            if (start < 0) start = 0;
            if (end >= total) end = total - 1;
            if (start > end) {
                return ResponseEntity.status(HttpStatus.REQUESTED_RANGE_NOT_SATISFIABLE)
                        .header(HttpHeaders.CONTENT_RANGE, "bytes */" + total)
                        .build();
            }
            int len = (int) (end - start + 1);
            byte[] slice = Arrays.copyOfRange(data, (int) start, (int) end + 1);
            return ResponseEntity.status(HttpStatus.PARTIAL_CONTENT)
                    .contentType(mediaType)
                    .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                    .header(HttpHeaders.CONTENT_RANGE, "bytes " + start + "-" + end + "/" + total)
                    .contentLength(len)
                    .body(slice);
        }

        return ResponseEntity.ok()
                .contentType(mediaType)
                .cacheControl(CacheControl.maxAge(java.time.Duration.ofDays(7)).cachePublic())
                .header(HttpHeaders.ACCEPT_RANGES, "bytes")
                .contentLength(total)
                .body(data);
    }

    @PostMapping("/{id}/like")
    @Transactional
    public ResponseEntity<Map<String, Object>> toggleLike(@PathVariable Long id) {
        User currentUser = getCurrentUser();
        Post post = postRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));

        Optional<PostLike> existing = postLikeRepository.findByPost_IdAndUser_Id(id, currentUser.getId());
        boolean liked;
        if (existing.isPresent()) {
            postLikeRepository.delete(existing.get());
            liked = false;
        } else {
            postLikeRepository.save(PostLike.builder().post(post).user(currentUser).build());
            liked = true;
            if (!post.getAuthor().getId().equals(currentUser.getId())) {
                notificationService.createNotification(
                        post.getAuthor(),
                        currentUser.getName() + " liked your post.",
                        "/posts#post-" + post.getId()
                );
            }
        }

        long count = postLikeRepository.countByPost_Id(id);
        return ResponseEntity.ok(Map.of("liked", liked, "likeCount", count));
    }

    @GetMapping("/{id}/comments")
    @Transactional(readOnly = true)
    public ResponseEntity<List<Map<String, Object>>> getComments(@PathVariable Long id) {
        Post post = postRepository.findById(id).orElse(null);
        Long authorId = post != null && post.getAuthor() != null ? post.getAuthor().getId() : null;
        List<Map<String, Object>> list = postCommentRepository.findByPost_IdOrderByCreatedAtAsc(id)
                .stream()
                .map(c -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", c.getId());
                    m.put("text", c.getText());
                    m.put("userId", c.getUser().getId());
                    m.put("userName", c.getUser().getName());
                    m.put("userAvatar", UserService.resolveProfileImageUrl(c.getUser()));
                    m.put("createdAt", c.getCreatedAt());
                    m.put("parentCommentId", c.getParentCommentId());
                    m.put("replyToName", c.getReplyToName());
                    m.put("isAuthor", authorId != null && authorId.equals(c.getUser().getId()));
                    return m;
                })
                .toList();
        return ResponseEntity.ok(list);
    }

    @PostMapping("/{id}/comments")
    @Transactional
    public ResponseEntity<Map<String, Object>> addComment(
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload
    ) {
        User currentUser = getCurrentUser();
        Post post = postRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));

        String text = payload != null && payload.get("text") != null ? String.valueOf(payload.get("text")).trim() : "";
        if (text.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Comment cannot be empty");
        }
        Long parentCommentId = payload != null && payload.get("parentCommentId") instanceof Number n
                ? n.longValue()
                : null;
        String replyToName = payload != null && payload.get("replyToName") != null
                ? String.valueOf(payload.get("replyToName"))
                : null;

        PostComment saved = postCommentRepository.save(PostComment.builder()
                .post(post)
                .user(currentUser)
                .text(text)
                .parentCommentId(parentCommentId)
                .replyToName(replyToName)
                .build());

        if (!post.getAuthor().getId().equals(currentUser.getId())) {
            notificationService.createNotification(
                    post.getAuthor(),
                    currentUser.getName() + " commented on your post.",
                    "/posts#post-" + post.getId()
            );
        }

        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", saved.getId());
        m.put("text", saved.getText());
        m.put("userId", currentUser.getId());
        m.put("userName", currentUser.getName());
        m.put("userAvatar", UserService.resolveProfileImageUrl(currentUser));
        m.put("createdAt", saved.getCreatedAt());
        m.put("parentCommentId", saved.getParentCommentId());
        m.put("replyToName", saved.getReplyToName());
        m.put("isAuthor", post.getAuthor() != null && post.getAuthor().getId().equals(currentUser.getId()));
        return ResponseEntity.ok(m);
    }

    @PostMapping("/{id}/save")
    @Transactional
    public ResponseEntity<Map<String, Object>> toggleSave(@PathVariable Long id) {
        User currentUser = getCurrentUser();
        Post post = postRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));

        Optional<PostBookmark> existing = postBookmarkRepository.findByPost_IdAndUser_Id(id, currentUser.getId());
        boolean saved;
        if (existing.isPresent()) {
            postBookmarkRepository.delete(existing.get());
            saved = false;
        } else {
            postBookmarkRepository.save(PostBookmark.builder().post(post).user(currentUser).build());
            saved = true;
        }
        return ResponseEntity.ok(Map.of("saved", saved));
    }

    @DeleteMapping("/{postId}/comments/{commentId}")
    @Transactional
    public ResponseEntity<Void> deleteComment(@PathVariable Long postId, @PathVariable Long commentId) {
        User currentUser = getCurrentUser();
        PostComment comment = postCommentRepository.findById(commentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Comment not found"));

        if (!comment.getPost().getId().equals(postId)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Comment does not belong to this post");
        }
        boolean isCommentOwner = comment.getUser().getId().equals(currentUser.getId());
        boolean isPostOwner = comment.getPost().getAuthor().getId().equals(currentUser.getId());
        boolean isAdmin = currentUser.getRole() == Role.ADMIN;
        if (!isCommentOwner && !isPostOwner && !isAdmin) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed to delete this comment");
        }

        postCommentRepository.delete(comment);
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<Void> deletePost(@PathVariable Long id) {
        User currentUser = getCurrentUser();
        Post post = postRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Post not found"));

        boolean isOwner = post.getAuthor().getId().equals(currentUser.getId());
        boolean isAdmin = currentUser.getRole() == Role.ADMIN;
        if (!isOwner && !isAdmin) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Not allowed to delete this post");
        }

        postLikeRepository.deleteByPost_Id(id);
        postCommentRepository.deleteByPost_Id(id);
        postBookmarkRepository.deleteByPost_Id(id);
        postRepository.delete(post);
        return ResponseEntity.noContent().build();
    }

    private Map<String, Object> toPostDto(Post post, User currentUser, Set<Long> followingIds) {
        User author = post.getAuthor();
        String mediaUrl = null;
        if (post.getMediaData() != null && post.getMediaData().length > 0) {
            mediaUrl = "/api/posts/" + post.getId() + "/media";
        } else if (post.getExternalMediaUrl() != null && !post.getExternalMediaUrl().isBlank()) {
            mediaUrl = post.getExternalMediaUrl();
        }

        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", post.getId());
        dto.put("caption", post.getCaption());
        dto.put("mediaType", post.getMediaType());
        dto.put("mediaUrl", mediaUrl);
        dto.put("authorId", author.getId());
        dto.put("authorName", author.getName());
        dto.put("authorAvatar", UserService.resolveProfileImageUrl(author));
        dto.put("followingAuthor", followingIds.contains(author.getId()));
        dto.put("likeCount", postLikeRepository.countByPost_Id(post.getId()));
        dto.put("likedByCurrentUser", postLikeRepository.findByPost_IdAndUser_Id(post.getId(), currentUser.getId()).isPresent());
        dto.put("savedByCurrentUser", postBookmarkRepository.findByPost_IdAndUser_Id(post.getId(), currentUser.getId()).isPresent());
        dto.put("commentCount", postCommentRepository.countByPost_Id(post.getId()));
        dto.put("createdAt", post.getCreatedAt());
        return dto;
    }

    private User getCurrentUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
    }
}
