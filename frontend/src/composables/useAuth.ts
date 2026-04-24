import { onMounted, onUnmounted, ref } from 'vue'
import { JWT_KEY } from '@/constants'
import { decodeJwtPayload, isJwtExpired } from '@/auth/jwt'
import type { BgMessage, BgResponse } from '@/types'

export function useAuth() {
  const isAuthenticated = ref(false)
  const email = ref<string | null>(null)
  const authLoading = ref(false)
  const authError = ref<string | null>(null)

  function applyToken(token: string | null | undefined) {
    if (!token) {
      isAuthenticated.value = false
      email.value = null
      return
    }
    const payload = decodeJwtPayload(token)
    if (!payload || isJwtExpired(payload)) {
      isAuthenticated.value = false
      email.value = null
      return
    }
    isAuthenticated.value = true
    email.value = payload.email
  }

  function onStorageChanged(changes: { [key: string]: chrome.storage.StorageChange }) {
    if (changes[JWT_KEY]) {
      applyToken(changes[JWT_KEY].newValue as string | undefined)
    }
  }

  async function verifyInBackground() {
    // Phase A step 3: ask the backend whether the cached token is still
    // honored. If it isn't we drop the token and flip the UI to logged-out.
    try {
      const resp = (await chrome.runtime.sendMessage({ type: 'VERIFY_TOKEN' } satisfies BgMessage)) as BgResponse
      if (resp && resp.ok === true && resp.kind === 'verify' && !resp.valid) {
        await chrome.storage.local.remove(JWT_KEY)
        applyToken(null)
      }
    } catch {
      // Network failure during background verify is ignored; the user can
      // retry by reopening the popup.
    }
  }

  onMounted(async () => {
    chrome.storage.onChanged.addListener(onStorageChanged)
    try {
      const stored = await chrome.storage.local.get(JWT_KEY)
      applyToken(stored[JWT_KEY] as string | undefined)
    } catch {
      // ignore
    }
    if (isAuthenticated.value) {
      void verifyInBackground()
    }
  })

  onUnmounted(() => {
    chrome.storage.onChanged.removeListener(onStorageChanged)
  })

  async function login() {
    authLoading.value = true
    authError.value = null
    try {
      const resp = (await chrome.runtime.sendMessage({ type: 'LOGIN' } satisfies BgMessage)) as BgResponse
      if (!resp) {
        authError.value = 'No response from background.'
        return
      }
      if (resp.ok === true && resp.kind === 'login') {
        isAuthenticated.value = true
        email.value = resp.email
      } else if (resp.ok === false && resp.kind === 'login') {
        authError.value = resp.error
      } else {
        authError.value = 'Unexpected response.'
      }
    } catch (err) {
      authError.value = err instanceof Error ? err.message : 'Unknown error.'
    } finally {
      authLoading.value = false
    }
  }

  async function logout() {
    await chrome.runtime.sendMessage({ type: 'LOGOUT' } satisfies BgMessage)
    await chrome.storage.local.remove(JWT_KEY)
    applyToken(null)
  }

  return { isAuthenticated, email, authLoading, authError, login, logout }
}
