/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Hvor bookingsiden henter data fra. Normalt udeladt: så bruges samme server (/api). */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
