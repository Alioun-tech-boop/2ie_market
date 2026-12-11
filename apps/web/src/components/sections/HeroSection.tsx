import type { SiteFilter } from '../../lib/market'
import { MarketplaceToolbar } from '../layout/MarketplaceToolbar'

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
    <section id="accueil" className="sticky top-0 z-[60] w-full bg-white">
      <MarketplaceToolbar value={query} onChange={onQueryChange} onSubmit={onSubmit} showHomeSections />
    </section>
  )
}
