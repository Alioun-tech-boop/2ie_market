import ipaddr from 'ipaddr.js'

/**
 * Normalise l'adresse réseau observée par le socket HTTP.
 * N'accepte volontairement aucun en-tête fourni par le client.
 */
export function normalizeClientNetwork(ip: string): string {
  if (ipaddr.IPv6.isValid(ip)) {
    const address = ipaddr.IPv6.parse(ip)
    if (address.isIPv4MappedAddress()) {
      return `ipv4:${address.toIPv4Address().toString()}`
    }
    // Regrouper les IPv6 par /64 pour limiter la rotation d'adresses hôtes.
    const prefix64 = address.parts.slice(0, 4).map((part) => part.toString(16)).join(':')
    return `ipv6:${prefix64}::/64`
  }
  if (ipaddr.IPv4.isValid(ip)) {
    return `ipv4:${ipaddr.IPv4.parse(ip).toString()}`
  }
  return 'unknown'
}
