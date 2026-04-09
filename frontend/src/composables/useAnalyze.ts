import { onMounted, ref } from 'vue'
import type { AnalyzeResponse } from '@/types'

const API_URL = 'http://localhost:5000/api/analyze'
const STORAGE_KEY = 'lastResult'
const REQUEST_TIMEOUT_MS = 60_000

export function useAnalyze() {
  const loading = ref(false)
  const error = ref<string | null>(null)
  const result = ref<AnalyzeResponse | null>(null)

  onMounted(async () => {
    try {
      const stored = await chrome.storage.local.get(STORAGE_KEY)
      if (stored[STORAGE_KEY]) {
        result.value = stored[STORAGE_KEY] as AnalyzeResponse
      }
    } catch {
      // ignore restore errors
    }
  })

  async function getActiveTabHtml(): Promise<string> {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab?.id) {
      throw new Error('No active tab found.')
    }
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => document.documentElement.outerHTML,
    })
    if (typeof injection?.result !== 'string') {
      throw new Error('Failed to extract page HTML.')
    }
    return injection.result
  }

  async function analyze() {
    loading.value = true
    error.value = null

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

    try {
      const html = await getActiveTabHtml()

      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ page_content: html }),
        signal: controller.signal,
      })

      if (!res.ok) {
        throw new Error(`Request failed: ${res.status} ${res.statusText}`)
      }

      const data = (await res.json()) as AnalyzeResponse
      result.value = data
      await chrome.storage.local.set({ [STORAGE_KEY]: data })
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        error.value = 'Request timed out.'
      } else if (err instanceof Error) {
        error.value = err.message
      } else {
        error.value = 'Unknown error.'
      }
    } finally {
      clearTimeout(timeoutId)
      loading.value = false
    }
  }

  return { loading, error, result, analyze }
}
