import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { verifySupabaseConnection } from './lib/supabaseConnection.ts'
import { WorkspaceProvider } from './store/WorkspaceProvider.tsx'
import './index.css'

if (import.meta.env.DEV) {
  void verifySupabaseConnection()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <WorkspaceProvider>
      <App />
    </WorkspaceProvider>
  </StrictMode>,
)
