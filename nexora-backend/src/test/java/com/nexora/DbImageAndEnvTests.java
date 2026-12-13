package com.nexora;

import com.nexora.config.JwtUtil;
import com.nexora.entity.Project;
import com.nexora.entity.Role;
import com.nexora.entity.User;
import com.nexora.repository.ProjectRepository;
import com.nexora.repository.UserRepository;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import java.nio.charset.StandardCharsets;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class DbImageAndEnvTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ProjectRepository projectRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter springSecurityFilterChain;

    @Value("${jwt.secret}")
    private String jwtSecret;

    @Value("${app.cors.allowed-origins}")
    private String allowedOrigins;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders
                .webAppContextSetup(context)
                .addFilters(springSecurityFilterChain)
                .build();
    }

    @Test
    void envConfigPropertiesAreLoaded() {
        assertNotNull(jwtSecret);
        assertFalse(jwtSecret.isBlank());
        assertNotNull(allowedOrigins);
        assertTrue(allowedOrigins.contains("http://localhost:3000"));
    }

    @Test
    void projectImageIsStoredInDbAndServedPublicly() throws Exception {
        long ts = System.currentTimeMillis();
        User owner = userRepository.save(User.builder()
                .name("ImageOwner")
                .email("img-owner-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        String token = jwtUtil.generateToken(owner);
        byte[] sampleBytes = "fake-png-binary-content".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "preview.png",
                "image/png",
                sampleBytes
        );

        mockMvc.perform(multipart("/api/projects")
                        .file(file)
                        .param("title", "DB Image Project " + ts)
                        .param("description", "Stored in MySQL LONGBLOB")
                        .param("techStack", "Spring Boot, MySQL")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        Project saved = projectRepository.findByUserId(owner.getId()).stream()
                .findFirst()
                .orElseThrow();

        assertNotNull(saved.getImageData());
        assertArrayEquals(sampleBytes, saved.getImageData());
        assertEquals("image/png", saved.getImageContentType());
        assertEquals("/api/projects/" + saved.getId() + "/image", saved.getImage());

        mockMvc.perform(get("/api/projects/" + saved.getId() + "/image"))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(content().bytes(sampleBytes));
    }

    @Test
    void userProfileImageIsStoredInDbAndServedPublicly() throws Exception {
        long ts = System.currentTimeMillis();
        User user = userRepository.save(User.builder()
                .name("AvatarUser")
                .email("avatar-user-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        String token = jwtUtil.generateToken(user);
        byte[] avatarBytes = "fake-avatar-png".getBytes(StandardCharsets.UTF_8);
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "avatar.png",
                "image/png",
                avatarBytes
        );

        mockMvc.perform(multipart(HttpMethod.PUT, "/api/users/profile")
                        .file(file)
                        .param("bio", "Updated bio with DB avatar")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        User updated = userRepository.findById(user.getId()).orElseThrow();
        assertNotNull(updated.getImageData());
        assertArrayEquals(avatarBytes, updated.getImageData());
        assertEquals("/api/users/" + updated.getId() + "/image", updated.getProfileImage());

        mockMvc.perform(get("/api/users/" + updated.getId() + "/image"))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.IMAGE_PNG))
                .andExpect(content().bytes(avatarBytes));
    }

    @Test
    void adminIsExcludedFromDevelopersAndChatUsers() throws Exception {
        long ts = System.currentTimeMillis();
        User viewer = userRepository.save(User.builder()
                .name("ViewerDev")
                .email("viewer-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        User newDev = userRepository.save(User.builder()
                .name("FreshDev-" + ts)
                .email("fresh-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        User adminUser = userRepository.save(User.builder()
                .name("HiddenAdmin-" + ts)
                .email("hidden-admin-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.ADMIN)
                .isActive(true)
                .build());

        String token = jwtUtil.generateToken(viewer);

        String directoryJson = mockMvc.perform(get("/api/users/" + viewer.getId() + "/developers")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertTrue(directoryJson.contains(newDev.getName()));
        assertFalse(directoryJson.contains(adminUser.getName()));

        String allUsersJson = mockMvc.perform(get("/api/users/all")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertTrue(allUsersJson.contains(newDev.getName()));
        assertFalse(allUsersJson.contains(adminUser.getName()));
    }
}
