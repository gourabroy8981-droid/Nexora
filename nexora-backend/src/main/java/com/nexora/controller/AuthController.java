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

    // =========================
    // ✉️ EMAIL VERIFICATION & GOOGLE OAUTH
    // =========================
    @PostMapping("/verify-email")
    public ResponseEntity<String> verifyEmail(@RequestBody java.util.Map<String, String> body) {
        String email = body != null ? body.get("email") : null;
        String otp = body != null ? body.get("otp") : null;
        return ResponseEntity.ok(userService.verifyEmail(email, otp));
    }

    @PostMapping("/resend-verification")
    public ResponseEntity<String> resendVerification(@RequestBody java.util.Map<String, String> body) {
        String email = body != null ? body.get("email") : null;
        return ResponseEntity.ok(userService.resendVerificationOtp(email));
    }

    @PostMapping("/google")
    public ResponseEntity<LoginResponse> googleLogin(@RequestBody java.util.Map<String, String> body) {
        String idToken = body != null ? body.get("idToken") : null;
        return ResponseEntity.ok(userService.googleLogin(idToken));
    }
}