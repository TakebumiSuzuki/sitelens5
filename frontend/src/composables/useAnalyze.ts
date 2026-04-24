import { onMounted, onUnmounted, ref } from 'vue'
import { STATE_KEY, STORAGE_KEY } from '@/constants'
import type { AnalyzeResponse, AnalyzeState, BgMessage, BgResponse } from '@/types'

let nextRequestId = 0

export function useAnalyze() {
  const loading = ref(false)
  const error = ref<string | null>(null)
  const result = ref<AnalyzeResponse | null>(null)
  const analyzingUrl = ref<string | null>(null)
  let activeRequestId = -1

  function applyState(state: AnalyzeState) {
    loading.value = state.loading
    error.value = state.error
    analyzingUrl.value = state.url
    activeRequestId = state.requestId
  }

  function onStorageChanged(changes: { [key: string]: chrome.storage.StorageChange }) {
    if (changes[STATE_KEY]) {
      applyState(changes[STATE_KEY].newValue as AnalyzeState)
    }
    if (changes[STORAGE_KEY]) {
      result.value = changes[STORAGE_KEY].newValue as AnalyzeResponse
    }
  }

  onMounted(async () => {
    chrome.storage.onChanged.addListener(onStorageChanged)
    try {
      const stored = await chrome.storage.local.get([STORAGE_KEY, STATE_KEY])
      if (stored[STORAGE_KEY]) {
        result.value = stored[STORAGE_KEY] as AnalyzeResponse
      }
      if (stored[STATE_KEY]) {
        applyState(stored[STATE_KEY] as AnalyzeState)
      }
    } catch {
      // ignore restore errors
    }
  })

  onUnmounted(() => {
    chrome.storage.onChanged.removeListener(onStorageChanged)
  })

  async function getActiveTab(): Promise<{ html: string; url: string }> {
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
    return { html: injection.result, url: tab.url ?? 'Unknown' }
  }

  async function analyze() {
    loading.value = true
    error.value = null
    result.value = null
    await chrome.storage.local.remove(STORAGE_KEY)
    const requestId = nextRequestId++
    activeRequestId = requestId

    try {
      const { html, url } = await getActiveTab()
      analyzingUrl.value = url

      const msg: BgMessage = { type: 'ANALYZE', html, requestId, url }
      const response: BgResponse = await chrome.runtime.sendMessage(msg)

      if (requestId !== activeRequestId) return
      if (response.kind !== 'analyze') return

      if (response.ok) {
        result.value = response.data
      } else {
        error.value = response.error
      }
    } catch (err) {
      if (requestId !== activeRequestId) return
      error.value = err instanceof Error ? err.message : 'Unknown error.'
    } finally {
      if (requestId === activeRequestId) {
        loading.value = false
      }
    }
  }

  function cancel() {
    activeRequestId = -1
    loading.value = false
    error.value = null
    chrome.runtime.sendMessage({ type: 'CANCEL' } satisfies BgMessage)
  }

  return { loading, error, result, analyzingUrl, analyze, cancel }
}
