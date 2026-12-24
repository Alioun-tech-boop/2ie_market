import { Component, type ErrorInfo, type ReactNode } from 'react'

type Props = { children: ReactNode }
type State = { hasError: boolean }

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Studify frontend rendering error:', error, info.componentStack)
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="flex min-h-screen items-center justify-center bg-slate-50 px-5 py-12 text-slate-900">
          <section role="alert" aria-live="assertive" className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-7 text-center shadow-xl sm:p-9">
            <div className="mx-auto mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-xl font-black text-blue-800" aria-hidden="true">!</div>
            <h1 className="text-xl font-black">Une erreur est survenue</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">Cette page n’a pas pu être affichée correctement. Rechargez Studify pour reprendre votre navigation.</p>
            <button type="button" onClick={() => window.location.reload()} className="mt-6 min-h-11 w-full rounded-xl bg-blue-800 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Recharger la page</button>
          </section>
        </main>
      )
    }
    return this.props.children
  }
}
