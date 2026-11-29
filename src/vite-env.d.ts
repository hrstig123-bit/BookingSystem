/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Hvor bookingsiden henter data fra. Normalt udeladt: så bruges samme server (/api).
   * Sæt til "demo" for at bruge demodata uden server.
   */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
