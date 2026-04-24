<script setup lang="ts">
import { useAnalyze } from '@/composables/useAnalyze'
import { useAuth } from '@/composables/useAuth'
import type { AnalyzeSectionKey } from '@/types'

const { loading, error, result, analyzingUrl, analyze, cancel } = useAnalyze()
const { isAuthenticated, email, authLoading, authError, login, logout } = useAuth()

const sections: { key: AnalyzeSectionKey; label: string }[] = [
  { key: 'landing_pages', label: 'Landing Pages' },
  { key: 'products_and_services', label: 'Products & Services' },
  { key: 'FAQ_pages', label: 'FAQ Pages' },
]

function openLink(url: string) {
  chrome.tabs.create({ url, active: false })
}
</script>

<template>
  <div class="w-96 p-4 bg-white text-gray-900 font-sans">
    <div class="flex items-center justify-between mb-3">
      <h1 class="text-lg font-semibold">SiteLens</h1>
      <button
        v-if="isAuthenticated"
        class="text-xs text-gray-500 hover:text-gray-700 underline"
        @click="logout"
      >
        Logout
      </button>
    </div>

    <p v-if="isAuthenticated && email" class="text-xs text-gray-500 mb-3 truncate">
      {{ email }}
    </p>

    <template v-if="!isAuthenticated">
      <button
        class="w-full rounded-md bg-blue-600 text-white py-2 font-medium hover:bg-blue-700 disabled:opacity-50"
        :disabled="authLoading"
        @click="login"
      >
        <span v-if="authLoading">Signing in...</span>
        <span v-else>Login with Google</span>
      </button>
      <p v-if="authError" class="mt-3 text-sm text-red-600 break-words">{{ authError }}</p>
    </template>

    <template v-else>
      <div v-if="loading" class="flex flex-col items-center gap-3">
        <div class="loader" />
        <p class="text-sm text-gray-500">Analyzing...</p>
        <p v-if="analyzingUrl" class="text-xs text-gray-400 truncate max-w-full px-2">{{ analyzingUrl }}</p>
        <button
          class="rounded-md bg-gray-200 text-gray-700 px-4 py-1.5 text-sm font-medium hover:bg-gray-300"
          @click="cancel"
        >
          Cancel
        </button>
      </div>

      <button
        v-else
        class="w-full rounded-md bg-blue-600 text-white py-2 font-medium hover:bg-blue-700"
        @click="analyze"
      >
        Analyze this site
      </button>

      <p v-if="error" class="mt-3 text-sm text-red-600 break-words">{{ error }}</p>

      <div v-if="result">
        <section v-for="{ key, label } in sections" :key="key" class="mt-4">
          <h2 class="text-sm font-semibold text-gray-700 mb-1">{{ label }}</h2>
          <ul class="space-y-1">
            <li v-for="url in result[key]" :key="url">
              <a
                href="#"
                class="text-blue-600 hover:underline text-sm break-all"
                @click.prevent="openLink(url)"
              >
                {{ url }}
              </a>
            </li>
            <li v-if="!result[key].length" class="text-xs text-gray-400">None</li>
          </ul>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.loader {
  width: 28px;
  height: 28px;
  border: 3px solid #e5e7eb;
  border-top-color: #2563eb;
  border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
