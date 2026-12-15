package com.nexora.repository;

import com.nexora.entity.PostBookmark;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PostBookmarkRepository extends JpaRepository<PostBookmark, Long> {
    Optional<PostBookmark> findByPost_IdAndUser_Id(Long postId, Long userId);
    List<PostBookmark> findByUser_IdOrderByIdDesc(Long userId);
    void deleteByPost_Id(Long postId);
}
