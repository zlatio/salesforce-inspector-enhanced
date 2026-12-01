import { resolveApiHost } from "../lib/auth";
import { parsePageContext } from "../lib/context";
import { openAppTab } from "../lib/openApp";

// Content scripts cannot read cookies, so the background resolves the API host for them.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "sie:resolveHost") {
    resolveApiHost(msg.url ?? sender.tab?.url ?? "", sender.tab?.cookieStoreId).then(sendResponse, () => sendResponse(null));
    return true;
  }

  return false;
});

// "Toolbar icon opens": the popup (default) or the side panel (Firefox's sidebar).
async function applyActionMode() {
  const { "sie.actionMode": mode } = await chrome.storage.local.get("sie.actionMode");
  const panel = mode === "panel";
  await chrome.action.setPopup({ popup: panel ? "" : "popup.html" });
  await chrome.sidePanel?.setPanelBehavior({ openPanelOnActionClick: panel }).catch(() => {});
}
applyActionMode();
chrome.runtime.onInstalled.addListener(applyActionMode);
chrome.runtime.onStartup?.addListener(applyActionMode);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && "sie.actionMode" in changes) applyActionMode();
});
// Firefox has no openPanelOnActionClick. With the popup unset, the toolbar click lands here.
if (chrome.sidebarAction) chrome.action.onClicked.addListener(() => chrome.sidebarAction.toggle());

// Keyboard shortcuts (configurable at chrome://extensions/shortcuts, or in Firefox's add-ons manager).
chrome.commands?.onCommand.addListener(async (command, tab) => {
  if (command === "toggle-side-panel") {
    // Must be called synchronously from the user gesture, before any await.
    if (chrome.sidebarAction) chrome.sidebarAction.toggle();
    else if (tab?.windowId != null) chrome.sidePanel?.open({ windowId: tab.windowId }).catch(() => {});

    return;
  }

  if (!tab?.url) return;

  const host = await resolveApiHost(tab.url, tab.cookieStoreId);

  if (!host) return;

  let hash = "#/inspect";
  if (command === "inspect-page") {
    const ctx = parsePageContext(tab.url);
    if (ctx.recordId) hash = ctx.objectName ? `#/inspect/${ctx.objectName}/${ctx.recordId}` : `#/inspect/_/${ctx.recordId}`;
    else if (ctx.objectName) hash = `#/inspect/${ctx.objectName}`;
  } else if (command === "open-query") hash = "#/query";
  else if (command === "open-limits") hash = "#/limits";
  await openAppTab(chrome.runtime.getURL(`app.html?host=${encodeURIComponent(host)}${hash}`), { index: tab.index + 1, cookieStoreId: tab.cookieStoreId });
});
