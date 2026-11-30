import { describe, it, expect } from 'vitest';
import { validatePassword, PASSWORD_MIN_LENGTH, PASSWORD_MAX_LENGTH } from '../passwordValidation';

describe('validatePassword', () => {
  it('should accept a valid password', () => {
    const result = validatePassword('Password123!');
    expect(result.isValid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.hasMinLength).toBe(true);
    expect(result.hasMaxLength).toBe(true);
    expect(result.hasUpperCase).toBe(true);
    expect(result.hasLowerCase).toBe(true);
    expect(result.hasNumber).toBe(true);
    expect(result.hasSpecialChar).toBe(true);
  });

  it('should reject password shorter than minimum length', () => {
    const result = validatePassword('Pass1!');
    expect(result.isValid).toBe(false);
    expect(result.hasMinLength).toBe(false);
    expect(result.errors).toContain(`At least ${PASSWORD_MIN_LENGTH} characters`);
  });

  it('should reject password longer than maximum length', () => {
    const longPassword = 'P'.repeat(PASSWORD_MAX_LENGTH + 1) + 'assword1!';
    const result = validatePassword(longPassword);
    expect(result.isValid).toBe(false);
    expect(result.hasMaxLength).toBe(false);
    expect(result.errors).toContain(`At most ${PASSWORD_MAX_LENGTH} characters`);
  });

  it('should reject password without uppercase letter', () => {
    const result = validatePassword('password123!');
    expect(result.isValid).toBe(false);
    expect(result.hasUpperCase).toBe(false);
    expect(result.errors).toContain('One uppercase letter');
  });

  it('should reject password without lowercase letter', () => {
    const result = validatePassword('PASSWORD123!');
    expect(result.isValid).toBe(false);
    expect(result.hasLowerCase).toBe(false);
    expect(result.errors).toContain('One lowercase letter');
  });

  it('should reject password without number', () => {
    const result = validatePassword('Password!');
    expect(result.isValid).toBe(false);
    expect(result.hasNumber).toBe(false);
    expect(result.errors).toContain('One number');
  });

  it('should reject password without special character', () => {
    const result = validatePassword('Password123');
    expect(result.isValid).toBe(false);
    expect(result.hasSpecialChar).toBe(false);
    expect(result.errors).toContain('One special character');
  });

  it('should handle empty password', () => {
    const result = validatePassword('');
    expect(result.isValid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('should accept password at minimum length', () => {
    const result = validatePassword('Pass123!');
    expect(result.isValid).toBe(true);
    expect(result.hasMinLength).toBe(true);
  });

  it('should accept password at maximum length', () => {
    // Build a password of exactly PASSWORD_MAX_LENGTH chars
    const passwordParts = 'Password1!'; // 10 chars
    const password = passwordParts + 'a'.repeat(PASSWORD_MAX_LENGTH - passwordParts.length);
    expect(password.length).toBe(PASSWORD_MAX_LENGTH);
    const result = validatePassword(password);
    expect(result.isValid).toBe(true);
    expect(result.hasMaxLength).toBe(true);
  });

  it('should accept various special characters', () => {
    const specialChars = ['!', '@', '#', '$', '%', '^', '&', '*', '(', ')', '-', '_', '=', '+', '[', ']', '{', '}', '|', ';', ':', ',', '.', '<', '>', '?', '/'];
    
    specialChars.forEach(char => {
      const result = validatePassword(`Password123${char}`);
      expect(result.isValid).toBe(true);
      expect(result.hasSpecialChar).toBe(true);
    });
  });

  it('should accumulate all validation errors', () => {
    const result = validatePassword('abc');
    expect(result.isValid).toBe(false);
    expect(result.errors).toContain(`At least ${PASSWORD_MIN_LENGTH} characters`);
    expect(result.errors).toContain('One uppercase letter');
    expect(result.errors).toContain('One number');
    expect(result.errors).toContain('One special character');
  });
});
