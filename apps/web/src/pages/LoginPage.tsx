import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertCircle, ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { AuthShell } from '../components/layout/AuthShell'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { ApiError, userErrorMessage } from '../lib/auth'

export default function LoginPage() {
  const { login } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [error, setError] = useState<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  useEffect(() => {
    const firstInvalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (!firstInvalid) return
    firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' })
    firstInvalid.focus({ preventScroll: true })
  }, [fieldErrors])
  const [loading, setLoading] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setFieldErrors({})
    setLoading(true)
    try {
      const user = await login({ email, password })
      showToast({ tone: 'success', title: `Bon retour, ${user.firstName} !`, description: 'Vous êtes connecté.' })
      if (user.role === 'ADMIN') await navigate({ to: '/admin', replace: true })
      else if (user.role === 'MERCHANT' && user.store?.approvalStatus === 'APPROVED') {
        await navigate({ to: '/tableau-de-bord', search: { section: 'orders' }, replace: true })
      } else if (user.role === 'MERCHANT') await navigate({ to: '/profil', replace: true })
      else await navigate({ to: '/', replace: true })
    } catch (cause) {
      if (cause instanceof ApiError) {
        setFieldErrors(cause.issues?.fieldErrors ?? {})
        setError(userErrorMessage(cause, 'La connexion n’a pas pu aboutir. Vérifiez votre adresse e-mail et votre mot de passe puis réessayez.'))
      } else {
        setError('Connexion impossible pour le moment.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Connexion"
      subtitle="Retrouvez votre boutique, vos commandes et votre référence de localisation."
      footer={
        <p className="text-center text-ink-muted">
          Pas encore de compte ?{' '}
          <Link to="/inscription" className="font-bold text-brand-700 hover:text-brand-900">
            Créer un compte
          </Link>
        </p>
      }
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Input
          id="login-email"
          label="Adresse e-mail"
          type="email"
          icon={Mail}
          autoComplete="email"
          placeholder="vous@exemple.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldErrors.email?.[0]}
          required
        />

        <div className="relative">
        <Input
          id="login-password"
          label="Mot de passe"
          type={showPassword ? "text" : "password"}
          icon={LockKeyhole}
          autoComplete="current-password"
          placeholder="Votre mot de passe"
          value={password}
          error={fieldErrors.password?.[0]}
          className="pr-12"
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"} className="absolute right-3 top-[38px] rounded-lg p-2 text-ink-muted hover:bg-canvas focus:outline-none focus:ring-2 focus:ring-brand-500">
          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
        </div>

        <div className="flex justify-end">
          <Link to="/mot-de-passe-oublie" className="text-sm font-semibold text-brand-700 hover:text-brand-900">
            Mot de passe oublié ?
          </Link>
        </div>

        <Button type="submit" size="lg" fullWidth loading={loading} iconRight={<ArrowRight className="h-4 w-4" />}>
          Se connecter
        </Button>
      </form>
    </AuthShell>
  )
}
