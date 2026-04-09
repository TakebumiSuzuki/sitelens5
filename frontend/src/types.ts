export interface AnalyzeResponse {
  landing_pages: string[]
  products_and_services: string[]
  FAQ_pages: string[]
}

export type AnalyzeSectionKey = keyof AnalyzeResponse
