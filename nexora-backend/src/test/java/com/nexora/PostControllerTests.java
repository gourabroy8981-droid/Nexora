package com.nexora;

import com.nexora.config.JwtUtil;
import com.nexora.entity.Role;
import com.nexora.entity.User;
import com.nexora.repository.UserRepository;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@Transactional
class PostControllerTests {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    @Qualifier("springSecurityFilterChain")
    private Filter springSecurityFilterChain;

    private MockMvc mockMvc;

    @BeforeEach
    void setup() {
        mockMvc = MockMvcBuilders
                .webAppContextSetup(context)
                .addFilters(springSecurityFilterChain)
                .build();
    }

    @Test
    void createsPostLikesCommentsSavesAndDeletes() throws Exception {
        long ts = System.currentTimeMillis();
        User author = userRepository.save(User.builder()
                .name("PostAuthor-" + ts)
                .email("post-author-" + ts + "@nexora.local")
                .password(passwordEncoder.encode("secret"))
                .role(Role.USER)
                .isActive(true)
                .build());

        String token = jwtUtil.generateToken(author);
        MockMultipartFile img = new MockMultipartFile(
                "file", "setup.png", "image/png", new byte[]{1, 2, 3, 4}
        );

        MvcResult created = mockMvc.perform(multipart("/api/posts")
                        .file(img)
                        .param("caption", "My coding setup!")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mediaType").value("IMAGE"))
                .andExpect(jsonPath("$.caption").value("My coding setup!"))
                .andReturn();

        String body = created.getResponse().getContentAsString();
        String idStr = body.replaceAll(".*\"id\":(\\d+).*", "$1");
        long postId = Long.parseLong(idStr);

        mockMvc.perform(post("/api/posts/" + postId + "/like")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liked").value(true))
                .andExpect(jsonPath("$.likeCount").value(1));

        mockMvc.perform(post("/api/posts/" + postId + "/save")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.saved").value(true));

        MvcResult commentRes = mockMvc.perform(post("/api/posts/" + postId + "/comments")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"text\": \"Awesome!\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.text").value("Awesome!"))
                .andReturn();

        String cBody = commentRes.getResponse().getContentAsString();
        long commentId = Long.parseLong(cBody.replaceAll(".*\"id\":(\\d+).*", "$1"));

        mockMvc.perform(delete("/api/posts/" + postId + "/comments/" + commentId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/posts/user/" + author.getId())
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(postId));

        mockMvc.perform(delete("/api/posts/" + postId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
    }
}
