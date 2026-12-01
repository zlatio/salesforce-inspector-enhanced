/// <reference types="vite/client" />

// Firefox-only APIs that @types/chrome doesn't describe.
declare namespace chrome {
  /** Firefox's sidebar, its counterpart to chrome.sidePanel. Both calls need a user gesture. */
  namespace sidebarAction {
    function open(): Promise<void>;
    function toggle(): Promise<void>;
  }
  namespace tabs {
    // The tab's cookie store: a container, a private window or the default one.
    interface Tab {
      cookieStoreId?: string;
    }
    interface CreateProperties {
      cookieStoreId?: string;
    }
  }
}
