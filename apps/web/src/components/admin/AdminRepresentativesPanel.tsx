import { useEffect, useState } from 'react'
import { BadgeCheck, Building2, Globe2, UserRound } from 'lucide-react'
import { Card } from '../ui/Card'
import { Button } from '../ui/Button'
import { marketApi, type Establishment } from '../../lib/market'
import { userErrorMessage } from '../../lib/auth'
import { adminApi } from '../../lib/admin'

type Candidate = { id: string; firstName: string; lastName: string; email: string; role: string }
type CurrentRepresentative = { id: string; firstName: string; lastName: string; email: string } | null

export function AdminRepresentativesPanel() {
  const [schools, setSchools] = useState<Establishment[]>([])
  const [schoolId, setSchoolId] = useState('')
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [current, setCurrent] = useState<CurrentRepresentative>(null)
  const [selected, setSelected] = useState('')
  const [globalCandidates, setGlobalCandidates] = useState<Candidate[]>([])
  const [globalCurrent, setGlobalCurrent] = useState<CurrentRepresentative>(null)
  const [globalSelected, setGlobalSelected] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [globalSaving, setGlobalSaving] = useState(false)
  const [error, setError] = useState('')

  async function loadSchools() {
    try {
      const r = await marketApi.establishments()
      setSchools(r.establishments)
      if (!schoolId && r.establishments[0]) setSchoolId(r.establishments[0].id)
    } catch (e) {
      setError(userErrorMessage(e, 'La liste des établissements n’a pas pu être chargée.'))
    } finally { setLoading(false) }
  }
  async function loadCandidates(id: string) {
    if (!id) return
    setError('')
    try {
      const r = await adminApi.representativeCandidates(id)
      setCandidates(r.users)
      setCurrent(r.establishment.representativeUser)
      setSelected(r.establishment.representativeUser?.id ?? '')
    } catch (e) { setError(userErrorMessage(e, 'Les utilisateurs de cet établissement n’ont pas pu être chargés.')) }
  }
  async function loadGlobal() {
    try {
      const r = await adminApi.globalEventRepresentatives()
      setGlobalCandidates(r.users)
      setGlobalCurrent(r.current)
      setGlobalSelected(r.current?.id ?? '')
    } catch (e) { setError(userErrorMessage(e, 'Les représentants indépendants n’ont pas pu être chargés.')) }
  }
  useEffect(() => { void loadSchools(); void loadGlobal() }, [])
  useEffect(() => { if (schoolId) void loadCandidates(schoolId) }, [schoolId])

  async function saveSchool() {
    setSaving(true); setError('')
    try {
      const r = await adminApi.setRepresentative(schoolId, selected || null)
      setCurrent(r.establishment.representativeUser)
      setSelected(r.establishment.representativeUser?.id ?? '')
    } catch (e) { setError(userErrorMessage(e, 'La désignation du représentant de l’établissement a échoué.')) }
    finally { setSaving(false) }
  }
  async function saveGlobal() {
    setGlobalSaving(true); setError('')
    try {
      const r = await adminApi.setGlobalEventRepresentative(globalSelected || null)
      setGlobalCurrent(r.current)
      setGlobalSelected(r.current?.id ?? '')
    } catch (e) { setError(userErrorMessage(e, 'La désignation du représentant public a échoué.')) }
    finally { setGlobalSaving(false) }
  }

  return <div className="space-y-5">
    <Card className="space-y-4 p-5 sm:p-6">
      <div className="flex items-start gap-3"><Building2 className="mt-1 h-5 w-5 text-brand-600" /><div><h2 className="font-black text-ink">Représentants des établissements</h2><p className="mt-1 text-sm text-ink-muted">Un représentant actif par établissement. Il gère les événements de son établissement et peut choisir leur visibilité.</p></div></div>
      {loading ? <p className="text-sm text-ink-muted">Chargement…</p> : <>
        <label className="grid gap-1 text-sm font-bold text-ink">Établissement<select value={schoolId} onChange={e => setSchoolId(e.target.value)} className="h-11 rounded-xl border border-line px-3">{schools.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        {current ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><p className="text-xs font-black text-emerald-800">Représentant actuellement désigné</p><p className="mt-1 text-sm font-bold text-ink">{current.firstName} {current.lastName}</p><p className="text-xs text-ink-muted">{current.email}</p></div> : <p className="rounded-xl bg-neutral-50 p-3 text-sm text-ink-muted">Aucun représentant désigné.</p>}
        <label className="grid gap-1 text-sm font-bold text-ink">Choisir un utilisateur actif de cet établissement<select value={selected} onChange={e => setSelected(e.target.value)} className="h-11 rounded-xl border border-line px-3"><option value="">Aucun représentant</option>{candidates.map(c => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} — {c.email}</option>)}</select></label>
        <Button loading={saving} onClick={() => void saveSchool()} iconLeft={<BadgeCheck className="h-4 w-4" />}>Enregistrer la désignation</Button>
      </>}
    </Card>
    <Card className="space-y-4 p-5 sm:p-6">
      <div className="flex items-start gap-3"><Globe2 className="mt-1 h-5 w-5 text-brand-600" /><div><h2 className="font-black text-ink">Représentant indépendant — événements publics</h2><p className="mt-1 text-sm text-ink-muted">Désignez un compte actif marqué non étudiant et sans établissement universitaire. Il n’est rattaché à aucune université et ses événements sont automatiquement publics, visibles par tous les utilisateurs de Studify.</p></div></div>
      {globalCurrent ? <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3"><p className="text-xs font-black text-emerald-800">Représentant indépendant actuellement désigné</p><p className="mt-1 text-sm font-bold text-ink">{globalCurrent.firstName} {globalCurrent.lastName}</p><p className="text-xs text-ink-muted">{globalCurrent.email}</p></div> : <p className="rounded-xl bg-neutral-50 p-3 text-sm text-ink-muted">Aucun représentant indépendant désigné.</p>}
      <label className="grid gap-1 text-sm font-bold text-ink">Choisir un compte non étudiant sans université associée<select value={globalSelected} onChange={e => setGlobalSelected(e.target.value)} className="h-11 rounded-xl border border-line px-3"><option value="">Aucun représentant indépendant</option>{globalCandidates.map(c => <option key={c.id} value={c.id}>{c.firstName} {c.lastName} — {c.email}</option>)}</select></label>
      <Button loading={globalSaving} onClick={() => void saveGlobal()} iconLeft={<BadgeCheck className="h-4 w-4" />}>Enregistrer le représentant indépendant</Button>
    </Card>
    <Card className="p-5"><div className="flex items-start gap-3"><UserRound className="h-5 w-5 text-brand-600" /><div><h3 className="font-black text-ink">Droits des représentants</h3><p className="mt-1 text-sm leading-6 text-ink-muted">Les représentants d’établissement peuvent créer des événements publics ou réservés à leur établissement. Le représentant indépendant n’est rattaché à aucune université et ne peut publier que des événements publics. Aucun représentant ne reçoit les droits d’administration.</p></div></div></Card>
    {error && <p role="alert" className="text-sm font-semibold text-rose-700">{error}</p>}
  </div>
}
