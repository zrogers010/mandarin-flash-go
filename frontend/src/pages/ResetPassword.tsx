import React, { useState, useEffect } from 'react'
import { Link, useSearchParams, useNavigate } from 'react-router-dom'
import { useAuth } from '@/contexts/AuthContext'
import { IconAlertCircle, IconArrowLeft, IconCircleCheck, IconEye, IconEyeOff, IconCircleX } from '@tabler/icons-react'
import { SEO } from '@/components/SEO'
import { stripAuthTokenFromUrl } from '@/lib/stripAuthToken'
import { validatePassword } from '@/lib/passwordValidation'

export const ResetPassword: React.FC = () => {
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [tokenValid, setTokenValid] = useState<boolean | null>(null)

  const { confirmPasswordReset } = useAuth()
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()

  const [token] = useState(() => searchParams.get('token') || stripAuthTokenFromUrl())

  useEffect(() => {
    stripAuthTokenFromUrl()
    if (!token) {
      setTokenValid(false)
      setError('Invalid or missing reset token')
      return
    }

    // Strip token from URL immediately after reading it
    if (window.location.search.includes('token=')) {
      window.history.replaceState({}, '', window.location.pathname)
    }

    // Validate token with backend before showing form (POST to prevent token leaking in logs)
    const validateToken = async () => {
      try {
        const response = await fetch('/api/v1/auth/reset-password/validate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ token }),
        })
        if (response.ok) {
          setTokenValid(true)
        } else {
          setTokenValid(false)
          setError('Invalid or expired reset token')
        }
      } catch {
        setTokenValid(false)
        setError('Unable to validate reset token')
      }
    }

    validateToken()
  }, [token])

  const passwordValidation = validatePassword(password)
  const passwordsMatch = password === confirmPassword && confirmPassword.length > 0
  const isFormValid = passwordValidation.isValid && passwordsMatch

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!isFormValid) return

    setIsLoading(true)
    setError('')
    setSuccess('')

    if (!token) {
      setError('Invalid reset token')
      setIsLoading(false)
      return
    }

    try {
      await confirmPasswordReset(token, password)
      setSuccess('Password has been reset successfully! Redirecting to login...')
      setTimeout(() => {
        navigate('/login')
      }, 2000)
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || 'Failed to reset password.'
      if (errorMsg.includes('expired') || errorMsg.includes('invalid')) {
        setTokenValid(false)
        setError('This reset link has expired or is invalid.')
      } else {
        setError(errorMsg)
      }
    } finally {
      setIsLoading(false)
    }
  }

  if (tokenValid === false) {
    return (
      <>
        <SEO title="Reset Password" noindex canonical={null} />
        <div className="bg-gradient-to-br from-emerald-50 to-teal-100 dark:from-gray-900 dark:to-gray-800 px-4 pt-6 pb-10 sm:pt-10 sm:pb-16">
          <div className="max-w-md w-full mx-auto">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 sm:p-8">
              <div className="text-center space-y-4">
                <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto">
                  <IconAlertCircle className="h-8 w-8 text-red-600" />
                </div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                  Link Expired
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  This password reset link has expired or is invalid. Please request a new one.
                </p>
                <div className="pt-4">
                  <Link
                    to="/forgot-password"
                    className="w-full inline-block bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors text-center"
                  >
                    Request New Reset Link
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <SEO title="Reset Password" noindex canonical={null} />
      <div className="bg-gradient-to-br from-emerald-50 to-teal-100 dark:from-gray-900 dark:to-gray-800 px-4 pt-6 pb-10 sm:pt-10 sm:pb-16">
        <div className="max-w-md w-full mx-auto">
          <Link
            to="/login"
            className="inline-flex items-center text-sm text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200 mb-4"
          >
            <IconArrowLeft className="h-4 w-4 mr-1" />
            Back to login
          </Link>
          <div className="text-center mb-6 sm:mb-8">
            <h1 className="text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white mb-2">
              Reset your password
            </h1>
            <p className="text-gray-600 dark:text-gray-400">
              Enter your new password below.
            </p>
          </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 sm:p-8">
        <form className="space-y-5" onSubmit={handleSubmit}>
          {error && (
            <div role="alert" className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg flex items-start gap-3">
              <IconAlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-700 dark:text-red-300">{error}</p>
            </div>
          )}
          
          {success && (
            <div role="alert" className="mb-6 p-4 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-lg flex items-start gap-3">
              <IconCircleCheck className="h-5 w-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-green-700 dark:text-green-300">{success}</p>
            </div>
          )}

          <div className="space-y-5">
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                New password
              </label>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-colors bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
                  placeholder="Enter your new password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <IconEyeOff className="h-5 w-5" /> : <IconEye className="h-5 w-5" />}
                </button>
              </div>
              
              {password && (
                <div className="mt-3 space-y-2">
                  <p className="text-xs font-medium text-gray-700 dark:text-gray-300">Password requirements:</p>
                  <div className="space-y-1">
                    {[
                      { met: passwordValidation.hasMinLength, text: 'At least 8 characters' },
                      { met: passwordValidation.hasUpperCase, text: 'One uppercase letter' },
                      { met: passwordValidation.hasLowerCase, text: 'One lowercase letter' },
                      { met: passwordValidation.hasNumber, text: 'One number' },
                      { met: passwordValidation.hasSpecialChar, text: 'One special character' }
                    ].map((req, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs">
                        {req.met ? (
                          <IconCircleCheck className="h-4 w-4 text-green-600 dark:text-green-400" />
                        ) : (
                          <IconCircleX className="h-4 w-4 text-gray-400" />
                        )}
                        <span className={req.met ? 'text-green-700 dark:text-green-300' : 'text-gray-600 dark:text-gray-400'}>
                          {req.text}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <label htmlFor="confirmPassword" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Confirm new password
              </label>
              <div className="relative">
                <input
                  id="confirmPassword"
                  name="confirmPassword"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full px-4 py-3 pr-12 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-emerald-500 focus:border-transparent transition-colors bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-500 dark:placeholder-gray-400"
                  placeholder="Confirm your new password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <IconEyeOff className="h-5 w-5" /> : <IconEye className="h-5 w-5" />}
                </button>
              </div>
              
              {confirmPassword && !passwordsMatch && (
                <p className="mt-2 text-xs text-red-600 dark:text-red-400 flex items-center gap-1">
                  <IconCircleX className="h-4 w-4" />
                  Passwords do not match
                </p>
              )}
              
              {passwordsMatch && (
                <p className="mt-2 text-xs text-green-600 dark:text-green-400 flex items-center gap-1">
                  <IconCircleCheck className="h-4 w-4" />
                  Passwords match
                </p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading || !isFormValid}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-semibold py-3 px-4 rounded-lg transition-colors focus:ring-2 focus:ring-emerald-500 focus:ring-offset-2"
          >
            {isLoading ? (
              <span className="flex items-center justify-center gap-2">
                <svg className="animate-spin h-5 w-5" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                </svg>
                Resetting password...
              </span>
            ) : (
              'Reset password'
            )}
          </button>

          <div className="text-center pt-2">
            <p className="text-sm text-gray-600 dark:text-gray-400">
              Remember your password?{' '}
              <Link
                to="/login"
                className="font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400"
              >
                Sign in
              </Link>
            </p>
          </div>
        </form>
        </div>
        </div>
      </div>
    </>
  )
}

