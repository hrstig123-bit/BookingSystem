import { useSyncExternalStore } from 'react'

/** Om et CSS media query passer lige nu, fx '(max-width: 800px)'. Opdateres, når skærmen ændres. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener('change', onChange)
      return () => media.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}

/** Samme grænse som mobil-layoutet i index.css. */
export const MOBILE_QUERY = '(max-width: 800px)'
