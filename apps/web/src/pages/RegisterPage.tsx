import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { AlertCircle, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, Phone, Store, UserRound } from 'lucide-react'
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

const initialLocation: LocationValue = {
  site: 'KAMBOINSIN',
  buildingNumber: '',
  roomNumber: '',
  floor: 0,
}

export default function RegisterPage() {
  const { register } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [role, setRole] = useState<'CLIENT' | 'MERCHANT'>('CLIENT')
  const [isStudent, setIsStudent] = useState(true)
  const [establishmentId, setEstablishmentId] = useState<string>(TWO_IE_ESTABLISHMENT_ID)
  const [establishments, setEstablishments] = useState<Establishment[]>([])
  const [establishmentsLoading, setEstablishmentsLoading] = useState(true)
  const [establishmentSearch, setEstablishmentSearch] = useState('Institut International d’Ingénierie de l’Eau et de l’Environnement (2iE)')
  const [establishmentMenuOpen, setEstablishmentMenuOpen] = useState(false)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [location, setLocation] = useState<LocationValue>(initialLocation)
  const [storeName, setStoreName] = useState('')
  const [description, setDescription] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})
  const [generalError, setGeneralError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [acceptPrivacy, setAcceptPrivacy] = useState(false)
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [acceptManagement, setAcceptManagement] = useState(false)

  const errorOf = (field: string) => fieldErrors[field]?.[0]
  const selectedEstablishment = establishments.find((item) => item.id === establishmentId)
  const is2ie = isStudent && establishmentId === TWO_IE_ESTABLISHMENT_ID
  const filteredEstablishments = establishments.filter((item) => (item.name + ' ' + (item.acronym ?? '') + ' ' + (item.city ?? '')).toLowerCase().includes(establishmentSearch.toLowerCase()))

  useEffect(() => {
    let active = true
    setEstablishmentsLoading(true)
    marketApi.establishments().then(({ establishments: rows }) => {
      if (!active) return
      setEstablishments(rows)
      const initial = rows.find((item) => item.id === TWO_IE_ESTABLISHMENT_ID)
      if (initial) setEstablishmentSearch(initial.name + ' (' + (initial.acronym ?? '2iE') + ')')
    }).catch(() => { if (active) setGeneralError('Le catalogue des établissements est temporairement indisponible.') })
      .finally(() => { if (active) setEstablishmentsLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const firstInvalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (!firstInvalid) return
    firstInvalid.scrollIntoView({ behavior: 'smooth', block: 'center' })
    firstInvalid.focus({ preventScroll: true })
  }, [fieldErrors])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setFieldErrors({})
    setGeneralError(null)
    setLoading(true)

    try {
      const result = await register({
        role,
        firstName,
        lastName,
        email,
        phone,
        password,
        isStudent,
        establishmentId: isStudent ? establishmentId : null,
        ...(is2ie ? location : {}),
        ...(role === 'MERCHANT' ? { storeName, description } : {}),
        acceptPrivacy,
        acceptTerms,
        acceptManagement,
      })
      showToast({
        tone: 'success',
        title: 'Vérifiez votre adresse e-mail',
        description: result.verificationEmailPending
          ? 'Votre compte est créé, mais l’envoi du code n’a pas abouti. Utilisez « Renvoyer le code » sur l’écran suivant.'
          : 'Un code de confirmation vous a été envoyé.',
      })
      await navigate({ to: '/verification-email/$email', params: { email: encodeURIComponent(result.email) }, replace: true })
    } catch (cause) {
      if (cause instanceof ApiError) {
        setFieldErrors(cause.issues?.fieldErrors ?? {})
        setGeneralError(userErrorMessage(cause, 'Votre inscription n’a pas pu être finalisée. Vérifiez les informations puis réessayez.'))
      } else {
        setGeneralError('Inscription impossible pour le moment.')
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <AuthShell
      title="Créer un compte"
      subtitle="Quelques informations suffisantes pour rejoindre la communauté."
      footer={
        <p className="text-center text-ink-muted">
          Déjà inscrit ?{' '}
          <Link to="/connexion" className="font-bold text-brand-700 hover:text-brand-900">
            Se connecter
          </Link>
        </p>
      }
    >
      <form ref={formRef} onSubmit={handleSubmit} className="space-y-6" noValidate>
        {generalError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{generalError}</span>
          </div>
        )}

        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-ink">Je souhaite</legend>
          <div className="grid grid-cols-2 gap-3">
            {[
              { value: 'CLIENT' as const, label: 'Acheter', icon: UserRound, hint: 'Compte client' },
              { value: 'MERCHANT' as const, label: 'Vendre', icon: Store, hint: 'Avec boutique' },
            ].map((option) => {
              const Icon = option.icon
              const active = role === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setRole(option.value)}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200',
                    active
                      ? 'border-brand-400 bg-brand-50 ring-2 ring-brand-500/10'
                      : 'border-line bg-white hover:border-brand-200',
                  )}
                >
                  <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', active ? 'bg-brand-800 text-white' : 'bg-canvas text-brand-600')}>
                    <Icon className="h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-bold text-ink">{option.label}</span>
                    <span className="block text-[11px] text-ink-muted">{option.hint}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </fieldset>

        <div className="space-y-4">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-600">
            Informations personnelles
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Prénom" value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Aminata" error={errorOf('firstName')} required />
            <Input label="Nom" value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Diallo" error={errorOf('lastName')} required />
          </div>
          <Input id="register-email" label="Adresse e-mail" type="email" icon={Mail} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vous@exemple.com" error={errorOf('email')} required />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Téléphone" type="tel" icon={Phone} value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="06 12 34 56 78" error={errorOf('phone')} required />
            <div className="relative">
              <Input label="Mot de passe" type={showPassword ? "text" : "password"} icon={LockKeyhole} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="8 caractères minimum" minLength={8} error={errorOf('password')} hint="8 caractères minimum, avec majuscule, minuscule et chiffre." className="pr-12" required />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"} className="absolute right-3 top-[38px] rounded-lg p-2 text-ink-muted hover:bg-canvas focus:outline-none focus:ring-2 focus:ring-brand-500">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4 border-t border-line pt-6">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-600">Votre établissement</p>
            <p className="mt-1 text-xs text-ink-muted">Choisissez votre école pour accéder aux annonces de votre communauté.</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setIsStudent(true)} className={cn('rounded-xl border-2 px-3 py-3 text-sm font-bold transition-all', isStudent ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-muted')}>Je suis étudiant</button>
            <button type="button" onClick={() => setIsStudent(false)} className={cn('rounded-xl border-2 px-3 py-3 text-sm font-bold transition-all', !isStudent ? 'border-brand-700 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-muted')}>Je ne suis pas étudiant</button>
          </div>
          {isStudent && (
            <div className="relative">
              <label htmlFor="register-establishment" className="mb-2 block text-sm font-semibold text-ink">Université, école ou institut</label>
              <input id="register-establishment" value={establishmentSearch} onFocus={() => { setEstablishmentMenuOpen(true); setEstablishmentSearch('') }} onChange={(event) => { setEstablishmentSearch(event.target.value); setEstablishmentMenuOpen(true); setEstablishmentId('') }} placeholder="Rechercher un établissement…" autoComplete="off" aria-invalid={Boolean(errorOf('establishmentId'))} className={cn('h-12 w-full rounded-xl border-2 border-line !bg-white px-4 text-sm font-semibold !text-black placeholder:!text-gray-500 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10', errorOf('establishmentId') && 'border-rose-400')} />
              {establishmentMenuOpen && (
                <div className="auth-establishment-menu absolute z-30 mt-2 max-h-64 w-full overflow-y-auto rounded-2xl border border-gray-200 !bg-white p-2 !text-black shadow-lift [&_*]:!text-black">
                  {establishmentsLoading ? <p className="px-3 py-4 text-sm font-medium !text-black">Chargement des établissements…</p> : filteredEstablishments.length ? filteredEstablishments.map((item) => (
                    <button key={item.id} type="button" onClick={() => { setEstablishmentId(item.id); setEstablishmentSearch(item.name + (item.acronym ? ' (' + item.acronym + ')' : '')); setEstablishmentMenuOpen(false) }} className={cn('flex w-full items-start justify-between gap-3 rounded-xl px-3 py-3 text-left !text-black transition hover:bg-brand-50', establishmentId === item.id && 'bg-brand-50')}>
                      <span className="min-w-0"><span className="block text-sm font-bold !text-black">{item.name}</span><span className="mt-0.5 block text-xs !text-black">{item.city ?? 'Burkina Faso'} · {item.sector === 'PUBLIC' ? 'Public' : 'Privé'}</span></span>
                      {item.acronym && <span className="shrink-0 rounded-lg bg-gray-100 px-2 py-1 text-[10px] font-extrabold !text-black">{item.acronym}</span>}
                    </button>
                  )) : <p className="px-3 py-4 text-sm font-medium !text-black">Aucun établissement trouvé. Vérifiez votre recherche.</p>}
                </div>
              )}
              {errorOf('establishmentId') && <p className="mt-1.5 text-xs font-medium text-rose-600">{errorOf('establishmentId')}</p>}
              {selectedEstablishment && <p className="mt-2 text-xs font-semibold text-black">Établissement sélectionné : {selectedEstablishment.acronym ?? selectedEstablishment.name}</p>}
            </div>
          )}
        </div>
        {is2ie && (
          <div className="border-t border-line pt-6">
            <p className="mb-4 text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-600">Votre logement à 2iE</p>
            <LocationForm value={location} onChange={setLocation} errors={fieldErrors} />
          </div>
        )}

        {role === 'MERCHANT' && (
          <div className="space-y-4 border-t border-line pt-6">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-600">
              Votre boutique
            </p>
            <Input label="Nom de la boutique" icon={Store} value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Studio Kamboinsin" error={errorOf('storeName')} required />
            <div>
              <label htmlFor="register-description" className="mb-2 block text-sm font-semibold text-ink">
                Description de l'activité
              </label>
              <textarea
                id="register-description"
                aria-invalid={Boolean(errorOf('description'))}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Ce que vous vendez et ce qui rend votre boutique spéciale…"
                className={cn("w-full resize-none rounded-xl border bg-white px-4 py-3 text-sm text-ink outline-none transition-all placeholder:text-ink-soft focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10", errorOf('description') ? "border-rose-400" : "border-line")}
              />
              {errorOf('description') && <p className="mt-1.5 text-xs font-medium text-rose-600">{errorOf('description')}</p>}
            </div>
          </div>
        )}

        <section className="space-y-3 rounded-2xl border border-line bg-canvas p-4" aria-labelledby="legal-consent-title">
          <h2 id="legal-consent-title" className="text-sm font-extrabold text-ink">Documents à lire et accepter</h2>
          <p className="text-xs leading-relaxed text-ink-muted">L’inscription nécessite votre accord explicite pour chacun de ces documents. Vous pouvez les consulter avant de cocher les cases.</p>
          <label className="flex items-start gap-3 text-sm text-ink"><input id="accept-privacy" aria-invalid={Boolean(errorOf('acceptPrivacy'))} type="checkbox" checked={acceptPrivacy} onChange={(e) => setAcceptPrivacy(e.target.checked)} required className="mt-1 h-4 w-4 accent-brand-700" /><span>J’ai lu et j’accepte la <a className="font-bold text-brand-700 underline" href="/legal/confidentialite" target="_blank" rel="noreferrer">politique de confidentialité</a>.</span></label>
          <label className="flex items-start gap-3 text-sm text-ink"><input id="accept-terms" aria-invalid={Boolean(errorOf('acceptTerms'))} type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} required className="mt-1 h-4 w-4 accent-brand-700" /><span>J’ai lu et j’accepte les <a className="font-bold text-brand-700 underline" href="/legal/utilisation" target="_blank" rel="noreferrer">règles d’utilisation</a>.</span></label>
          <label className="flex items-start gap-3 text-sm text-ink"><input id="accept-management" aria-invalid={Boolean(errorOf('acceptManagement'))} type="checkbox" checked={acceptManagement} onChange={(e) => setAcceptManagement(e.target.checked)} required className="mt-1 h-4 w-4 accent-brand-700" /><span>J’ai lu et j’accepte la <a className="font-bold text-brand-700 underline" href="/legal/gestion" target="_blank" rel="noreferrer">politique de gestion et d’autorisation</a>.</span></label>
          {(!acceptPrivacy || !acceptTerms || !acceptManagement) && <p className="text-xs font-semibold text-rose-700">Les trois accords sont obligatoires pour créer le compte.</p>}
        </section>

        <Button type="submit" size="lg" fullWidth loading={loading} iconRight={<ArrowRight className="h-4 w-4" />}>
          Créer mon compte
        </Button>
      </form>
    </AuthShell>
  )
}
