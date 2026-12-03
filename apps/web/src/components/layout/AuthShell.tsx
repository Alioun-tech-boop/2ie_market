import type { ReactNode } from 'react'
import { Card } from '../ui/Card'
import { Logo } from '../ui/Logo'
import '../../auth-experience.css'

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
}) {
  const isRegistration = title === 'Créer un compte'

  return (
    <main className="auth-experience">
      <div className="auth-ambient auth-ambient-one" aria-hidden="true" />
      <div className="auth-ambient auth-ambient-two" aria-hidden="true" />
      <div className="auth-ambient auth-ambient-three" aria-hidden="true" />
      <div className="auth-grid" aria-hidden="true" />
      <div className="auth-center">
        <Card className={`auth-panel w-full p-6 sm:p-9 ${isRegistration ? 'max-w-2xl' : 'max-w-xl'}`}>
          <div className="auth-card-heading">
            <div className="auth-logo-wrap"><Logo /></div>
            <div className="auth-heading-copy">
              <h1 className="auth-title">{title}</h1>
              <p className="auth-subtitle">{subtitle}</p>
            </div>
          </div>
          {children}
          {footer && <div className="auth-footer">{footer}</div>}
        </Card>
      </div>
    </main>
  )
}
