/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** "mock" (default) or "http". */
  readonly VITE_API_MODE?: 'mock' | 'http'
  /** Backend base URL, e.g. "https://api.example.com/api/v1". Default "/api/v1". */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
