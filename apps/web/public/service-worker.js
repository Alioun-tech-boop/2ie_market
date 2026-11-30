const FALLBACK_ICON = '/favicon.ico'

self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { body: event.data ? event.data.text() : 'Vous avez une nouvelle notification.' }
  }

  const title = typeof payload.title === 'string' ? payload.title : 'Studify'
  const options = {
    body: typeof payload.body === 'string' ? payload.body : 'Vous avez une nouvelle notification.',
    icon: FALLBACK_ICON,
    badge: FALLBACK_ICON,
    tag: typeof payload.tag === 'string' ? payload.tag : 'studify-notification',
    renotify: false,
    data: { href: typeof payload.href === 'string' ? payload.href : '/' },
    vibrate: [120, 60, 120],
  }
  event.waitUntil(self.registration.showNotification(title, options))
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

self.addEventListener('pushsubscriptionchange', (event) => {
  // The browser may rotate a subscription. The next app visit will re-register
  // and synchronize it with the authenticated API.
  event.waitUntil(self.registration.unregister().then(() => self.registration.register('/service-worker.js')))
})
