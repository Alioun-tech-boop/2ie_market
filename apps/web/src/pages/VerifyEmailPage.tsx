import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from '@tanstack/react-router'
import { ArrowRight, Mail } from 'lucide-react'
import { AuthShell } from '../components/layout/AuthShell'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { authApi, userErrorMessage } from '../lib/auth'

export default function VerifyEmailPage() {
  const { email: encodedEmail } = useParams({ from: '/verification-email/$email' })
  const email = decodeURIComponent(encodedEmail)
  const { verifyEmail } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [resending, setResending] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setLoading(true)
    try {
      const user = await verifyEmail({ email, code })
      showToast({ tone: 'success', title: 'Adresse e-mail confirmée', description: 'Votre compte Studify est activé.' })
      if (user.role === 'ADMIN') await navigate({ to: '/admin', replace: true })
      else if (user.role === 'MERCHANT') await navigate({ to: '/profil', replace: true })
      else await navigate({ to: '/', replace: true })
    } catch (cause) {
      setError(userErrorMessage(cause, 'Votre adresse e-mail n’a pas pu être vérifiée. Vérifiez le code reçu puis réessayez.'))
    } finally { setLoading(false) }
  }

  async function resend() {
    setError(null)
    setResending(true)
    try {
      const result = await authApi.resendEmailVerification(email)
      showToast({ tone: 'success', title: 'Demande traitée', description: result.message })
    } catch (cause) {
      setError(userErrorMessage(cause, 'Un nouveau code n’a pas pu être envoyé. Vérifiez votre connexion puis réessayez.'))
    } finally { setResending(false) }
  }

  return (
    <AuthShell title="Confirmez votre e-mail" subtitle="Saisissez le code à 6 chiffres envoyé à votre adresse pour activer votre compte.">
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="rounded-xl bg-brand-50 px-4 py-3 text-sm text-brand-900">
          <Mail className="mr-2 inline h-4 w-4" />{email}
        </div>
        <Input label="Code de vérification" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" required />
        {error && <p role="alert" className="text-sm font-medium text-rose-700">{error}</p>}
        <Button type="submit" size="lg" fullWidth loading={loading} disabled={code.length !== 6} iconRight={<ArrowRight className="h-4 w-4" />}>Vérifier et activer mon compte</Button>
        <button type="button" onClick={resend} disabled={resending} className="w-full text-center text-sm font-bold text-brand-700 disabled:opacity-50">{resending ? 'Envoi…' : 'Renvoyer le code'}</button>
      </form>
    </AuthShell>
  )
}
