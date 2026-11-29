import { Link } from '@tanstack/react-router'
import { Heart } from 'lucide-react'
import { ListingCard } from '../components/market/ListingCard'
import { buttonStyles } from '../components/ui/Button'
import { EmptyState } from '../components/ui/EmptyState'
import { Skeleton } from '../components/ui/Skeleton'
import { useFavorites } from '../context/FavoritesContext'
import { defaultSearchState } from '../lib/market'

export default function FavoritesPage() {
  const { favorites, loading } = useFavorites()

  return (
    <main className="min-h-screen bg-neutral-50 pb-28 pt-8">
      <div className="container-premium">
        <div className="mb-7">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-neutral-500">Votre sélection</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-black">Mes favoris</h1>
          <p className="mt-2 text-sm text-neutral-600">Retrouvez ici toutes les annonces que vous avez enregistrées.</p>
        </div>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {[0, 1, 2].map((item) => <Skeleton key={item} className="h-72 rounded-3xl" />)}
          </div>
        ) : favorites.length === 0 ? (
          <EmptyState icon={Heart} title="Aucun favori pour le moment"
            description="Appuyez sur le cœur d'une annonce pour la retrouver facilement ici."
            action={<Link to="/recherche" search={defaultSearchState} className={buttonStyles({ variant: 'primary' })}>Explorer les annonces</Link>} />
        ) : (
          <div className="grid min-w-0 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {favorites.map((favorite) => <ListingCard key={favorite.listing.id} listing={favorite.listing} />)}
          </div>
        )}
      </div>
    </main>
  )
}
