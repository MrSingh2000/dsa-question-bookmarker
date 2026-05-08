import type { Bookmark, BookmarkPayload } from './types'

const BOOKMARKS_KEY = 'bookmarks' as const

/** Chrome sync total quota is 102400 bytes; warn before we get close. */
const SYNC_WARN_BYTES = 90_000

export function getBookmarksJsonSize(bookmarks: Bookmark[]): number {
  return new Blob([JSON.stringify(bookmarks)]).size
}

export async function loadBookmarks(): Promise<Bookmark[]> {
  const data = await chrome.storage.sync.get(BOOKMARKS_KEY)
  const raw = data[BOOKMARKS_KEY]
  if (!Array.isArray(raw)) return []
  return raw.filter(isBookmark)
}

function isBookmark(v: unknown): v is Bookmark {
  if (!v || typeof v !== 'object') return false
  const b = v as Record<string, unknown>
  return (
    typeof b.id === 'string' &&
    typeof b.url === 'string' &&
    typeof b.title === 'string' &&
    typeof b.hostname === 'string' &&
    Array.isArray(b.tags) &&
    typeof b.note === 'string' &&
    typeof b.createdAt === 'string'
  )
}

function isStringArray(a: unknown): a is string[] {
  return Array.isArray(a) && a.every((x) => typeof x === 'string')
}

function isDifficultyField(v: unknown): boolean {
  return v === undefined || v === 'easy' || v === 'medium' || v === 'hard'
}

function dedupeBookmarkIds(list: Bookmark[]): Bookmark[] {
  const seen = new Set<string>()
  return list.map((b) => {
    let id = b.id
    while (seen.has(id)) {
      id = crypto.randomUUID()
    }
    seen.add(id)
    return id === b.id ? b : { ...b, id }
  })
}

export type ParseBookmarksImportResult =
  | { ok: true; bookmarks: Bookmark[] }
  | { ok: false; error: string }

/**
 * Parse JSON from the same shape produced by Export (array of bookmarks).
 */
export function parseBookmarksImportJson(text: string): ParseBookmarksImportResult {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, error: 'File is not valid JSON.' }
  }
  if (!Array.isArray(parsed)) {
    return { ok: false, error: 'JSON must be an array (same format as Export).' }
  }
  const out: Bookmark[] = []
  for (let i = 0; i < parsed.length; i++) {
    const item = parsed[i]
    if (!isBookmark(item)) {
      return { ok: false, error: `Invalid bookmark at index ${i} (expected export format).` }
    }
    if (!isStringArray(item.tags)) {
      return { ok: false, error: `Invalid tags at index ${i} (must be an array of strings).` }
    }
    if (!isDifficultyField(item.difficulty)) {
      return { ok: false, error: `Invalid difficulty at index ${i}.` }
    }
    try {
      new URL(item.url)
    } catch {
      return { ok: false, error: `Invalid URL at index ${i}.` }
    }
    const tags = normalizeTags(item.tags)
    const hostname = item.hostname.trim() || hostnameFromUrl(item.url)
    const next: Bookmark = {
      id: item.id,
      url: item.url.trim(),
      title: item.title.trim() || item.url.trim(),
      hostname,
      tags,
      note: typeof item.note === 'string' ? item.note : '',
      createdAt: item.createdAt,
    }
    if (item.difficulty === 'easy' || item.difficulty === 'medium' || item.difficulty === 'hard') {
      next.difficulty = item.difficulty
    }
    out.push(next)
  }
  return { ok: true, bookmarks: dedupeBookmarkIds(out) }
}

export async function saveBookmarks(bookmarks: Bookmark[]): Promise<void> {
  await chrome.storage.sync.set({ [BOOKMARKS_KEY]: bookmarks })
}

export function shouldWarnSyncSize(bytes: number): boolean {
  return bytes >= SYNC_WARN_BYTES
}

/**
 * Insert new bookmark or merge into existing entry with the same URL (keeps id and createdAt).
 */
export async function upsertBookmark(payload: BookmarkPayload): Promise<Bookmark> {
  const list = await loadBookmarks()
  const idx = list.findIndex((b) => b.url === payload.url)
  const tags = normalizeTags(payload.tags)
  const difficulty = payload.difficulty

  if (idx >= 0) {
    const existing = list[idx]
    const updated: Bookmark = {
      ...existing,
      title: payload.title.trim() || existing.title,
      hostname: payload.hostname || existing.hostname,
      tags,
      note: payload.note.trim(),
      difficulty,
    }
    list[idx] = updated
    await saveBookmarks(list)
    return updated
  }

  const bookmark: Bookmark = {
    id: crypto.randomUUID(),
    url: payload.url,
    title: payload.title.trim() || payload.url,
    hostname: payload.hostname,
    tags,
    note: payload.note.trim(),
    createdAt: new Date().toISOString(),
    difficulty,
  }
  list.unshift(bookmark)
  await saveBookmarks(list)
  return bookmark
}

export async function deleteBookmark(id: string): Promise<void> {
  const list = await loadBookmarks()
  await saveBookmarks(list.filter((b) => b.id !== id))
}

export async function clearAllBookmarks(): Promise<void> {
  await saveBookmarks([])
}

function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const t of tags) {
    const s = t.trim().toLowerCase()
    if (!s || seen.has(s)) continue
    seen.add(s)
    out.push(t.trim())
  }
  return out
}

export function parseTagsInput(input: string): string[] {
  return input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function hostnameFromUrl(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}
