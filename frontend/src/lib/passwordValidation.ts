export interface PasswordValidationResult {
  isValid: boolean
  errors: string[]
  hasMinLength: boolean
  hasMaxLength: boolean
  hasUpperCase: boolean
  hasLowerCase: boolean
  hasNumber: boolean
  hasSpecialChar: boolean
}

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_LENGTH = 72 // bcrypt limit

export function validatePassword(password: string): PasswordValidationResult {
  const errors: string[] = []
  
  const hasMinLength = password.length >= PASSWORD_MIN_LENGTH
  const hasMaxLength = password.length <= PASSWORD_MAX_LENGTH
  const hasUpperCase = /[A-Z]/.test(password)
  const hasLowerCase = /[a-z]/.test(password)
  const hasNumber = /\d/.test(password)
  const hasSpecialChar = /[^a-zA-Z0-9]/.test(password)

  if (!hasMinLength) errors.push(`At least ${PASSWORD_MIN_LENGTH} characters`)
  if (!hasMaxLength) errors.push(`At most ${PASSWORD_MAX_LENGTH} characters`)
  if (!hasUpperCase) errors.push('One uppercase letter')
  if (!hasLowerCase) errors.push('One lowercase letter')
  if (!hasNumber) errors.push('One number')
  if (!hasSpecialChar) errors.push('One special character')

  return {
    isValid: errors.length === 0,
    errors,
    hasMinLength,
    hasMaxLength,
    hasUpperCase,
    hasLowerCase,
    hasNumber,
    hasSpecialChar
  }
}

export function getPasswordRequirementsText(): string {
  return `Password must be at least ${PASSWORD_MIN_LENGTH} characters and include uppercase, lowercase, number, and special character.`
}
