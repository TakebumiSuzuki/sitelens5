<script setup lang="ts">
import { useAnalyze } from '@/composables/useAnalyze'
import type { AnalyzeSectionKey } from '@/types'

const { loading, error, result, analyze } = useAnalyze()

const sections: { key: AnalyzeSectionKey; label: string }[] = [
  { key: 'landing_pages', label: 'Landing Pages' },
  { key: 'products_and_services', label: 'Products & Services' },
  { key: 'FAQ_pages', label: 'FAQ Pages' },
]
</script>

<template>
  <div class="w-96 p-4 bg-white text-gray-900 font-sans">
    <h1 class="text-lg font-semibold mb-3">SiteLens</h1>

    <button
      :disabled="loading"
      class="w-full rounded-md bg-blue-600 text-white py-2 font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
      @click="analyze"
    >
      {{ loading ? 'Analyzing...' : 'Analyze this site' }}
    </button>

    <p v-if="error" class="mt-3 text-sm text-red-600 wrap-break-word">{{ error }}</p>

    <div v-if="result">
      <section v-for="{ key, label } in sections" :key="key" class="mt-4">
        <h2 class="text-sm font-semibold text-gray-700 mb-1">{{ label }}</h2>
        <ul class="space-y-1">
          <li v-for="url in result[key]" :key="url">
            <a
              :href="url"
              target="_blank"
              rel="noopener noreferrer"
              class="text-blue-600 hover:underline text-sm break-all"
            >
              {{ url }}
            </a>
          </li>
          <li v-if="!result[key].length" class="text-xs text-gray-400">None</li>
        </ul>
      </section>
    </div>
  </div>
</template>
