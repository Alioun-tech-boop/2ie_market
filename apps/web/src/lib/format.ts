const numberFormatter = new Intl.NumberFormat('fr-FR')

/** Les prix sont stockés en centimes (RG-05). 0 s'affiche « Gratuit ». */
export function formatPrice(priceCents: number): string {
  if (priceCents === 0) return 'Gratuit'
  return `${numberFormatter.format(priceCents / 100)} F`
}


export function siteLabel(site: 'KAMBOINSIN' | 'OUAGA' | null | undefined): string {
  if (site === 'KAMBOINSIN') return 'Kamboinsin'
  if (site === 'OUAGA') return 'Ouaga'
  return 'Lieu non renseigné'
}
