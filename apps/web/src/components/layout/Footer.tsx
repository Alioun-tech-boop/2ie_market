import { usePlatform } from '../../context/PlatformContext'

const columns = [
  {
    title: 'Marketplace',
    links: ['Comment ça marche', 'Devenir vendeur', 'Nos boutiques', 'Foire aux questions'],
  },
  {
    title: 'Découvrir',
    links: ['Produits', 'Articles d’occasion', 'Services', 'Bonnes affaires'],
  },
  {
    title: 'Aide',
    links: ['Commandes', 'Remise & rendez-vous', 'Contacter un vendeur', 'Signaler une annonce'],
  },
]

export function Footer({ onInfo }: { onInfo: (message: string) => void }) {
  const { platform } = usePlatform()

  return (
    <footer id="inscription" className="border-t border-line bg-canvas">
      <div className="container-premium py-14 lg:py-16">
        <div className="grid gap-10 lg:grid-cols-[1.4fr_2fr]">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-black">Studify</h2>
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-ink-muted">
              La marketplace des établissements d’enseignement supérieur du Burkina Faso. Achetez, vendez et échangez entre étudiants et communautés, simplement et en toute confiance.
            </p>
            {platform.supportEmail && (
              <a href={`mailto:${platform.supportEmail}`} className="mt-4 inline-block text-xs font-semibold text-brand-700 hover:underline">
                Support : {platform.supportEmail}
              </a>
            )}
          </div>

          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {columns.map((column) => (
              <div key={column.title}>
                <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-brand-900">
                  {column.title}
                </h3>
                <ul className="mt-4 space-y-3">
                  {column.links.map((link) => (
                    <li key={link}>
                      <button
                        type="button"
                        onClick={() => onInfo(`${link} — contenu disponible prochainement`)}
                        className="text-left text-sm text-ink-muted transition-colors hover:text-brand-700"
                      >
                        {link}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-line pt-6 text-xs text-ink-soft sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Studify. La marketplace de votre communauté.</p>
          <p>Aucun paiement en ligne — remise en main propre ou point de rendez-vous.</p>
        </div>
      </div>
    </footer>
  )
}
