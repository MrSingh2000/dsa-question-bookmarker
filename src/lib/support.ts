/**
 * Your Buy Me a Coffee profile URL, e.g. https://www.buymeacoffee.com/yourusername
 * Replace the path with your page slug after you create an account.
 */
export const BUY_ME_A_COFFEE_URL = 'https://www.buymeacoffee.com/'

/** Coffee sign for the header support button. */
export const ICON_COFFEE_HTML = '<span class="coffee-icon" aria-hidden="true">☕</span>'

/**
 * Dev/build flag only (not shown in the extension UI).
 * Set `VITE_ENABLE_BMC=true` in `.env.local` (or your shell) before `npm run build` to ship the header ☕ button.
 * Omit or set to anything other than `true` to exclude it from the bundle behavior.
 */
export const ENABLE_BMC_BUTTON = import.meta.env.VITE_ENABLE_BMC === 'true'
