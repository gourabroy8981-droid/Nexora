package com.nexora.repository;

import com.nexora.entity.Post;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PostRepository extends JpaRepository<Post, Long> {
    List<Post> findAllByOrderByCreatedAtDesc();
    List<Post> findByMediaTypeOrderByCreatedAtDesc(String mediaType);
    List<Post> findByAuthor_IdOrderByCreatedAtDesc(Long authorId);
}
