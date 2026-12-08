import { useState, type FormEvent } from 'react'
import { MapPin, Navigation, Save } from 'lucide-react'
import { Button } from '../ui/Button'
import { useToast } from '../ui/Toast'
import { marketApi, type MerchantStoreProfile } from '../../lib/market'

export function StoreLocationEditor({ store, onSaved }: { store: MerchantStoreProfile; onSaved: (location: Pick<MerchantStoreProfile, 'addressLine' | 'city' | 'district' | 'landmark' | 'latitude' | 'longitude'>) => void }) {
  const { showToast } = useToast()
  const [addressLine, setAddressLine] = useState(store.addressLine ?? '')
  const [city, setCity] = useState(store.city ?? '')
  const [district, setDistrict] = useState(store.district ?? '')
  const [landmark, setLandmark] = useState(store.landmark ?? '')
  const [latitude, setLatitude] = useState(store.latitude == null ? '' : String(store.latitude))
  const [longitude, setLongitude] = useState(store.longitude == null ? '' : String(store.longitude))
  const [saving, setSaving] = useState(false); const [locating, setLocating] = useState(false)
  function useCurrentPosition() {
    if (!navigator.geolocation) { showToast({ tone: 'info', title: 'GPS indisponible', description: 'Saisissez les coordonnées manuellement.' }); return }
    setLocating(true)
    navigator.geolocation.getCurrentPosition((position) => { setLatitude(position.coords.latitude.toFixed(7)); setLongitude(position.coords.longitude.toFixed(7)); setLocating(false); showToast({ tone: 'success', title: 'Position récupérée', description: 'Vérifiez que le repère correspond bien à votre boutique.' }) }, () => { setLocating(false); showToast({ tone: 'info', title: 'Position non récupérée', description: 'Autorisez la localisation ou saisissez les coordonnées manuellement.' }) }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const lat = latitude.trim() ? Number(latitude) : null; const lng = longitude.trim() ? Number(longitude) : null
    if ((lat == null) !== (lng == null) || (lat != null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) || (lng != null && (!Number.isFinite(lng) || lng < -180 || lng > 180))) { showToast({ tone: 'info', title: 'Coordonnées invalides', description: 'Renseignez une latitude et une longitude valides, ou laissez les deux champs vides.' }); return }
    setSaving(true)
    try { const result = await marketApi.updateStoreLocation({ addressLine: addressLine.trim(), city: city.trim(), district: district.trim() || null, landmark: landmark.trim() || null, latitude: lat, longitude: lng }); onSaved(result.location); showToast({ tone: 'success', title: 'Localisation enregistrée', description: 'La nouvelle adresse sera jointe aux prochaines commandes.' }) }
    catch (error) { showToast({ tone: 'info', title: 'Enregistrement impossible', description: error instanceof Error ? error.message : 'Vérifiez les informations et réessayez.' }) }
    finally { setSaving(false) }
  }
  return <section><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-extrabold text-ink">Localisation précise de la boutique</h3><p className="mt-1 text-xs text-ink-muted">Cette adresse sera affichée au client dans le détail de sa commande.</p></div><MapPin className="h-5 w-5 text-brand-600" /></div>
    <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={submit}>
      <label className="text-xs font-semibold text-ink">Ville *<input required minLength={2} maxLength={100} value={city} onChange={(e) => setCity(e.target.value)} placeholder="Ouagadougou" className="mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-ink">Quartier / secteur<input maxLength={120} value={district} onChange={(e) => setDistrict(e.target.value)} placeholder="Ex. : Zone du Bois" className="mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-ink sm:col-span-2">Adresse précise *<input required minLength={5} maxLength={240} value={addressLine} onChange={(e) => setAddressLine(e.target.value)} placeholder="Rue, numéro, secteur, parcelle…" className="mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal" /></label>
      <label className="text-xs font-semibold text-ink sm:col-span-2">Point de repère<input maxLength={180} value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="À côté de…, en face de…" className="mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm font-normal" /></label>
      <div className="sm:col-span-2"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs font-bold text-ink">Coordonnées GPS (facultatif)</p><button type="button" onClick={useCurrentPosition} disabled={locating} className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 disabled:opacity-50"><Navigation className="h-3.5 w-3.5" />{locating ? 'Localisation…' : 'Utiliser ma position'}</button></div><div className="mt-2 grid gap-3 sm:grid-cols-2"><label className="text-xs text-ink-muted">Latitude<input inputMode="decimal" value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="12.3714" className="mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink" /></label><label className="text-xs text-ink-muted">Longitude<input inputMode="decimal" value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="-1.5197" className="mt-1 h-11 w-full rounded-xl border border-line bg-white px-3 text-sm text-ink" /></label></div></div>
      <div className="sm:col-span-2 flex justify-end"><Button type="submit" disabled={saving}><Save className="h-4 w-4" />{saving ? 'Enregistrement…' : 'Enregistrer la localisation'}</Button></div>
    </form></section>
}
