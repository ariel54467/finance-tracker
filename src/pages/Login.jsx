import { useState } from 'react'
import { ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import InstallApp from '../components/InstallApp'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Field } from '../components/Field'

function friendlyError(code) {
  const map = {
    'auth/invalid-credential': 'Wrong email or password.',
    'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
    'auth/network-request-failed': 'Check your internet connection and try again.',
    'auth/invalid-email': 'That email looks invalid.',
    'auth/email-already-in-use': 'An account with this email already exists.',
    'auth/weak-password': 'Password should be at least 6 characters.',
    'auth/popup-closed-by-user': 'Google sign-in was cancelled.',
  }
  return map[code] || 'Something went wrong. Please try again.'
}

export default function Login() {
  const { user, isFirebaseConfigured, signIn, signUp, signInWithGoogle, resetPassword } = useAuth()
  const [mode, setMode] = useState('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [visible, setVisible] = useState(false)
  const recovery = mode === 'reset' || mode === 'sent'
  const signup = mode === 'signup'

  function switchMode(next) {
    setMode(next)
    setPassword('')
    setVisible(false)
    setError('')
  }

  const { state } = useLocation()
  const destination = ['/add', '/history', '/coach'].includes(state?.from) ? state.from : '/'
  if (user) return <Navigate to={destination} replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (mode === 'reset') {
        await resetPassword(email.trim())
        switchMode('sent')
      } else if (signup) await signUp(email.trim(), password, name.trim())
      else await signIn(email.trim(), password)
    } catch (err) {
      if (recovery && err.code === 'auth/user-not-found') switchMode('sent')
      else setError(friendlyError(err.code))
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogle() {
    setError('')
    setBusy(true)
    try {
      await signInWithGoogle()
    } catch (err) {
      setError(friendlyError(err.code))
    } finally {
      setBusy(false)
    }
  }

  const heading = {
    signin: 'Welcome back',
    signup: 'Create your account',
    reset: 'Reset password',
    sent: 'Check your inbox',
  }[mode]
  const subtitle = {
    signin: 'Sign in to your FinanceTracker account.',
    signup: 'Start tracking your money in one place.',
    reset: 'Enter your email to request a password reset link.',
    sent: `If an account exists for ${email.trim()}, you’ll receive a link to reset your password. Check your spam folder too.`,
  }[mode]

  return (
    <main className="auth-screen">
      <div className="auth-card">
        <div className="auth-scene">
          <div className="wordmark"><img src="/favicon.svg" alt="" width="36" />FinanceTracker</div>
          <div className="auth-intro">
            <h2>Your money,<br />in clear view.</h2>
            <p>Track spending, plan for bills, and see what you can safely spend.</p>
          </div>
          <img src="/lake.svg" alt="" className="lake" />
        </div>

        <div className="auth-content">
          <h1>{heading}</h1>
          <p className="auth-sub" role="status">{subtitle}</p>

          {!isFirebaseConfigured && (
            <div className="config-warn">
              Add Firebase keys to <b>.env.local</b> and restart the development server to enable login.
            </div>
          )}

          {mode !== 'sent' && (
            <form onSubmit={handleSubmit}>
              {signup && (
                <Field label="Name">
                  {(id) => (
                    <div className="auth-input">
                      <UserRound size={18} />
                      <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)}
                        placeholder="Your name" autoComplete="name" />
                    </div>
                  )}
                </Field>
              )}
              <Field label="Email address">
                {(id) => (
                  <div className="auth-input">
                    <Mail size={18} />
                    <input id={id} className="input" type="email" required value={email}
                      disabled={busy} onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com" autoComplete="email" />
                  </div>
                )}
              </Field>
              {!recovery && (
                <div className="password-field">
                  <Field label="Password" hint={signup ? 'At least 6 characters.' : undefined}>
                    {(id, hintId) => (
                      <div className="auth-input">
                        <LockKeyhole size={18} />
                        <input id={id} aria-describedby={hintId} className="input"
                          type={visible ? 'text' : 'password'} required minLength={signup ? 6 : undefined}
                          value={password} onChange={(e) => setPassword(e.target.value)}
                          placeholder={signup ? 'Create a password' : 'Enter your password'}
                          autoComplete={signup ? 'new-password' : 'current-password'} />
                        <button className="reveal" type="button" aria-label={visible ? 'Hide password' : 'Show password'}
                          onClick={() => setVisible(!visible)}>
                          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    )}
                  </Field>
                  {!signup && (
                    <button type="button" className="link-btn forgot" disabled={busy} onClick={() => switchMode('reset')}>
                      Forgot password?
                    </button>
                  )}
                </div>
              )}
              {error && <div className="error-text" role="alert">{error}</div>}
              <button className="btn btn-primary btn-block" type="submit" disabled={busy || !isFirebaseConfigured}>
                {busy ? 'Please wait…' : recovery ? 'Send reset link' : signup ? 'Create account' : 'Sign in'}
                <ArrowRight size={18} />
              </button>
            </form>
          )}

          {!recovery && (
            <>
              <div className="divider">or</div>
              <button className="google-btn" onClick={handleGoogle} disabled={busy || !isFirebaseConfigured}>
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.4 29.3 35 24 35c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 5.1 29.6 3 24 3 12.4 3 3 12.4 3 24s9.4 21 21 21c10.5 0 20-7.6 20-21 0-1.2-.1-2.3-.4-3.5z" />
                  <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.6 5.1 29.6 3 24 3 16 3 9.1 7.5 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 45c5.2 0 10-2 13.6-5.2l-6.3-5.2C29.2 36 26.7 37 24 37c-5.3 0-9.7-2.6-11.3-7l-6.5 5C9 40.5 15.9 45 24 45z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4 5.6l6.3 5.2C40.9 36.8 44 31 44 24c0-1.2-.1-2.3-.4-3.5z" />
                </svg>
                Continue with Google
              </button>
            </>
          )}
          <p className="auth-footer">
            {!recovery && (signup ? 'Already have an account? ' : 'Don’t have an account? ')}
            <button type="button" className="link-btn" disabled={busy}
              onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}>
              {recovery ? 'Back to sign in' : signup ? 'Sign in' : 'Sign up'}
            </button>
          </p>
          {mode === 'signin' && <InstallApp />}
        </div>
      </div>
    </main>
  )
}
