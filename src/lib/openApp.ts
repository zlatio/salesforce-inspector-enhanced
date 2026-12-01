/** chrome.storage.session key marking an Inspector tab as busy (see useLeaveGuard). */
export const busyKey = (tabId: number) => `sie.busy.${tabId}`;

/**
 * Open an Inspector page, reusing the org's existing Inspector tab unless a new one is requested.
 * Works from the popup and the background worker. runtime.getContexts lists our own extension tabs
 * without needing the broad "tabs" permission. Staged edits survive the reuse (they're kept per tab
 * in sessionStorage), so switching the tab's page is safe.
 */
export async function openAppTab(url: string, opts: { forceNew?: boolean; index?: number; cookieStoreId?: string } = {}): Promise<void> {
  if (!opts.forceNew) {
    const want = new URL(url);
    const contexts = (await chrome.runtime.getContexts?.({ contextTypes: [chrome.runtime.ContextType.TAB] }).catch(() => [])) ?? [];
    const sameOrg = contexts.filter((c) => c.tabId >= 0 && c.documentUrl?.startsWith(chrome.runtime.getURL("app.html")) && new URL(c.documentUrl).searchParams.get("host") === want.searchParams.get("host"));
    // Firefox containers and private windows each have their own session for the org, so only a tab in
    // the same cookie store will do (cookieStoreId is undefined throughout in Chrome).
    const stores = await Promise.all(sameOrg.map((c) => chrome.tabs.get(c.tabId).then((t) => t.cookieStoreId)));
    const existing = sameOrg.find((_, i) => stores[i] === opts.cookieStoreId);
    // Don't navigate a tab that's in the middle of something (e.g. a running import).
    let busy: unknown = null;
    if (existing) {
      const key = busyKey(existing.tabId);
      const got = (await chrome.storage.session?.get(key).catch(() => null)) as Record<string, unknown> | null;
      busy = got?.[key] ?? null;
    }
    if (existing && !busy) {
      await chrome.tabs.update(existing.tabId, { url, active: true });
      if (existing.windowId >= 0) await chrome.windows?.update(existing.windowId, { focused: true });

      return;
    }
  }
  // The app page reads the session of its own tab, so open it in the same container as the Salesforce tab.
  // Chrome rejects cookieStoreId as an unknown property even when it's undefined.
  await chrome.tabs.create({ url, index: opts.index, ...(opts.cookieStoreId ? { cookieStoreId: opts.cookieStoreId } : {}) });
}
