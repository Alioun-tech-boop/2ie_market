import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight, EyeOff, LockKeyhole, Mail, Phone, Store, UserRound } from 'lucide-react'
import { AuthShell } from '../components/layout/AuthShell'
import { LocationForm, type LocationValue } from '../components/location/LocationForm'
import { Button } from '../components/ui/Button'
import { Input } from '../components/ui/Input'
import { useToast } from '../components/ui/Toast'
import { useAuth } from '../context/AuthContext'
import { ApiError, userErrorMessage } from '../lib/auth'
import { cn } from '../lib/cn'
import { TWO_IE_ESTABLISHMENT_ID } from '@2ie/shared'
import { marketApi, type Establishment } from '../lib/market'

const initialLocation: LocationValue = { site: 'KAMBOINSIN', buildingNumber: '', roomNumber: '', floor: 0 }

export default function RegisterPage() {
  const { register } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [role, setRole] = useState<'CLIENT' | 'MERCHANT'>('CLIENT')
  const [isStudent, setIsStudent] = useState(true)
  const [establishmentId, setEstablishmentId] = useState<string>(TWO_IE_ESTABLISHMENT_ID)
  const [establishments, setEstablishments] = useState<Establishment[]>([])
  const [location, setLocation] = useState<LocationValue>(initialLocation)
  const [storeName, setStoreName] = useState('')
  const [description, setDescription] = useState('')
  const [acceptPrivacy, setAcceptPrivacy] = useState(false)
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [acceptManagement, setAcceptManagement] = useState(false)
  const [errors, setErrors] = useState<Record<string, string[]>>({})
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [establishmentsLoading, setEstablishmentsLoading] = useState(true)

  const selectedEstablishment = establishments.find((item) => item.id === establishmentId)
  const is2ie = isStudent && establishmentId === TWO_IE_ESTABLISHMENT_ID
  const steps = useMemo(() => [
    'identity', 'email', 'password', 'profile',
    ...(isStudent ? ['establishment'] : []),
    ...(is2ie ? ['location'] : []),
    ...(role === 'MERCHANT' ? ['store'] : []),
    'legal',
  ], [isStudent, is2ie, role])
  const current = steps[step] ?? 'identity'
  const progress = ((step + 1) / steps.length) * 100
  const errorOf = (field: string) => errors[field]?.[0]

  useEffect(() => {
    let active = true
    marketApi.establishments()
      .then(({ establishments: rows }) => { if (active) setEstablishments(rows) })
      .catch(() => { if (active) setError('Impossible de charger les établissements.') })
      .finally(() => { if (active) setEstablishmentsLoading(false) })
    return () => { active = false }
  }, [])

  function validateCurrentStep() {
    setError(null)
    setErrors({})
    if (current === 'identity') {
      const parts = fullName.trim().split(/\s+/).filter(Boolean)
      if (parts.length < 2) { setError('Saisissez votre prénom et votre nom.'); return false }
      if (phone.trim().length < 8) { setError('Saisissez un numéro de téléphone valide.'); return false }
    }
    if (current === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Saisissez une adresse e-mail valide.'); return false
    }
    if (current === 'password' && password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.'); return false
    }
    if (current === 'establishment' && !establishmentId) {
      setError('Choisissez votre établissement.'); return false
    }
    if (current === 'store' && !storeName.trim()) {
      setError('Saisissez le nom de votre boutique.'); return false
    }
    if (current === 'legal' && (!acceptPrivacy || !acceptTerms || !acceptManagement)) {
      setError('Veuillez accepter les trois documents.'); return false
    }
    return true
  }

  function next() {
    if (!validateCurrentStep()) return
    setStep((value) => Math.min(value + 1, steps.length - 1))
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!validateCurrentStep()) return
    const parts = fullName.trim().split(/\s+/).filter(Boolean)
    const firstName = parts[0]
    const lastName = parts.slice(1).join(' ')
    setLoading(true)
    try {
      const result = await register({
        role, firstName, lastName, email, phone, password, isStudent,
        establishmentId: isStudent ? establishmentId : null,
        ...(is2ie ? location : {}),
        ...(role === 'MERCHANT' ? { storeName, description } : {}),
        acceptPrivacy, acceptTerms, acceptManagement,
      })
      showToast({
        tone: 'success',
        title: 'Vérifiez votre adresse e-mail',
        description: result.verificationEmailPending
          ? 'L’envoi du code est en attente. Vous pourrez le renvoyer sur l’écran suivant.'
          : 'Un code de confirmation vous a été envoyé.',
      })
      await navigate({ to: '/verification-email/$email', params: { email: encodeURIComponent(result.email) }, replace: true })
    } catch (cause) {
      if (cause instanceof ApiError) {
        const fieldErrors = cause.issues?.fieldErrors ?? {}
        setErrors(fieldErrors)
        setError(userErrorMessage(cause, 'Votre inscription n’a pas pu être finalisée.'))
        if (fieldErrors.email) setStep(1)
        else if (fieldErrors.password) setStep(2)
        else if (fieldErrors.establishmentId) setStep(steps.indexOf('establishment'))
        else if (fieldErrors.roomNumber || fieldErrors.buildingNumber || fieldErrors.site) setStep(steps.indexOf('location'))
      } else setError(userErrorMessage(cause, 'Inscription impossible pour le moment.'))
    } finally { setLoading(false) }
  }

  const stepTitle: Record<string, string> = {
    identity: 'Vos coordonnées', email: 'Votre e-mail', password: 'Votre mot de passe',
    profile: 'Votre espace', establishment: 'Votre établissement',
    location: 'Votre logement', store: 'Votre boutique', legal: 'Finaliser',
  }

  return (
    <AuthShell title="Créer un compte" subtitle="" footer={
      <p className="text-center text-sm text-white/70">
        Déjà inscrit ? <Link to="/connexion" className="font-bold text-blue-300">Se connecter</Link>
      </p>
    }>
      <form onSubmit={handleSubmit} noValidate className="auth-wizard space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-white/70">
            <span>{stepTitle[current]}</span><span>{step + 1}/{steps.length}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/15">
            <div className="h-full rounded-full bg-white transition-all duration-300" style={{ width: progress + '%' }} />
          </div>
        </div>

        {error && <div role="alert" className="rounded-xl border border-rose-300/30 bg-rose-500/15 px-4 py-3 text-sm text-rose-100">{error}</div>}

        {current === 'identity' && <div className="space-y-4">
          <Input label="Nom complet" autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Prénom et nom" />
          <Input label="Téléphone" type="tel" icon={Phone} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+226 70 00 00 00" />
        </div>}

        {current === 'email' && <Input id="register-email" label="Adresse e-mail" type="email" icon={Mail} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vous@exemple.com" error={errorOf('email')} />}

        {current === 'password' && <div className="relative">
          <Input label="Mot de passe" type={showPassword ? 'text' : 'password'} icon={LockKeyhole} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="8 caractères minimum" minLength={8} className="pr-12" error={errorOf('password')} />
          <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Masquer' : 'Afficher'} className="absolute right-3 top-[38px] rounded-lg p-2 text-white"><EyeOff className="h-4 w-4" /></button>
        </div>}

        {current === 'profile' && <div className="space-y-4">
          <fieldset><legend className="mb-2 text-sm font-semibold text-white">Type de compte</legend>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setRole('CLIENT')} className={cn('flex items-center justify-center gap-2 rounded-xl border p-4 font-bold', role === 'CLIENT' ? 'border-white bg-white/20' : 'border-white/20 bg-white/5')}><UserRound className="h-4 w-4" />Acheter</button>
              <button type="button" onClick={() => setRole('MERCHANT')} className={cn('flex items-center justify-center gap-2 rounded-xl border p-4 font-bold', role === 'MERCHANT' ? 'border-white bg-white/20' : 'border-white/20 bg-white/5')}><Store className="h-4 w-4" />Vendre</button>
            </div>
          </fieldset>
          <fieldset><legend className="mb-2 text-sm font-semibold text-white">Statut</legend>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setIsStudent(true)} className={cn('rounded-xl border p-3 text-sm font-bold', isStudent ? 'border-white bg-white/20' : 'border-white/20 bg-white/5')}>Étudiant</button>
              <button type="button" onClick={() => setIsStudent(false)} className={cn('rounded-xl border p-3 text-sm font-bold', !isStudent ? 'border-white bg-white/20' : 'border-white/20 bg-white/5')}>Non étudiant</button>
            </div>
          </fieldset>
        </div>}

        {current === 'establishment' && <div className="space-y-2">
          <label htmlFor="register-establishment" className="block text-sm font-semibold text-white">Établissement</label>
          <select id="register-establishment" value={establishmentId} onChange={(e) => setEstablishmentId(e.target.value)} disabled={establishmentsLoading} className="h-12 w-full rounded-xl border border-white/25 bg-slate-900/70 px-3 text-sm text-white outline-none focus:border-white">
            <option value="">Choisir un établissement</option>
            {establishments.map((item) => <option key={item.id} value={item.id} className="bg-white text-black">{item.name}{item.acronym ? ' (' + item.acronym + ')' : ''}</option>)}
          </select>
          {selectedEstablishment && <p className="text-xs text-white/70">{selectedEstablishment.name}</p>}
        </div>}

        {current === 'location' && <LocationForm value={location} onChange={setLocation} errors={errors} />}

        {current === 'store' && <div className="space-y-4">
          <Input label="Nom de la boutique" icon={Store} value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Nom de votre boutique" error={errorOf('storeName')} />
          <div><label htmlFor="register-description" className="mb-2 block text-sm font-semibold text-white">Description</label>
            <textarea id="register-description" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Votre activité" className="w-full rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm text-white placeholder:text-white/50 outline-none focus:border-white" />
          </div>
        </div>}

        {current === 'legal' && <div className="space-y-3 text-sm text-white">
          <label className="flex items-start gap-3"><input type="checkbox" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} className="mt-1 h-4 w-4 accent-blue-500" /><span>J’accepte la <a href="/legal/confidentialite" target="_blank" rel="noreferrer" className="underline">politique de confidentialité</a>.</span></label>
          <label className="flex items-start gap-3"><input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} className="mt-1 h-4 w-4 accent-blue-500" /><span>J’accepte les <a href="/legal/utilisation" target="_blank" rel="noreferrer" className="underline">règles d’utilisation</a>.</span></label>
          <label className="flex items-start gap-3"><input type="checkbox" checked={acceptManagement} onChange={(e) => setAcceptManagement(e.target.checked)} className="mt-1 h-4 w-4 accent-blue-500" /><span>J’accepte la <a href="/legal/gestion" target="_blank" rel="noreferrer" className="underline">politique de gestion</a>.</span></label>
        </div>}

        <div className="flex items-center gap-3">
          {step > 0 && <Button type="button" variant="secondary" size="lg" onClick={() => { setError(null); setStep((value) => Math.max(0, value - 1)) }} iconLeft={<ArrowLeft className="h-4 w-4" />}>Retour</Button>}
          {current === 'legal'
            ? <Button type="submit" size="lg" fullWidth loading={loading} iconRight={<ArrowRight className="h-4 w-4" />}>Créer mon compte</Button>
            : <Button type="button" size="lg" fullWidth onClick={next} iconRight={<ArrowRight className="h-4 w-4" />}>Suivant</Button>}
        </div>
      </form>
    </AuthShell>
  )
}
