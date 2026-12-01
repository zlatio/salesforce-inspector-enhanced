import { defineConfig, type Plugin } from "vite";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const r = (p: string) => resolve(import.meta.dirname, p);

/**
 * Ships LICENSE and THIRD_PARTY_NOTICES.md in every build, and fails the build when it bundles a package
 * the notices don't credit (run `npm run notices` after changing dependencies).
 */
function licenseNotices(): Plugin {
  return {
    name: "license-notices",
    apply: "build",
    generateBundle() {
      const notices = readFileSync(r("THIRD_PARTY_NOTICES.md"), "utf8");
      const bundled = new Set<string>();
      for (const id of this.getModuleIds()) {
        const m = /\/node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(id.replace(/\\/g, "/"));
        if (m) bundled.add(m[1]);
      }
      const missing = [...bundled].filter((name) => !notices.includes("`" + name + "`"));
      if (missing.length) this.error(`THIRD_PARTY_NOTICES.md doesn't list ${missing.join(", ")}. Run \`npm run notices\`.`);
      this.emitFile({ type: "asset", fileName: "THIRD_PARTY_NOTICES.md", source: notices });
      this.emitFile({ type: "asset", fileName: "LICENSE", source: readFileSync(r("LICENSE"), "utf8") });
    },
  };
}

// Extension pages (popup + app) and the background script. `--mode firefox` builds the Firefox
// version into dist-firefox, with a manifest derived from public/manifest.json.
export default defineConfig(({ mode }) => ({
  root: r("src"),
  publicDir: r("public"),
  base: "./",
  plugins: [
    licenseNotices(),
    mode === "firefox" && {
      name: "firefox-manifest",
      // Overwrites the manifest.json copied from public/.
      generateBundle() {
        const m = JSON.parse(readFileSync(r("public/manifest.json"), "utf8"));
        // Firefox has no side panel API (the sidebar takes its place) and doesn't accept "split" incognito.
        // The in-page launcher is left out: an extension frame in a web page gets no tabs or cookies
        // API in Firefox, so its panel couldn't connect to the org.
        delete m.minimum_chrome_version;
        delete m.side_panel;
        delete m.incognito;
        delete m.content_scripts;
        delete m.web_accessible_resources;
        m.permissions = m.permissions.filter((p: string) => p !== "sidePanel");
        m.background = { scripts: ["background.js"], type: "module" };
        m.sidebar_action = { default_panel: "sidepanel.html", open_at_install: false };
        m.browser_specific_settings = {
          gecko: { id: "salesforce-inspector-enhanced@zlatio", strict_min_version: "140.0", data_collection_permissions: { required: ["none"] } },
        };
        this.emitFile({ type: "asset", fileName: "manifest.json", source: JSON.stringify(m, null, 2) + "\n" });
      },
    },
  ],
  oxc: { jsx: { runtime: "automatic", importSource: "preact" } },
  build: {
    outDir: r(mode === "firefox" ? "dist-firefox" : "dist"),
    emptyOutDir: true,
    target: mode === "firefox" ? "firefox140" : "chrome114",
    modulePreload: { polyfill: false },
    cssCodeSplit: true,
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      input: {
        app: r("src/app.html"),
        popup: r("src/popup.html"),
        sidepanel: r("src/sidepanel.html"),
        background: r("src/background/index.ts"),
      },
      output: {
        entryFileNames: (chunk) => (chunk.name === "background" ? "background.js" : "assets/[name]-[hash].js"),
      },
    },
  },
}));
