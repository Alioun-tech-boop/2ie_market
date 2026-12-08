import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { Card } from '../ui/Card'
import { Logo } from '../ui/Logo'
import '../../auth-experience.css'
import '../../auth-video.css'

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
  const videoRef = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    video.muted = true
    const startPlayback = () => { void video.play().catch(() => undefined) }
    startPlayback()
    video.addEventListener('canplay', startPlayback)
    return () => video.removeEventListener('canplay', startPlayback)
  }, [])

  return (
    <main className="auth-experience">
      <video
        className="auth-background-video"
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
        aria-hidden="true"
        tabIndex={-1}
      >
        <source
          src="https://videos.pexels.com/video-files/7567372/7567372-hd_1920_1080_25fps.mp4"
          type="video/mp4"
        />
      </video>
      <div className="auth-video-shade" aria-hidden="true" />
      <Link to="/" className="auth-back-button">
        <ArrowLeft className="h-4 w-4" />
        <span>Retour</span>
      </Link>
      <div className="auth-ambient auth-ambient-one" aria-hidden="true" />
      <div className="auth-ambient auth-ambient-two" aria-hidden="true" />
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
