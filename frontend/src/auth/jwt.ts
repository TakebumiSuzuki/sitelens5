import type { JwtPayload } from '@/types'

// Client-side decode is for UX only (deciding what to render instantly on
// popup open). The server must always validate the signature and expiry;
// never trust anything this function returns for authorization decisions.

function b64urlDecode(input: string): string {
  const pad = input.length % 4 === 0 ? 0 : 4 - (input.length % 4)
  const padded = input + '='.repeat(pad)
  const base64 = padded.replace(/-/g, '+').replace(/_/g, '/')
  // atob is available in service workers and extension popups.
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder('utf-8').decode(bytes)
}

export function decodeJwtPayload(token: string): JwtPayload | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const json = b64urlDecode(parts[1])
    const parsed = JSON.parse(json) as Partial<JwtPayload>
    if (typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') return null
    if (typeof parsed.email !== 'string') return null
    return parsed as JwtPayload
  } catch {
    return null
  }
}

export function isJwtExpired(payload: JwtPayload, skewSeconds = 30): boolean {
  const nowSec = Math.floor(Date.now() / 1000)
  return payload.exp <= nowSec + skewSeconds
}
