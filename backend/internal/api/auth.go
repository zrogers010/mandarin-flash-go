package api

import (
	"database/sql"
	"fmt"
	"log"
	"net/http"
	"strings"
	"time"

	"chinese-learning/internal/auth"
	"chinese-learning/internal/config"
	"chinese-learning/internal/database"
	"chinese-learning/internal/models"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// AuthHandler handles authentication requests
type AuthHandler struct {
	userService  *models.UserService
	tokenService *auth.TokenService
	emailService *auth.EmailService
	userRepo     models.UserRepository
}

// NewAuthHandler creates a new authentication handler
func NewAuthHandler(db *sql.DB, cfg *config.Config) *AuthHandler {
	userRepo := database.NewUserRepository(db)
	userService := models.NewUserService(userRepo)
	tokenService := auth.NewTokenService(cfg)
	emailService := auth.NewEmailService(cfg)

	return &AuthHandler{
		userService:  userService,
		tokenService: tokenService,
		emailService: emailService,
		userRepo:     userRepo,
	}
}

// SignupRequest represents a signup request
type SignupRequest struct {
	Email    string  `json:"email" binding:"required,email"`
	Password string  `json:"password" binding:"required,min=8"`
	Username *string `json:"username"`
	Timezone string  `json:"timezone"` // IANA timezone, e.g. "America/Los_Angeles"
}

// LoginRequest represents a login request
type LoginRequest struct {
	Email    string `json:"email" binding:"required,email"`
	Password string `json:"password" binding:"required"`
	Timezone string `json:"timezone"` // IANA timezone, quietly update if changed
}

// PasswordResetRequest represents a password reset request
type PasswordResetRequest struct {
	Email string `json:"email" binding:"required,email"`
}

// PasswordResetConfirmRequest represents a password reset confirmation request
type PasswordResetConfirmRequest struct {
	Token    string `json:"token" binding:"required"`
	Password string `json:"password" binding:"required,min=8"`
}

// PasswordResetValidateRequest represents a password reset token validation request
type PasswordResetValidateRequest struct {
	Token string `form:"token" binding:"required"`
}

// EmailVerificationRequest represents an email verification request
type EmailVerificationRequest struct {
	Token string `json:"token" binding:"required"`
}

// RefreshTokenRequest represents a token refresh request
type RefreshTokenRequest struct {
	RefreshToken string `json:"refresh_token" binding:"required"`
}

// AuthResponse represents an authentication response
type AuthResponse struct {
	AccessToken  string       `json:"access_token"`
	RefreshToken string       `json:"refresh_token"`
	User         *models.User `json:"user"`
	ExpiresIn    int          `json:"expires_in"`
}

// Signup handles user registration
func (ah *AuthHandler) Signup(c *gin.Context) {
	var req SignupRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request data",
			"details": err.Error(),
		})
		return
	}

	// Normalize email to lowercase and trim whitespace
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))

	if err := auth.ValidatePasswordLength(req.Password); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Validate timezone (falls back to UTC if invalid)
	timezone := "UTC"
	if req.Timezone != "" {
		if _, err := time.LoadLocation(req.Timezone); err == nil {
			timezone = req.Timezone
		}
	}

	// Always hash first so existing-email and new-email paths have similar timing.
	hashedPassword, err := auth.HashPassword(req.Password)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Do not reveal whether the email is already registered.
	existingUser, err := ah.userService.GetUserByEmail(req.Email)
	if err == nil && existingUser != nil {
		c.JSON(http.StatusCreated, gin.H{
			"message": "User created successfully. Please check your email for verification instructions.",
			"user": gin.H{
				"email":       req.Email,
				"username":    req.Username,
				"is_verified": false,
			},
		})
		return
	}

	// Create the user
	user := &models.User{
		ID:           uuid.New(),
		Email:        req.Email,
		Username:     req.Username,
		PasswordHash: hashedPassword,
		IsVerified:   false,
		IsActive:     true,
	}

	if err := ah.userService.CreateUser(user); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to create user",
		})
		return
	}

	// Update timezone (field exists from migration 009)
	if err := ah.userRepo.UpdateTimezone(user.ID, timezone); err != nil {
		log.Printf("[Signup] Failed to set timezone for user %s: %v", user.ID, err)
		// Don't fail signup if timezone update fails
	}

	// Generate email verification token
	verificationToken, err := auth.GenerateSecureToken()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to generate verification token",
		})
		return
	}

	// Store verification token
	emailToken := &models.EmailVerificationToken{
		ID:        uuid.New(),
		UserID:    user.ID,
		Token:     verificationToken,
		ExpiresAt: time.Now().Add(24 * time.Hour),
		CreatedAt: time.Now(),
	}

	if err := ah.userRepo.CreateEmailVerificationToken(emailToken); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to create verification token",
		})
		return
	}

	// Send verification email
	if err := ah.emailService.SendEmailVerification(user.Email, user.DisplayName(), verificationToken); err != nil {
		log.Printf("ERROR: Failed to send verification email to %s: %v", user.Email, err)
	}

	// Issue a session so the client can land in onboarding without a second
	// /auth/login (which raced ProtectedRoute and could bounce to /login).
	session, err := ah.issueSession(c, user, "")
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to create session",
		})
		return
	}

	c.JSON(http.StatusCreated, gin.H{
		"message":             "User created successfully. Please check your email for verification instructions.",
		"access_token":        session.AccessToken,
		"refresh_token":       session.RefreshToken,
		"user":                session.User,
		"expires_in":          session.ExpiresIn,
		"onboarding_required": true,
	})
}

// Login handles user authentication
func (ah *AuthHandler) Login(c *gin.Context) {
	var req LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request data",
			"details": err.Error(),
		})
		return
	}

	// Normalize email to lowercase and trim whitespace
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))

	// For login, only validate length (not strength) to allow legacy passwords
	if err := auth.ValidatePasswordLength(req.Password); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	const invalidLogin = "Invalid email or password"

	// Get user by email
	user, err := ah.userService.GetUserByEmail(req.Email)
	if err != nil || user == nil || !user.IsActive {
		// Same bcrypt cost as a real password check so unknown/deactivated
		// emails are not distinguishable by timing or error copy.
		_ = auth.VerifyPassword(req.Password, auth.DummyPasswordHash)
		c.JSON(http.StatusUnauthorized, gin.H{"error": invalidLogin})
		return
	}

	if err := auth.VerifyPassword(req.Password, user.PasswordHash); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": invalidLogin})
		return
	}

	session, err := ah.issueSession(c, user, req.Timezone)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": err.Error(),
		})
		return
	}

	c.JSON(http.StatusOK, session)
}

// issueSession creates access/refresh tokens and a server session for user.
func (ah *AuthHandler) issueSession(c *gin.Context, user *models.User, timezone string) (*AuthResponse, error) {
	accessToken, err := ah.tokenService.GenerateAccessToken(user.ID, user.Email, user.IsVerified)
	if err != nil {
		return nil, fmt.Errorf("failed to generate access token")
	}

	refreshToken, err := ah.tokenService.GenerateRefreshToken(user.ID)
	if err != nil {
		return nil, fmt.Errorf("failed to generate refresh token")
	}

	if err := ah.userService.UpdateLastLogin(user.ID); err != nil {
		log.Printf("[issueSession] Failed to update last login for %s: %v", user.ID, err)
	}

	if timezone != "" {
		if _, err := time.LoadLocation(timezone); err == nil {
			if err := ah.userRepo.UpdateTimezone(user.ID, timezone); err != nil {
				log.Printf("[issueSession] Failed to update timezone for user %s: %v", user.ID, err)
			}
		}
	}

	clientIP := c.ClientIP()
	userAgent := c.GetHeader("User-Agent")
	session := &models.UserSession{
		ID:        uuid.New(),
		UserID:    user.ID,
		TokenHash: auth.HashToken(refreshToken),
		ExpiresAt: time.Now().Add(7 * 24 * time.Hour),
		IPAddress: &clientIP,
		UserAgent: &userAgent,
		CreatedAt: time.Now(),
	}
	if err := ah.userRepo.CreateSession(session); err != nil {
		log.Printf("[issueSession] Failed to persist session for %s: %v", user.ID, err)
	}

	return &AuthResponse{
		AccessToken:  accessToken,
		RefreshToken: refreshToken,
		User:         user,
		ExpiresIn:    900,
	}, nil
}

// Logout handles user logout by invalidating the session
func (ah *AuthHandler) Logout(c *gin.Context) {
	var req struct {
		RefreshToken string `json:"refresh_token"`
	}

	// Try to parse the body; if no body, try to invalidate based on auth header
	if err := c.ShouldBindJSON(&req); err == nil && req.RefreshToken != "" {
		// Delete session by token hash
		tokenHash := auth.HashToken(req.RefreshToken)
		if err := ah.userRepo.DeleteSession(tokenHash); err != nil {
			// Session may have already expired / been cleaned up — that's fine
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Logged out successfully",
	})
}

// RefreshToken handles token refresh — exchanges a valid refresh token for a new access token
func (ah *AuthHandler) RefreshToken(c *gin.Context) {
	var req RefreshTokenRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request data",
			"details": err.Error(),
		})
		return
	}

	// Validate the refresh token JWT
	claims, err := ah.tokenService.ValidateToken(req.RefreshToken)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "Invalid or expired refresh token",
		})
		return
	}

	// Enforce token type: only refresh tokens are allowed for token refresh
	if claims.Type != auth.TokenTypeRefresh {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "Invalid token type — access tokens cannot be refreshed",
		})
		return
	}

	// Look up the session in the database
	tokenHash := auth.HashToken(req.RefreshToken)
	session, err := ah.userRepo.GetSessionByTokenHash(tokenHash)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "Session not found — please log in again",
		})
		return
	}

	// Check if session is expired
	if time.Now().After(session.ExpiresAt) {
		// Clean up the expired session
		_ = ah.userRepo.DeleteSession(tokenHash)
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "Session expired — please log in again",
		})
		return
	}

	// Get the user
	user, err := ah.userService.GetUserByID(claims.UserID)
	if err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "User not found",
		})
		return
	}

	// Check if user is still active
	if !user.IsActive {
		_ = ah.userRepo.DeleteSession(tokenHash)
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "Account is deactivated",
		})
		return
	}

	// Generate a new access token
	newAccessToken, err := ah.tokenService.GenerateAccessToken(user.ID, user.Email, user.IsVerified)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to generate access token",
		})
		return
	}

	// Rotate the refresh token: issue a new one, replace the session, and
	// invalidate the old token. This limits the window of a leaked refresh
	// token and lets a stolen-then-reused old token be rejected.
	newRefreshToken, err := ah.tokenService.GenerateRefreshToken(user.ID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to generate refresh token",
		})
		return
	}

	clientIP := c.ClientIP()
	userAgent := c.GetHeader("User-Agent")
	newSession := &models.UserSession{
		ID:        uuid.New(),
		UserID:    user.ID,
		TokenHash: auth.HashToken(newRefreshToken),
		ExpiresAt: session.ExpiresAt, // preserve absolute expiry (no indefinite extension)
		IPAddress: &clientIP,
		UserAgent: &userAgent,
		CreatedAt: time.Now(),
	}
	if err := ah.userRepo.CreateSession(newSession); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to rotate session",
		})
		return
	}
	// Best-effort removal of the old session now that the new one exists
	_ = ah.userRepo.DeleteSession(tokenHash)

	c.JSON(http.StatusOK, gin.H{
		"access_token":  newAccessToken,
		"refresh_token": newRefreshToken,
		"expires_in":    900, // 15 minutes
	})
}

// RequestPasswordReset handles password reset requests
func (ah *AuthHandler) RequestPasswordReset(c *gin.Context) {
	var req PasswordResetRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request data",
			"details": err.Error(),
		})
		return
	}

	// Normalize email to lowercase and trim whitespace
	req.Email = strings.ToLower(strings.TrimSpace(req.Email))

	// Get user by email
	user, err := ah.userService.GetUserByEmail(req.Email)
	if err != nil {
		// Don't reveal if user exists or not for security
		c.JSON(http.StatusOK, gin.H{
			"message": "If an account with that email exists, a password reset link has been sent.",
		})
		return
	}

	// Check if user is active
	if !user.IsActive {
		c.JSON(http.StatusOK, gin.H{
			"message": "If an account with that email exists, a password reset link has been sent.",
		})
		return
	}

	// Generate password reset token
	resetToken, err := auth.GenerateSecureToken()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to generate reset token",
		})
		return
	}

	if err := ah.userRepo.InvalidateUnusedPasswordResetTokens(user.ID); err != nil {
		log.Printf("ERROR: Failed to invalidate older reset tokens for %s: %v", user.ID, err)
	}

	// Store hashed reset token (raw value is emailed)
	passwordToken := &models.PasswordResetToken{
		ID:        uuid.New(),
		UserID:    user.ID,
		Token:     resetToken,
		ExpiresAt: time.Now().Add(1 * time.Hour), // Token expires in 1 hour
		CreatedAt: time.Now(),
	}

	if err := ah.userRepo.CreatePasswordResetToken(passwordToken); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to create reset token",
		})
		return
	}

	// Send password reset email
	if err := ah.emailService.SendPasswordReset(user.Email, user.DisplayName(), resetToken); err != nil {
		log.Printf("ERROR: Failed to send password reset email to %s: %v", user.Email, err)
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "If an account with that email exists, a password reset link has been sent.",
	})
}

// ValidatePasswordResetToken checks if a reset token is valid without consuming it
func (ah *AuthHandler) ValidatePasswordResetToken(c *gin.Context) {
	var req PasswordResetValidateRequest
	if err := c.ShouldBindQuery(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request",
			"details": err.Error(),
		})
		return
	}

	// Try to find the token (without consuming it)
	resetToken, err := ah.userRepo.GetPasswordResetToken(req.Token)
	if err != nil || resetToken == nil {
		// Generic error - don't reveal if token exists or not
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Invalid or expired reset token",
		})
		return
	}

	// Check if token is expired
	if time.Now().After(resetToken.ExpiresAt) {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Invalid or expired reset token",
		})
		return
	}

	// Check if token has already been used
	if resetToken.UsedAt != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Invalid or expired reset token",
		})
		return
	}

	// Token is valid
	c.JSON(http.StatusOK, gin.H{
		"valid": true,
	})
}

// ConfirmPasswordReset handles password reset confirmation
func (ah *AuthHandler) ConfirmPasswordReset(c *gin.Context) {
	var req PasswordResetConfirmRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request data",
			"details": err.Error(),
		})
		return
	}

	if err := auth.ValidatePasswordStrength(req.Password); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Atomically consume the token (hash or outstanding plaintext).
	resetToken, err := ah.userRepo.ConsumePasswordResetToken(req.Token)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Invalid or expired reset token",
		})
		return
	}

	// Get the user
	user, err := ah.userService.GetUserByID(resetToken.UserID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "User not found",
		})
		return
	}

	// Hash the new password
	hashedPassword, err := auth.HashPassword(req.Password)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to process password",
		})
		return
	}

	// Update user password
	user.PasswordHash = hashedPassword
	if err := ah.userService.UpdateUser(user); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to update password",
		})
		return
	}

	// Invalidate all user sessions for security
	if err := ah.userRepo.DeleteUserSessions(user.ID); err != nil {
		// Log error but don't fail the request
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Password has been reset successfully",
	})
}

// VerifyEmail handles email verification
func (ah *AuthHandler) VerifyEmail(c *gin.Context) {
	var req EmailVerificationRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request data",
			"details": err.Error(),
		})
		return
	}

	if existing, err := ah.userRepo.GetEmailVerificationToken(req.Token); err == nil && existing.UsedAt != nil {
		c.JSON(http.StatusOK, gin.H{
			"message": "Email has already been verified",
		})
		return
	}

	verificationToken, err := ah.userRepo.ConsumeEmailVerificationToken(req.Token)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Invalid or expired verification token",
		})
		return
	}

	if err := ah.userService.VerifyUserEmail(verificationToken.UserID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to verify email",
		})
		return
	}

	if user, err := ah.userService.GetUserByID(verificationToken.UserID); err == nil && user != nil {
		if err := ah.emailService.SendWelcomeEmail(user.Email, user.DisplayName()); err != nil {
			log.Printf("ERROR: Failed to send welcome email to %s: %v", user.Email, err)
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Email has been verified successfully",
	})
}

// GetProfile returns the current user's profile
func (ah *AuthHandler) GetProfile(c *gin.Context) {
	user, exists := c.Get("user")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "User not authenticated",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"user": user,
	})
}

// UpdateProfile updates the current user's profile
func (ah *AuthHandler) UpdateProfile(c *gin.Context) {
	user, exists := c.Get("user")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "User not authenticated",
		})
		return
	}

	currentUser := user.(*models.User)

	var req struct {
		Username *string `json:"username"`
	}

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request data",
			"details": err.Error(),
		})
		return
	}

	// Update user fields
	if req.Username != nil {
		currentUser.Username = req.Username
	}

	if err := ah.userService.UpdateUser(currentUser); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to update profile",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Profile updated successfully",
		"user":    currentUser,
	})
}

// GetSessions returns all active sessions for the current user
func (ah *AuthHandler) GetSessions(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "User not authenticated",
		})
		return
	}

	sessions, err := ah.userRepo.GetUserSessions(userID.(uuid.UUID))
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to retrieve sessions",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"sessions": sessions,
		"count":    len(sessions),
	})
}

// RevokeSession revokes a specific session by ID
func (ah *AuthHandler) RevokeSession(c *gin.Context) {
	userID, exists := c.Get("user_id")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "User not authenticated",
		})
		return
	}

	sessionID := c.Param("id")
	parsedSessionID, err := uuid.Parse(sessionID)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Invalid session ID",
		})
		return
	}

	// Delete the session (only if it belongs to the current user)
	if err := ah.userRepo.DeleteSessionByID(parsedSessionID, userID.(uuid.UUID)); err != nil {
		c.JSON(http.StatusNotFound, gin.H{
			"error": "Session not found",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Session revoked successfully",
	})
}

// ResendVerification resends the email verification email
func (ah *AuthHandler) ResendVerification(c *gin.Context) {
	user, exists := c.Get("user")
	if !exists {
		c.JSON(http.StatusUnauthorized, gin.H{
			"error": "User not authenticated",
		})
		return
	}

	currentUser := user.(*models.User)

	if currentUser.IsVerified {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "Email is already verified",
		})
		return
	}

	// Generate new verification token
	verificationToken, err := auth.GenerateSecureToken()
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to generate verification token",
		})
		return
	}

	// Store verification token
	emailToken := &models.EmailVerificationToken{
		ID:        uuid.New(),
		UserID:    currentUser.ID,
		Token:     verificationToken,
		ExpiresAt: time.Now().Add(24 * time.Hour),
		CreatedAt: time.Now(),
	}

	if err := ah.userRepo.CreateEmailVerificationToken(emailToken); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to create verification token",
		})
		return
	}

	// Send verification email
	if err := ah.emailService.SendEmailVerification(currentUser.Email, currentUser.DisplayName(), verificationToken); err != nil {
		log.Printf("ERROR: Failed to send verification email to %s: %v", currentUser.Email, err)
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to send verification email",
		})
		return
	}

	c.JSON(http.StatusOK, gin.H{
		"message": "Verification email sent. Please check your inbox.",
	})
}

// CompleteOnboarding handles POST /api/v1/auth/onboarding
func (ah *AuthHandler) CompleteOnboarding(c *gin.Context) {
	userID := c.MustGet("user_id").(uuid.UUID)
	user := c.MustGet("user").(*models.User)

	var req models.OnboardingRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{
			"error":   "Invalid request data",
			"details": err.Error(),
		})
		return
	}

	// Validate daily minutes goal
	validGoals := []int{5, 10, 15, 20, 30, 60}
	validGoal := false
	for _, g := range validGoals {
		if req.DailyMinutesGoal == g {
			validGoal = true
			break
		}
	}
	if !validGoal {
		req.DailyMinutesGoal = 15 // Default to 15 minutes
	}

	// Validate and update timezone if provided
	if req.Timezone != "" {
		if _, err := time.LoadLocation(req.Timezone); err == nil {
			if err := ah.userRepo.UpdateTimezone(userID, req.Timezone); err != nil {
				log.Printf("[CompleteOnboarding] Failed to update timezone for user %s: %v", userID, err)
			}
		}
	}

	// Update user with onboarding data
	if err := ah.userRepo.CompleteOnboarding(userID, &req); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to save onboarding data",
		})
		return
	}

	// Track onboarding completion event
	log.Printf("User %s completed onboarding: goal=%s, current_level=%v, daily_goal=%d",
		userID, req.LearningGoal, req.CurrentHSKLevel, req.DailyMinutesGoal)

	c.JSON(http.StatusOK, gin.H{
		"message": "Onboarding completed successfully",
		"user": gin.H{
			"id":                   user.ID,
			"email":                user.Email,
			"onboarding_completed": true,
			"learning_goal":        req.LearningGoal,
			"current_hsk_level":    req.CurrentHSKLevel,
			"daily_minutes_goal":   req.DailyMinutesGoal,
		},
	})
}

// GetDailyStats handles GET /api/v1/auth/daily-stats
func (ah *AuthHandler) GetDailyStats(c *gin.Context) {
	userID := c.MustGet("user_id").(uuid.UUID)

	stats, err := ah.userRepo.GetDailyStats(userID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{
			"error": "Failed to get daily stats",
		})
		return
	}

	c.JSON(http.StatusOK, stats)
}
