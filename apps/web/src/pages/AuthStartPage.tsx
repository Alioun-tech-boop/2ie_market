import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'

export default function AuthStartPage() {
  const navigate = useNavigate()
  const [choice, setChoice] = useState(false)

  return (
    <main className="auth-experience auth-start">
      <div className="auth-background-photo" aria-hidden="true" />
      <div className="auth-video-shade" aria-hidden="true" />
      <div className="auth-start-content">
        {!choice ? (
          <button type="button" className="auth-next-button" onClick={() => setChoice(true)} aria-label="Suivant">
            <span>Suivant</span><ArrowRight className="h-5 w-5" />
          </button>
        ) : (
          <div className="auth-choice-panel">
            <button type="button" className="auth-choice-back" onClick={() => setChoice(false)} aria-label="Retour">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <button type="button" className="auth-choice-button" onClick={() => void navigate({ to: '/inscription' })}>
              S’inscrire <ArrowRight className="h-4 w-4" />
            </button>
            <button type="button" className="auth-choice-button auth-choice-secondary" onClick={() => void navigate({ to: '/connexion' })}>
              Se connecter <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </main>
  )
}
