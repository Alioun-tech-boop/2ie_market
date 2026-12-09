import { z } from 'zod/v3'

export const httpsUrlSchema = z.string().url().max(500).refine((value) => {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password
  } catch {
    return false
  }
}, 'Une URL HTTPS valide est obligatoire.')
