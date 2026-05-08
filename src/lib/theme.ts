export type ThemeMode = 'dark' | 'light'

const STORAGE_KEY = 'popupTheme' as const

/** Sun: shown in dark mode (click → light). */
export const ICON_SUN_SVG = `<svg class="theme-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="4" fill="currentColor"/><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`

/** Moon: shown in light mode (click → dark). */
export const ICON_MOON_SVG = `<svg class="theme-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"/></svg>`

export async function loadTheme(): Promise<ThemeMode> {
  const data = await chrome.storage.local.get(STORAGE_KEY)
  const v = data[STORAGE_KEY]
  if (v === 'light' || v === 'dark') return v
  return 'dark'
}

export async function saveTheme(mode: ThemeMode): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: mode })
}

export function applyTheme(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode
  document.documentElement.style.colorScheme = mode
}
