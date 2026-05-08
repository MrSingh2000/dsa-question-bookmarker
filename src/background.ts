import { upsertBookmark, hostnameFromUrl } from './lib/storage'

const MENU_ID = 'bookmark-dsa-question'

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_ID,
      title: 'Bookmark this DSA question',
      contexts: ['page', 'frame'],
    })
  })
})

chrome.contextMenus.onClicked.addListener(async (_info, tab) => {
  if (!tab?.url || tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://')) {
    return
  }
  try {
    await upsertBookmark({
      url: tab.url,
      title: tab.title?.trim() || tab.url,
      hostname: hostnameFromUrl(tab.url),
      tags: [],
      note: '',
    })
  } catch (e) {
    console.error('DSA bookmarker: failed to save from context menu', e)
  }
})
