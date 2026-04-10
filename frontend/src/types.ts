export interface AnalyzeResponse {
  landing_pages: string[]
  products_and_services: string[]
  FAQ_pages: string[]
}

export type AnalyzeSectionKey = keyof AnalyzeResponse

export interface AnalyzeState {
  loading: boolean
  requestId: number
  error: string | null
  url: string | null
}

export type BgMessage =
  | { type: 'ANALYZE'; html: string; requestId: number; url: string }
  | { type: 'CANCEL' }

export type BgResponse =
  | { ok: true; data: AnalyzeResponse; requestId: number }
  | { ok: false; error: string; requestId: number }
