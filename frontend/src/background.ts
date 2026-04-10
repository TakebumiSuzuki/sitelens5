import { STATE_KEY, STORAGE_KEY } from '@/constants'
import type { AnalyzeState, BgMessage, BgResponse } from '@/types'

const API_URL = 'http://localhost:5000/api/analyze'
const REQUEST_TIMEOUT_MS = 60_000

let inflightController: AbortController | null = null

function saveState(state: AnalyzeState) {
  chrome.storage.local.set({ [STATE_KEY]: state })
}

chrome.runtime.onMessage.addListener(
  (message: BgMessage, _sender, sendResponse: (r: BgResponse) => void) => {
    if (message.type === 'CANCEL') {
      inflightController?.abort()
      inflightController = null
      saveState({ loading: false, requestId: -1, error: null, url: null })
      return false
    }

    if (message.type !== 'ANALYZE') return false

    inflightController?.abort()
    const controller = new AbortController()
    inflightController = controller
    const { requestId, url } = message
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    saveState({ loading: true, requestId, error: null, url })

    fetch(API_URL, {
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
        sendResponse({ ok: true, data, requestId })
      })
      .catch((err) => {
        const error =
          err instanceof DOMException && err.name === 'AbortError'
            ? 'Request cancelled.'
            : err instanceof Error
              ? err.message
              : 'Unknown error.'
        saveState({ loading: false, requestId, error, url })
        sendResponse({ ok: false, error, requestId })
      })
      .finally(() => {
        clearTimeout(timeoutId)
        if (inflightController === controller) inflightController = null
      })

    return true
  },
)
