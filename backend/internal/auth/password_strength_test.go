package auth

import (
	"strings"
	"testing"
)

func TestValidatePasswordStrength(t *testing.T) {
	tests := []struct {
		name      string
		password  string
		wantError bool
		errorMsg  string
	}{
		{
			name:      "valid password with all requirements",
			password:  "Password123!",
			wantError: false,
		},
		{
			name:      "valid password with different special char",
			password:  "MyPass@word99",
			wantError: false,
		},
		{
			name:      "too short",
			password:  "Pass1!",
			wantError: true,
			errorMsg:  "at least 8 characters",
		},
		{
			name:      "too long",
			password:  strings.Repeat("a", MaxPasswordBytes+1),
			wantError: true,
			errorMsg:  "at most 72 characters",
		},
		{
			name:      "no uppercase",
			password:  "password123!",
			wantError: true,
			errorMsg:  "one uppercase letter",
		},
		{
			name:      "no lowercase",
			password:  "PASSWORD123!",
			wantError: true,
			errorMsg:  "one lowercase letter",
		},
		{
			name:      "no number",
			password:  "Password!",
			wantError: true,
			errorMsg:  "one number",
		},
		{
			name:      "no special character",
			password:  "Password123",
			wantError: true,
			errorMsg:  "one special character",
		},
		{
			name:      "at minimum length exactly",
			password:  "Pass123!",
			wantError: false,
		},
		{
			name:      "at maximum length exactly",
			password:  func() string {
				// Build exactly 72 bytes: P + 64 a's + sword1!
				pw := "P" + strings.Repeat("a", MaxPasswordBytes-8) + "sword1!"
				if len(pw) != MaxPasswordBytes {
					panic("test password must be exactly 72 bytes")
				}
				return pw
			}(),
			wantError: false,
		},
		{
			name:      "empty password",
			password:  "",
			wantError: true,
			errorMsg:  "at least 8 characters",
		},
		{
			name:      "multiple failures",
			password:  "abc",
			wantError: true,
			errorMsg:  "one uppercase letter",
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			err := ValidatePasswordStrength(tt.password)
			
			if tt.wantError {
				if err == nil {
					t.Errorf("ValidatePasswordStrength(%q) expected error, got nil", tt.password)
					return
				}
				if tt.errorMsg != "" && !strings.Contains(err.Error(), tt.errorMsg) {
					t.Errorf("ValidatePasswordStrength(%q) error = %v, want error containing %q", tt.password, err, tt.errorMsg)
				}
			} else {
				if err != nil {
					t.Errorf("ValidatePasswordStrength(%q) unexpected error: %v", tt.password, err)
				}
			}
		})
	}
}

func TestHashPasswordEnforcesStrength(t *testing.T) {
	// HashPassword should call ValidatePasswordStrength
	weakPassword := "weak"
	_, err := HashPassword(weakPassword)
	if err == nil {
		t.Error("HashPassword should reject weak password")
	}

	strongPassword := "StrongPass123!"
	_, err = HashPassword(strongPassword)
	if err != nil {
		t.Errorf("HashPassword should accept strong password, got error: %v", err)
	}
}

func TestVariousSpecialCharacters(t *testing.T) {
	specialChars := []string{"!", "@", "#", "$", "%", "^", "&", "*", "(", ")", "-", "_", "=", "+", "[", "]", "{", "}", "|", ";", ":", ",", ".", "<", ">", "?", "/"}
	
	for _, char := range specialChars {
		password := "Password123" + char
		err := ValidatePasswordStrength(password)
		if err != nil {
			t.Errorf("ValidatePasswordStrength should accept special char %q, got error: %v", char, err)
		}
	}
}
