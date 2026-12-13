package com.nexora.controller;

import com.nexora.dto.ForgotPasswordRequest;
import com.nexora.dto.LoginRequest;
import com.nexora.dto.LoginResponse;
import com.nexora.dto.RegisterRequest;
import com.nexora.dto.ResetPasswordRequest;
import com.nexora.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@CrossOrigin(origins = {"http://localhost:3000", "http://localhost:5173", "http://127.0.0.1:5173"})
public class AuthController {

    private final UserService userService;

    // =========================
    // 📝 REGISTER USER
    // =========================
    @PostMapping("/register")
    public ResponseEntity<String> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.ok(userService.register(request));
    }

    // =========================
    // 🔐 USER LOGIN
    // =========================
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(userService.login(request));
    }

    // =========================
    // 👨‍💼 ADMIN LOGIN
    // =========================
    @PostMapping("/admin-login")
    public ResponseEntity<LoginResponse> adminLogin(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(userService.adminLogin(request));
    }

    // =========================
    // 🔑 FORGOT / RESET PASSWORD
    // =========================
    @PostMapping("/forgot-password")
    public ResponseEntity<String> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        return ResponseEntity.ok(userService.forgotPassword(request.getEmail()));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<String> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        return ResponseEntity.ok(userService.resetPassword(request));
    }
}