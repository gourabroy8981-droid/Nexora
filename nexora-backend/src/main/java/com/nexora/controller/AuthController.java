package com.nexora.controller;

import com.nexora.config.JwtUtil;
import com.nexora.dto.ForgotPasswordRequest;
import com.nexora.dto.LoginRequest;
import com.nexora.dto.LoginResponse;
import com.nexora.dto.RegisterRequest;
import com.nexora.dto.ResetPasswordRequest;
import com.nexora.entity.User;
import com.nexora.repository.UserRepository;
import com.nexora.service.UserService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final UserService userService;
    private final JwtUtil jwtUtil;
    private final UserRepository userRepository;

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

    @PostMapping("/refresh")
    public ResponseEntity<LoginResponse> refreshToken(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing token");
        }
        String token = authHeader.substring(7).trim();
        try {
            String email = jwtUtil.extractUsername(token);
            User user = userRepository.findByEmail(email)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "User not found"));
            if (user.isDeleted() || !user.isActive() || user.isLocked()) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account inactive or locked");
            }
            return ResponseEntity.ok(new LoginResponse(jwtUtil.generateToken(user), user.getId()));
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid or expired token");
        }
    }
}