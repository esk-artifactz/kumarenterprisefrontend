import { useState } from 'react'
import companyLogo from '../../assets/KE_Enterprise.png'
import { login } from '../../api/client.js'
import { getCurrentYearIST } from '../../utils/dateUtils.js'
import './Login.css'

const currentYear = getCurrentYearIST()

function Login({ companyName, onLogin }) {
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setIsSubmitting(true)
    setErrorMessage('')

    const formData = new FormData(event.currentTarget)

    try {
      const response = await login(
        formData.get('username'),
        formData.get('password'),
      )
      const result = await response.json().catch(() => null)

      if (!response.ok) {
        const message = typeof result?.message === 'string'
          ? result.message
          : typeof result?.error === 'string'
            ? result.error
            : 'Unable to sign in. Check your username and password.'
        setErrorMessage(message)
        return
      }

      onLogin(result)
    } catch {
      setErrorMessage('Unable to connect to the sign-in service. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <main className="login-page">
      <section className="login-brand-panel" aria-label={`${companyName} brand`}>
        <div className="login-brand-content">
          <img
            className="login-brand-logo"
            src={companyLogo}
            alt={`${companyName} logo`}
          />
          <div className="brand-message">
            <span className="brand-eyebrow">BUSINESS, IN GOOD ORDER</span>
            <h1>Everything your business needs, in one place.</h1>
            <p>Manage stock, purchasing, sales and GST with confidence.</p>
          </div>
          <div className="brand-panel-footer">
            <span className="brand-status-dot" />
            A clearer view of your business starts here
          </div>
        </div>
        <div className="brand-decoration brand-decoration-one" />
        <div className="brand-decoration brand-decoration-two" />
      </section>

      <section className="login-form-panel">
        <div className="login-form-wrap">
          <img
            className="login-mobile-logo"
            src={companyLogo}
            alt={`${companyName} logo`}
          />
          <div className="login-heading">
            <span className="login-kicker">WELCOME BACK</span>
            <h2>Sign in to your account</h2>
            <p>Enter your details to continue to your workspace.</p>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <label htmlFor="username">Username</label>
            <input
              id="username"
              name="username"
              type="text"
              placeholder="Enter your username"
              autoComplete="username"
              required
            />

            <div className="password-label-row">
              <label htmlFor="password">Password</label>
              <span>Contact your administrator if you need help</span>
            </div>
            <div className="password-field">
              <input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
              <button
                className="password-toggle"
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            <div className="login-options">
              <label className="remember-option">
                <input type="checkbox" name="remember" />
                <span>Remember me</span>
              </label>
              <span className="secure-label">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4.5 7V5a3.5 3.5 0 0 1 7 0v2M3.5 7h9v7h-9z" />
                </svg>
                Secure sign in
              </span>
            </div>

            {errorMessage && <p className="login-error" role="alert">{errorMessage}</p>}
            <button className="sign-in-button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Sign in'}
              {!isSubmitting && <span aria-hidden="true">→</span>}
            </button>
          </form>

          <p className="login-demo-note">
            Your sign-in details are sent securely over HTTPS.
          </p>
        </div>
        <footer className="login-footer">
          <span>© {currentYear} {companyName}</span>
          <span>Inventory · Sales · GST</span>
        </footer>
      </section>
    </main>
  )
}

export default Login
