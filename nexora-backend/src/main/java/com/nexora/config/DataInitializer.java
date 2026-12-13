package com.nexora.config;

import com.nexora.entity.Role;
import com.nexora.entity.User;
import com.nexora.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
@RequiredArgsConstructor
public class DataInitializer implements CommandLineRunner {

    private final UserRepository repo;
    private final PasswordEncoder encoder;

    @Value("${app.admin.email:admin@nexora.com}")
    private String adminEmail;

    @Value("${app.admin.password:admin123}")
    private String adminPassword;

    @Override
    public void run(String... args) {

        if (repo.findByEmail(adminEmail).isEmpty()) {

            User admin = User.builder()
                    .name("Admin")
                    .email(adminEmail)
                    .password(encoder.encode(adminPassword))
                    .role(Role.ADMIN)
                    .isActive(true)
                    .isLocked(false)
                    .build();

            repo.save(admin);

            System.out.println("✅ Admin created!");
        }
    }
}