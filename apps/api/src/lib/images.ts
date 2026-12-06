import { randomUUID } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { config } from '../config'
import { HttpError } from './errors'

export interface StoredImage {
  url: string
  thumbUrl: string
  width: number
  height: number
  bytes: number
}

const ALLOWED_MIME = new Map([
  ['image/jpeg', 'jpeg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
])

function hasAllowedImageSignature(input: Buffer, mimetype: string): boolean {
  if (mimetype === 'image/jpeg') {
    return input.length >= 3 && input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff
  }
  if (mimetype === 'image/png') {
    return input.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  }
  if (mimetype === 'image/webp') {
    return input.length >= 12 &&
      input.subarray(0, 4).toString('ascii') === 'RIFF' &&
      input.subarray(8, 12).toString('ascii') === 'WEBP'
  }
  return false
}

function storageIsConfigured() {
  return Boolean(config.supabaseUrl && config.supabaseServiceRoleKey && config.supabaseStorageBucket)
}

async function uploadToSupabase(filename: string, data: Buffer): Promise<string> {
  const bucket = encodeURIComponent(config.supabaseStorageBucket)
  const objectPath = encodeURIComponent(filename)
  const endpoint = `${config.supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`

  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: config.supabaseServiceRoleKey,
        Authorization: `Bearer ${config.supabaseServiceRoleKey}`,
        'Content-Type': 'image/webp',
        'x-upsert': 'false',
        'Cache-Control': 'public, max-age=31536000, immutable',
      },
      body: new Uint8Array(data),
    })
  } catch {
    throw new HttpError(502, 'STORAGE_UNAVAILABLE', 'Le stockage des images est momentanément indisponible.')
  }

  if (!response.ok) {
    // Ne jamais renvoyer au navigateur la réponse brute du fournisseur (elle peut contenir des détails internes).
    throw new HttpError(502, 'STORAGE_UPLOAD_FAILED', 'L’image n’a pas pu être enregistrée. Vérifiez la configuration du stockage.')
  }

  return `${config.supabaseUrl}/storage/v1/object/public/${bucket}/${objectPath}`
}

/**
 * Convertit les images en WebP sans métadonnées, génère une vignette,
 * puis les conserve dans Supabase Storage en production. Le disque local
 * reste réservé au développement : le disque éphémère de Render ne convient
 * pas à la conservation des photos de profils, logos et annonces.
 */
export async function storeOptimizedImage(input: Buffer, mimetype: string): Promise<StoredImage> {
  if (!ALLOWED_MIME.has(mimetype) || !hasAllowedImageSignature(input, mimetype)) {
    throw new HttpError(415, 'INVALID_IMAGE', 'Formats acceptés : JPEG, PNG ou WebP valides.')
  }
  if (input.byteLength > config.maxPhotoBytes) {
    throw new HttpError(413, 'FILE_TOO_LARGE', 'L’image ne doit pas dépasser 2 Mo.')
  }

  try {
    const source = sharp(input, {
      failOn: 'error',
      limitInputPixels: 40_000_000,
    }).rotate()

    const main = await source
      .clone()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, effort: 4 })
      .toBuffer({ resolveWithObject: true })

    const thumb = await source
      .clone()
      .resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 72, effort: 4 })
      .toBuffer()

    const filename = `${randomUUID()}.webp`
    const thumbFilename = `thumb-${filename}`

    let url: string
    let thumbUrl: string

    if (storageIsConfigured()) {
      ;[url, thumbUrl] = await Promise.all([
        uploadToSupabase(filename, main.data),
        uploadToSupabase(thumbFilename, thumb),
      ])
    } else {
      if (config.nodeEnv === 'production') {
        throw new HttpError(503, 'STORAGE_NOT_CONFIGURED', 'Le stockage permanent des images n’est pas encore configuré.')
      }
      await mkdir(config.uploadsDir, { recursive: true })
      await Promise.all([
        writeFile(join(config.uploadsDir, filename), main.data),
        writeFile(join(config.uploadsDir, thumbFilename), thumb),
      ])
      url = `/uploads/${filename}`
      thumbUrl = `/uploads/${thumbFilename}`
    }

    return {
      url,
      thumbUrl,
      width: main.info.width,
      height: main.info.height,
      bytes: main.info.size,
    }
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(415, 'INVALID_IMAGE', 'Image illisible ou corrompue.')
  }
}


/** Stocke un justificatif dans un bucket privé et renvoie uniquement sa clé interne. */
export async function storePrivateImage(input: Buffer, mimetype: string): Promise<string> {
  const isPdf = mimetype === 'application/pdf'
  if ((!isPdf && (!ALLOWED_MIME.has(mimetype) || !hasAllowedImageSignature(input, mimetype))) ||
      (isPdf && input.subarray(0, 5).toString('ascii') !== '%PDF-')) {
    throw new HttpError(415, 'INVALID_IMAGE', 'Formats acceptés : JPEG, PNG, WebP ou PDF valides.')
  }
  if (input.byteLength > config.maxPhotoBytes) {
    throw new HttpError(413, 'FILE_TOO_LARGE', 'Le justificatif ne doit pas dépasser 2 Mo.')
  }
  if (isPdf && input.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new HttpError(415, 'INVALID_IMAGE', 'Le fichier PDF est invalide ou illisible.')
  }
  try {
    const storedData = isPdf
      ? input
      : await sharp(input, { failOn: 'error', limitInputPixels: 40_000_000 })
          .rotate()
          .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82, effort: 4 })
          .toBuffer()
    const extension = isPdf ? 'pdf' : 'webp'
    const contentType = isPdf ? 'application/pdf' : 'image/webp'
    const filename = `seller-proofs/${randomUUID()}.${extension}`
    if (storageIsConfigured()) {
      const bucket = encodeURIComponent(config.supabasePrivateBucket)
      const objectPath = filename.split('/').map(encodeURIComponent).join('/')
      let response: Response
      try {
        response = await fetch(`${config.supabaseUrl}/storage/v1/object/${bucket}/${objectPath}`, {
          method: 'POST',
          headers: {
            apikey: config.supabaseServiceRoleKey,
            Authorization: `Bearer ${config.supabaseServiceRoleKey}`,
            'Content-Type': contentType,
            'x-upsert': 'false',
          },
          body: new Uint8Array(storedData),
        })
      } catch {
        throw new HttpError(502, 'STORAGE_UNAVAILABLE', 'Le stockage du justificatif est momentanément indisponible.')
      }
      if (!response.ok) throw new HttpError(502, 'STORAGE_UPLOAD_FAILED', 'Le justificatif n’a pas pu être enregistré.')
      return filename
    }
    if (config.nodeEnv === 'production') {
      throw new HttpError(503, 'STORAGE_NOT_CONFIGURED', 'Le stockage privé des justificatifs n’est pas configuré.')
    }
    await mkdir(join(config.uploadsDir, 'seller-proofs'), { recursive: true })
    await writeFile(join(config.uploadsDir, filename), storedData)
    return `/uploads/${filename}`
  } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(415, 'INVALID_IMAGE', 'Fichier illisible ou corrompu.')
  }
}

/** Génère une URL signée courte pour qu'un administrateur consulte un justificatif privé. */
export async function signedPrivateImageUrl(objectPath: string | null): Promise<string | null> {
  if (!objectPath) return null
  if (objectPath.startsWith('/uploads/seller-proofs/')) {
    const filename = objectPath.slice('/uploads/seller-proofs/'.length)
    if (!/^[0-9a-f-]{36}\.(?:pdf|webp)$/i.test(filename)) return null
    // Le fichier local est servi uniquement par une route admin authentifiée.
    return `/api/v1/admin/private-proofs/${filename}`
  }
  // Ne jamais exposer une URL arbitraire ou un chemin public comme justificatif privé.
  if (/^https?:\/\//i.test(objectPath) || objectPath.startsWith('/uploads/')) return null
  const bucket = encodeURIComponent(config.supabasePrivateBucket)
  const path = objectPath.split('/').map(encodeURIComponent).join('/')
  let response: Response
  try {
    response = await fetch(`${config.supabaseUrl}/storage/v1/object/sign/${bucket}/${path}`, {
      method: 'POST',
      headers: {
        apikey: config.supabaseServiceRoleKey,
        Authorization: `Bearer ${config.supabaseServiceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ expiresIn: 600 }),
    })
  } catch {
    throw new HttpError(502, 'STORAGE_UNAVAILABLE', 'Le justificatif est temporairement inaccessible.')
  }
  if (!response.ok) throw new HttpError(502, 'STORAGE_SIGN_FAILED', 'Impossible de générer le lien sécurisé du justificatif.')
  const data = await response.json() as { signedURL?: string }
  if (!data.signedURL) throw new HttpError(502, 'STORAGE_SIGN_FAILED', 'Le lien sécurisé du justificatif est invalide.')
  return `${config.supabaseUrl}/storage/v1${data.signedURL.startsWith('/') ? data.signedURL : `/${data.signedURL}`}`
}
