const FALLBACK_ICON = '/studify-icon.svg'

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let payload = {}
    try {
      payload = event.data ? event.data.json() : {}
    } catch {
      payload = { body: event.data ? event.data.text() : 'Vous avez une nouvelle notification.' }
    }

    // Toujours afficher la notification système, même si Studify est ouvert.
    // Le toast intégré à la page ne remplace pas la notification du système.
    const title = typeof payload.title === 'string' ? payload.title : 'Studify'
    const options = {
      body: typeof payload.body === 'string' ? payload.body : 'Vous avez une nouvelle notification.',
      icon: FALLBACK_ICON,
      badge: FALLBACK_ICON,
      tag: typeof payload.tag === 'string' ? payload.tag : 'studify-notification',
      renotify: true,
      data: { href: typeof payload.href === 'string' ? payload.href : '/' },
      vibrate: [120, 60, 120],
    }
    await self.registration.showNotification(title, options)
  })())
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(
    typeof event.notification.data?.href === 'string' ? event.notification.data.href : '/',
    self.location.origin,
  )
  if (target.origin !== self.location.origin) return

  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of windows) {
      if (new URL(client.url).origin === self.location.origin) {
        await client.focus()
        if ('navigate' in client && client.url !== target.href) await client.navigate(target.href)
        return
      }
    }
    await self.clients.openWindow(target.href)
  })())
})

