import { MarketplaceToolbar } from '../layout/MarketplaceToolbar'
import type { SiteFilter } from '../ui/SearchBar'

export function HeroSection({
  query,
  onQueryChange,
  onSubmit,
}: {
  query: string
  onQueryChange: (value: string) => void
  site: SiteFilter
  onSiteChange: (site: SiteFilter) => void
  onSubmit: () => void
  onBrowse: () => void
}) {
  return (
    <section id="accueil" className="bg-white">
      <MarketplaceToolbar value={query} onChange={onQueryChange} onSubmit={onSubmit} />
    </section>
  )
}
