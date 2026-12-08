/**
 * Kopierer tekst. Prøver først den moderne udklipsholder og falder tilbage til den gamle metode,
 * som virker i flere browsere og indlejrede vinduer. Returnerer true, hvis det lykkedes.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // Prøv den gamle metode nedenfor.
  }

  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.top = '0'
  area.style.left = '0'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  area.remove()

  if (!ok) {
    // Sidste udvej: vis teksten, så den kan kopieres manuelt.
    window.prompt('Kopiér teksten (Cmd+C):', text)
  }
  return ok
}
