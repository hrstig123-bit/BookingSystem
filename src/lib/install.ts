// "Tilføj app": hjælper med at lægge Wokr på hjemmeskærmen.
//
// Android/Chrome (og Chrome/Edge på computer) sender hændelsen `beforeinstallprompt`,
// som lader os vise browserens egen "Installer"-dialog med ét tryk. Den kommer kun én
// gang, kort efter siden er åbnet, så vi fanger den med det samme (se main.tsx).
// iPhone/Safari har ingen sådan hændelse: der viser vi i stedet trinene.

import { useSyncExternalStore } from 'react'

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type Platform = 'ios' | 'android' | 'desktop'

let deferredPrompt: InstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()

function notify() {
  for (const listener of listeners) {
    listener()
  }
}

/** Kaldes én gang, når appen starter. */
export function listenForInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    installed = true
    notify()
  })
}

/** Kører Wokr allerede som app fra hjemmeskærmen? */
export function isStandalone(): boolean {
  return (
    installed ||
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function detectPlatform(): Platform {
  const ua = navigator.userAgent
  // iPad med iPadOS 13+ udgiver sig for at være en Mac, men har touchskærm.
  const isIpad = /Macintosh/.test(ua) && navigator.maxTouchPoints > 1
  if (/iPhone|iPad|iPod/.test(ua) || isIpad) {
    return 'ios'
  }
  if (/Android/.test(ua)) {
    return 'android'
  }
  return 'desktop'
}

/** Instagram, Facebook o.l. åbner links i deres egen browser, hvor man ikke kan tilføje apps. */
export function isInAppBrowser(): boolean {
  return /FBAN|FBAV|Instagram|Line\/|LinkedInApp|Snapchat|TikTok/i.test(navigator.userAgent)
}

/** Viser browserens egen installationsdialog. Giver true, hvis brugeren sagde ja. */
export async function promptInstall(): Promise<boolean> {
  const event = deferredPrompt
  if (!event) {
    return false
  }
  deferredPrompt = null
  notify()
  await event.prompt()
  const choice = await event.userChoice
  if (choice.outcome === 'accepted') {
    installed = true
    notify()
  }
  return choice.outcome === 'accepted'
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  const media = window.matchMedia('(display-mode: standalone)')
  media.addEventListener('change', listener)
  return () => {
    listeners.delete(listener)
    media.removeEventListener('change', listener)
  }
}

/** Om browseren kan installere med ét tryk lige nu, og om appen allerede er installeret. */
export function useInstallState() {
  const canPrompt = useSyncExternalStore(subscribe, () => deferredPrompt !== null)
  const standalone = useSyncExternalStore(subscribe, isStandalone)
  return { canPrompt, standalone }
}
