import { API_BASE, JWT_KEY, STATE_KEY, STORAGE_KEY } from '@/constants'
import type { AnalyzeState, BgMessage, BgResponse } from '@/types'
import { decodeJwtPayload } from '@/auth/jwt'

const ANALYZE_URL = `${API_BASE}/api/analyze`
const AUTH_URL_ENDPOINT = `${API_BASE}/api/auth/google/url`
const AUTH_CALLBACK_ENDPOINT = `${API_BASE}/api/auth/google/callback`
const AUTH_VERIFY_ENDPOINT = `${API_BASE}/api/auth/verify`
const REQUEST_TIMEOUT_MS = 60_000

let inflightController: AbortController | null = null

function saveState(state: AnalyzeState) {
  chrome.storage.local.set({ [STATE_KEY]: state })
}

// ---------------------------------------------------------------------------
// Auth helpers. Each returns a concrete BgResponse; the message listener wraps
// them in a Promise and calls sendResponse once the promise settles.
// ---------------------------------------------------------------------------

async function handleLogin(): Promise<BgResponse> {
  try {
    const urlResp = await fetch(AUTH_URL_ENDPOINT, { method: 'POST' })
    if (!urlResp.ok) {
      return { ok: false, kind: 'login', error: `auth url request failed: ${urlResp.status}` }
    }
    const { auth_url } = (await urlResp.json()) as { auth_url: string }

    const redirectUrl = await new Promise<string>((resolve, reject) => {
      chrome.identity.launchWebAuthFlow(
        { url: auth_url, interactive: true },
        (responseUrl) => {
          const lastErr = chrome.runtime.lastError
          if (lastErr) {
            reject(new Error(lastErr.message || 'launchWebAuthFlow failed'))
            return
          }
          if (!responseUrl) {
            reject(new Error('No redirect URL from Google.'))
            return
          }
          resolve(responseUrl)
        },
      )
    })

    const parsed = new URL(redirectUrl)
    const err = parsed.searchParams.get('error')
    if (err) {
      return { ok: false, kind: 'login', error: `Google error: ${err}` }
    }
    const code = parsed.searchParams.get('code')
    const state = parsed.searchParams.get('state')
    if (!code || !state) {
      return { ok: false, kind: 'login', error: 'Missing code/state in redirect.' }
    }

    const cbResp = await fetch(AUTH_CALLBACK_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, state }),
    })
    if (!cbResp.ok) {
      const body = await cbResp.text()
      return { ok: false, kind: 'login', error: `callback failed: ${cbResp.status} ${body}` }
    }
    const { jwt } = (await cbResp.json()) as { jwt: string }
    const payload = decodeJwtPayload(jwt)
    if (!payload) {
      return { ok: false, kind: 'login', error: 'Malformed JWT returned.' }
    }

    await chrome.storage.local.set({ [JWT_KEY]: jwt })
    return { ok: true, kind: 'login', jwt, email: payload.email, exp: payload.exp }
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown login error.'
    return { ok: false, kind: 'login', error: msg }
  }
}

async function handleVerify(): Promise<BgResponse> {
  const stored = await chrome.storage.local.get(JWT_KEY)
  const jwt = stored[JWT_KEY] as string | undefined
  if (!jwt) return { ok: true, kind: 'verify', valid: false }

  try {
    const res = await fetch(AUTH_VERIFY_ENDPOINT, {
      headers: { Authorization: `Bearer ${jwt}` },
    })
    if (res.ok) return { ok: true, kind: 'verify', valid: true }
    if (res.status === 401 || res.status === 403) {
      await chrome.storage.local.remove(JWT_KEY)
      return { ok: true, kind: 'verify', valid: false }
    }
    // For other statuses (5xx, network errors) don't clobber the local token —
    // we only invalidate on explicit auth rejections.
    return { ok: true, kind: 'verify', valid: true }
  } catch {
    return { ok: true, kind: 'verify', valid: true }
  }
}

async function handleLogout(): Promise<BgResponse> {
  await chrome.storage.local.remove(JWT_KEY)
  return { ok: true, kind: 'logout' }
}

// ---------------------------------------------------------------------------
// Message dispatcher
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener(
  (message: BgMessage, _sender, sendResponse: (r: BgResponse) => void) => {
    if (message.type === 'CANCEL') {
      inflightController?.abort()
      inflightController = null
      saveState({ loading: false, requestId: -1, error: null, url: null })
      return false
    }

    if (message.type === 'LOGIN') {
      handleLogin().then(sendResponse)
      return true
    }

    if (message.type === 'LOGOUT') {
      handleLogout().then(sendResponse)
      return true
    }

    if (message.type === 'VERIFY_TOKEN') {
      handleVerify().then(sendResponse)
      return true
    }

    if (message.type !== 'ANALYZE') return false

    inflightController?.abort()
    const controller = new AbortController()
    inflightController = controller
    const { requestId, url } = message
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    saveState({ loading: true, requestId, error: null, url })

    fetch(ANALYZE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page_content: message.html }),
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Request failed: ${res.status} ${res.statusText}`)
        const data = await res.json()
        await chrome.storage.local.set({
          [STORAGE_KEY]: data,
          [STATE_KEY]: { loading: false, requestId, error: null, url } satisfies AnalyzeState,
        })
        sendResponse({ ok: true, kind: 'analyze', data, requestId })
      })
      .catch((err) => {
        const error =
          err instanceof DOMException && err.name === 'AbortError'
            ? 'Request cancelled.'
            : err instanceof Error
              ? err.message
              : 'Unknown error.'
        saveState({ loading: false, requestId, error, url })
        sendResponse({ ok: false, kind: 'analyze', error, requestId })
      })
      .finally(() => {
        clearTimeout(timeoutId)
        if (inflightController === controller) inflightController = null
      })

    return true
  },
)
