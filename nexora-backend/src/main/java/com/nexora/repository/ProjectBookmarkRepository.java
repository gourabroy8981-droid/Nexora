package com.nexora.repository;

import com.nexora.entity.ProjectBookmark;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProjectBookmarkRepository extends JpaRepository<ProjectBookmark, Long> {

    Optional<ProjectBookmark> findByUser_IdAndProject_Id(Long userId, Long projectId);

    List<ProjectBookmark> findByUser_IdOrderByCreatedAtDesc(Long userId);

    void deleteByProject_Id(Long projectId);
}
