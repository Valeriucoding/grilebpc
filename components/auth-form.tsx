'use client'

import { authClient } from '@/lib/auth-client'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'

export function AuthForm({ mode }: { mode: 'sign-in' | 'sign-up' }) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const isSignUp = mode === 'sign-up'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setPending(true)
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get('email') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    const name = String(formData.get('name') ?? '').trim()

    const result = isSignUp
      ? await authClient.signUp.email({ name, email, password })
      : await authClient.signIn.email({ email, password })

    setPending(false)
    if (result.error) {
      setError('We could not sign you in with those details. Check them and try again.')
      return
    }
    router.push('/')
    router.refresh()
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      {isSignUp && (
        <label className="field-label">
          Your name
          <input autoComplete="name" name="name" placeholder="Alex Morgan" required />
        </label>
      )}
      <label className="field-label">
        Email address
        <input autoComplete="email" name="email" type="email" placeholder="you@example.com" required />
      </label>
      <label className="field-label">
        Password
        <input autoComplete={isSignUp ? 'new-password' : 'current-password'} name="password" type="password" minLength={8} required />
        {isSignUp && <span className="field-hint">Use at least 8 characters.</span>}
      </label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-primary auth-submit" disabled={pending} type="submit">
        {pending ? 'Please wait…' : isSignUp ? 'Create account' : 'Sign in'}
      </button>
    </form>
  )
}
