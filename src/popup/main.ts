import './popup.css'
import type { Bookmark, Difficulty } from '../lib/types'
import {
  loadBookmarks,
  upsertBookmark,
  deleteBookmark,
  clearAllBookmarks,
  getBookmarksJsonSize,
  shouldWarnSyncSize,
  parseTagsInput,
  hostnameFromUrl,
  parseBookmarksImportJson,
  saveBookmarks,
} from '../lib/storage'
import {
  type ThemeMode,
  applyTheme,
  loadTheme,
  saveTheme,
  ICON_SUN_SVG,
  ICON_MOON_SVG,
} from '../lib/theme'
import { BUY_ME_A_COFFEE_URL, ICON_COFFEE_HTML, ENABLE_BMC_BUTTON } from '../lib/support'

const root = (() => {
  const el = document.getElementById('app')
  if (!el) throw new Error('#app missing')
  return el
})()

type Flash = { kind: 'ok' | 'warn' | 'err'; text: string } | null

type MainTab = 'add' | 'view'

let bookmarks: Bookmark[] = []
let search = ''
let hostFilter = ''
let flash: Flash = null
let activeTab: MainTab = 'add'
let theme: ThemeMode = 'dark'

let formUrl = ''
let formTitle = ''
let formTags = ''
let formNote = ''
let formDiff = ''

/** After updating form state in memory, skip one DOM capture so stale inputs do not overwrite. */
let skipFormCaptureOnce = false

function captureFormFromDom() {
  const u = document.getElementById('f-url') as HTMLInputElement | null
  const t = document.getElementById('f-title') as HTMLInputElement | null
  const g = document.getElementById('f-tags') as HTMLInputElement | null
  const n = document.getElementById('f-note') as HTMLTextAreaElement | null
  const d = document.getElementById('f-diff') as HTMLSelectElement | null
  if (u) formUrl = u.value
  if (t) formTitle = t.value
  if (g) formTags = g.value
  if (n) formNote = n.value
  if (d) formDiff = d.value
}

function setFlash(next: Flash) {
  flash = next
  render()
  if (next?.kind === 'ok') {
    window.setTimeout(() => {
      if (flash?.text === next.text) {
        flash = null
        render()
      }
    }, 2800)
  }
}

async function refreshList() {
  bookmarks = await loadBookmarks()
  bookmarks.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
  render()
}

function uniqueHostnames(): string[] {
  const s = new Set<string>()
  for (const b of bookmarks) {
    if (b.hostname) s.add(b.hostname)
  }
  return [...s].sort()
}

function filtered(): Bookmark[] {
  const q = search.trim().toLowerCase()
  return bookmarks.filter((b) => {
    if (hostFilter && b.hostname !== hostFilter) return false
    if (!q) return true
    const hay = [b.title, b.url, b.hostname, b.note, ...b.tags].join(' ').toLowerCase()
    return hay.includes(q)
  })
}

async function fillFromActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.url) {
    setFlash({ kind: 'err', text: 'No active tab URL.' })
    return
  }
  if (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
    setFlash({ kind: 'err', text: 'Cannot bookmark this page type.' })
    return
  }
  formUrl = tab.url
  formTitle = (tab.title || '').trim() || tab.url
  activeTab = 'add'
  skipFormCaptureOnce = true
  setFlash({ kind: 'ok', text: 'Filled from current tab.' })
}

async function onSave() {
  captureFormFromDom()
  const url = formUrl.trim()
  const title = formTitle.trim()
  const tags = parseTagsInput(formTags)
  const note = formNote
  const diffSel = formDiff as Difficulty | ''
  const difficulty = diffSel === '' ? undefined : diffSel

  if (!url) {
    setFlash({ kind: 'err', text: 'URL is required.' })
    return
  }
  try {
    await upsertBookmark({
      url,
      title: title || url,
      hostname: hostnameFromUrl(url),
      tags,
      note,
      difficulty,
    })
    activeTab = 'view'
    setFlash({ kind: 'ok', text: 'Saved.' })
    await refreshList()
  } catch (e) {
    console.error(e)
    setFlash({ kind: 'err', text: 'Save failed (sync quota or network).' })
  }
}

async function onDelete(id: string) {
  await deleteBookmark(id)
  await refreshList()
  setFlash({ kind: 'ok', text: 'Removed.' })
}

async function onClearAllBookmarks() {
  if (bookmarks.length === 0) return
  const ok = window.confirm(
    `Delete all ${bookmarks.length} bookmark(s)? This cannot be undone.`,
  )
  if (!ok) return
  try {
    await clearAllBookmarks()
    search = ''
    hostFilter = ''
    await refreshList()
    setFlash({ kind: 'ok', text: 'All bookmarks cleared.' })
  } catch (e) {
    console.error(e)
    setFlash({ kind: 'err', text: 'Could not clear bookmarks.' })
  }
}

function exportJson() {
  const blob = new Blob([JSON.stringify(bookmarks, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `dsa-bookmarks-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(url)
  setFlash({ kind: 'ok', text: 'Export started.' })
}

async function onImportJsonFile(file: File) {
  let text: string
  try {
    text = await file.text()
  } catch {
    setFlash({ kind: 'err', text: 'Could not read file.' })
    return
  }
  const result = parseBookmarksImportJson(text)
  if (!result.ok) {
    setFlash({ kind: 'err', text: result.error })
    return
  }
  const incoming = result.bookmarks
  const ok = window.confirm(
    `Replace all ${bookmarks.length} current bookmark(s) with ${incoming.length} from this file? This cannot be undone.`,
  )
  if (!ok) return
  try {
    await saveBookmarks(incoming)
    search = ''
    hostFilter = ''
    await refreshList()
    setFlash({ kind: 'ok', text: `Imported ${incoming.length} bookmark(s).` })
  } catch (e) {
    console.error(e)
    setFlash({ kind: 'err', text: 'Import failed (sync quota or storage error).' })
  }
}

function openBookmarkInNewTab(url: string) {
  chrome.tabs.create({ url, active: true }, () => {
    const err = chrome.runtime.lastError
    if (err) {
      setFlash({ kind: 'err', text: err.message || 'Could not open link.' })
    }
  })
}

/** Update bookmark list only (keeps search/host controls mounted so focus and caret stay stable). */
function renderListContents() {
  const listRoot = document.getElementById('list-root')
  if (!listRoot) return

  const items = filtered()
  if (items.length === 0) {
    listRoot.innerHTML = '<div class="empty">No bookmarks match.</div>'
    return
  }
  listRoot.innerHTML =  items
    .map(
      (b) => `
        <article class="item" data-id="${escapeHtml(b.id)}">
          <div class="item-title">${escapeHtml(b.title)}</div>
          <div class="item-meta">${escapeHtml(b.hostname)}${b.difficulty ? ` · ${escapeHtml(b.difficulty)}` : ''}${
            b.tags.length ? ` · ${b.tags.map(escapeHtml).join(', ')}` : ''
          }</div>
          ${
            b.note
              ? `<div class="item-meta">${escapeHtml(b.note)}</div>`
              : ''
          }
          <div class="item-actions">
            <button type="button" class="ghost" data-open="${escapeAttr(b.url)}">Open</button>
            <button type="button" class="danger" data-del="${escapeAttr(b.id)}">Delete</button>
          </div>
        </article>
      `,
    )
    .join('')
}

function render() {
  if (!skipFormCaptureOnce) captureFormFromDom()
  skipFormCaptureOnce = false
  const bytes = getBookmarksJsonSize(bookmarks)
  const warn = shouldWarnSyncSize(bytes)

  const tabAddActive = activeTab === 'add'
  const tabViewActive = activeTab === 'view'
  const themeLabel = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
  const themeIcon = theme === 'dark' ? ICON_SUN_SVG : ICON_MOON_SVG

  root.innerHTML = `
    <header class="app-header">
      <div class="title-row">
        <h1>DSA Question Bookmarker</h1>
        <div class="title-actions">
          ${
            ENABLE_BMC_BUTTON
              ? `<button type="button" class="theme-toggle" id="btn-bmc" aria-label="Buy me a coffee" title="buy me a coffee">${ICON_COFFEE_HTML}</button>`
              : ''
          }
          <button type="button" class="theme-toggle" id="btn-theme" aria-label="${escapeAttr(themeLabel)}" title="${escapeAttr(themeLabel)}">${themeIcon}</button>
        </div>
      </div>
      <div class="tabs" role="tablist" aria-label="Main">
        <button type="button" role="tab" class="tab ${tabAddActive ? 'active' : ''}" id="tab-add" aria-selected="${tabAddActive}" tabindex="${tabAddActive ? '0' : '-1'}">Add bookmark</button>
        <button type="button" role="tab" class="tab ${tabViewActive ? 'active' : ''}" id="tab-view" aria-selected="${tabViewActive}" tabindex="${tabViewActive ? '0' : '-1'}">Bookmarks (${bookmarks.length})</button>
      </div>
    </header>
    ${
      flash
        ? `<div class="flash ${flash.kind === 'ok' ? 'ok' : flash.kind === 'warn' ? 'warn' : 'err'}">${escapeHtml(
            flash.text,
          )}</div>`
        : ''
    }
    ${
      warn
        ? `<div class="flash warn">Sync storage is nearly full (~${bytes} bytes). Export or remove old bookmarks.</div>`
        : ''
    }

    <div class="tab-panel" id="panel-add" role="tabpanel" aria-labelledby="tab-add" ${!tabAddActive ? 'hidden' : ''}>
      <section class="form-grid" aria-label="Add bookmark">
        <div class="toolbar">
          <button type="button" class="ghost" id="btn-fill">Fill from current tab</button>
          <button type="button" class="primary" id="btn-save">Save / update</button>
        </div>
        <div class="field">
          <label for="f-url">URL</label>
          <input id="f-url" type="url" placeholder="https://..." autocomplete="off" value="${escapeAttr(formUrl)}" />
        </div>
        <div class="field">
          <label for="f-title">Title</label>
          <input id="f-title" type="text" placeholder="Problem title" value="${escapeAttr(formTitle)}" />
        </div>
        <div class="row-2">
          <div class="field">
            <label for="f-tags">Tags (comma-separated)</label>
            <input id="f-tags" type="text" placeholder="graphs, dp" value="${escapeAttr(formTags)}" />
          </div>
          <div class="field">
            <label for="f-diff">Difficulty</label>
            <select id="f-diff">
              <option value="" ${formDiff === '' ? 'selected' : ''}>—</option>
              <option value="easy" ${formDiff === 'easy' ? 'selected' : ''}>Easy</option>
              <option value="medium" ${formDiff === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="hard" ${formDiff === 'hard' ? 'selected' : ''}>Hard</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label for="f-note">Short note</label>
          <textarea id="f-note" placeholder="Idea, variant, next revisit…">${escapeHtml(formNote)}</textarea>
        </div>
      </section>
      <p class="hint">Load unpacked: Chrome → Extensions → Developer mode → Load unpacked → select this project’s <code>dist</code> folder after <code>npm run build</code>.</p>
    </div>

    <div class="tab-panel" id="panel-view" role="tabpanel" aria-labelledby="tab-view" ${!tabViewActive ? 'hidden' : ''}>
      <section class="list-wrap" aria-label="Saved bookmarks">
        <div class="list-header">
          <input id="q-search" type="search" placeholder="Search title, tags, URL…" value="${escapeAttr(search)}" />
          <select id="q-host">
            <option value="">All sites</option>
            ${uniqueHostnames()
              .map(
                (h) =>
                  `<option value="${escapeAttr(h)}" ${h === hostFilter ? 'selected' : ''}>${escapeHtml(h)}</option>`,
              )
              .join('')}
          </select>
        </div>
        <div class="list-scroll" id="list-root"></div>
      </section>
      <footer class="footer">
        <span>${bookmarks.length} bookmark(s) · ~${bytes} B in sync</span>
        <div class="footer-actions">
          <button type="button" class="ghost" id="btn-export">Export JSON</button>
          <button type="button" class="ghost" id="btn-import">Import JSON</button>
          <input type="file" id="import-file" accept=".json,application/json" hidden />
          <button type="button" class="danger" id="btn-clear-all" ${bookmarks.length === 0 ? 'disabled' : ''}>Clear all</button>
        </div>
      </footer>
    </div>
  `

  renderListContents()

  const listRoot = document.getElementById('list-root')

  document.getElementById('tab-add')?.addEventListener('click', () => {
    activeTab = 'add'
    render()
  })
  document.getElementById('tab-view')?.addEventListener('click', () => {
    activeTab = 'view'
    render()
  })

  document.getElementById('btn-theme')?.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark'
    applyTheme(theme)
    void saveTheme(theme)
    render()
  })

  document.getElementById('btn-fill')?.addEventListener('click', () => void fillFromActiveTab())
  document.getElementById('btn-save')?.addEventListener('click', () => void onSave())
  document.getElementById('btn-export')?.addEventListener('click', exportJson)
  document.getElementById('btn-import')?.addEventListener('click', () => {
    document.getElementById('import-file')?.click()
  })
  document.getElementById('import-file')?.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement
    const file = input.files?.[0]
    input.value = ''
    if (file) void onImportJsonFile(file)
  })
  document.getElementById('btn-clear-all')?.addEventListener('click', () => void onClearAllBookmarks())
  if (ENABLE_BMC_BUTTON) {
    document.getElementById('btn-bmc')?.addEventListener('click', () => openBookmarkInNewTab(BUY_ME_A_COFFEE_URL))
  }

  const searchEl = document.getElementById('q-search') as HTMLInputElement | null
  searchEl?.addEventListener('input', () => {
    search = searchEl.value
    renderListContents()
  })

  const hostEl = document.getElementById('q-host') as HTMLSelectElement | null
  hostEl?.addEventListener('change', () => {
    hostFilter = hostEl.value
    renderListContents()
  })

  listRoot?.addEventListener('click', (e) => {
    const t = e.target as HTMLElement
    const del = t.closest('[data-del]') as HTMLElement | null
    if (del?.dataset.del) {
      void onDelete(del.dataset.del)
      return
    }
    const openBtn = t.closest('[data-open]') as HTMLElement | null
    if (openBtn?.dataset.open) {
      openBookmarkInNewTab(openBtn.dataset.open)
    }
  })
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/'/g, '&#39;')
}

async function init() {
  theme = await loadTheme()
  applyTheme(theme)
  await refreshList()
}

void init()
