import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, CheckCircle2, KeyRound, Mail } from 'lucide-react'
import { AuthShell } from '../components/layout/AuthShell'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { authApi, userErrorMessage } from '../lib/auth'

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function handleRequest(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    setLoading(true)
    try {
      const result = await authApi.requestPasswordReset(email)
      setNotice(result.message)
      setStep('reset')
    } catch (cause) {
      setError(userErrorMessage(cause, 'Le code de réinitialisation n’a pas pu être envoyé. Vérifiez votre adresse e-mail et réessayez.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleReset(event: FormEvent) {
    event.preventDefault()
    setError(null)
    if (newPassword !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.')
      return
    }
    setLoading(true)
    try {
      const result = await authApi.resetPassword({ email, code, newPassword })
      setNotice(result.message)
      setStep('done')
    } catch (cause) {
      setError(userErrorMessage(cause, 'Votre mot de passe n’a pas pu être modifié. Vérifiez le code reçu et réessayez.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title={step === 'request' ? 'Mot de passe oublié' : step === 'reset' ? 'Vérifier votre code' : 'Mot de passe modifié'}
      subtitle="Récupérez l’accès à votre compte Studify en toute sécurité."
      footer={<p className="text-center text-ink-muted"><Link to="/connexion" className="font-bold text-brand-700 hover:text-brand-900">Retour à la connexion</Link></p>}
    >
      {notice && (
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

      {step === 'request' && (
        <form onSubmit={handleRequest} className="space-y-5">
          <Input label="Adresse e-mail du compte" type="email" icon={Mail} autoComplete="email" placeholder="vous@exemple.com" value={email} onChange={(event) => setEmail(event.target.value)} required />
          <Button type="submit" size="lg" fullWidth loading={loading}>Recevoir un code OTP</Button>
        </form>
      )}

      {step === 'reset' && (
        <form onSubmit={handleReset} className="space-y-5">
          <Input label="Code à 6 chiffres" icon={KeyRound} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required />
          <Input label="Nouveau mot de passe" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} hint="8 caractères minimum, avec majuscule, minuscule et chiffre." required />
          <Input label="Confirmer le mot de passe" type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} required />
          <Button type="submit" size="lg" fullWidth loading={loading}>Réinitialiser le mot de passe</Button>
          <button type="button" onClick={() => { setStep('request'); setCode(''); setNotice(null); setError(null) }} className="flex w-full items-center justify-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-900">
            <ArrowLeft className="h-4 w-4" /> Renvoyer un code
          </button>
        </form>
      )}

      {step === 'done' && (
        <Button type="button" size="lg" fullWidth onClick={() => navigate({ to: '/connexion', replace: true })}>
          Se connecter
        </Button>
      )}
    </AuthShell>
  )
}
