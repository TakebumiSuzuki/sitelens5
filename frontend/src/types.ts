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

export interface JwtPayload {
  sub: string
  email: string
  name?: string
  exp: number
}

export type BgMessage =
  | { type: 'ANALYZE'; html: string; requestId: number; url: string }
  | { type: 'CANCEL' }
  | { type: 'LOGIN' }
  | { type: 'LOGOUT' }
  | { type: 'VERIFY_TOKEN' }

export type BgResponse =
  | { ok: true; kind: 'analyze'; data: AnalyzeResponse; requestId: number }
  | { ok: false; kind: 'analyze'; error: string; requestId: number }
  | { ok: true; kind: 'login'; jwt: string; email: string; exp: number }
  | { ok: false; kind: 'login'; error: string }
  | { ok: true; kind: 'verify'; valid: boolean }
  | { ok: true; kind: 'logout' }
