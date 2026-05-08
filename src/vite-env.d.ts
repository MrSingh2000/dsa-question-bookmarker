/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** When `"true"`, the Buy me a coffee header button is compiled in (see `src/lib/support.ts`). */
  readonly VITE_ENABLE_BMC?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
