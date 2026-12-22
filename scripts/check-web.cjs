#!/usr/bin/env node
// Offline CO₂ Score migration checks. Run after installing dependencies and exporting the web build.
// node scripts/check-web.cjs . [dist-path] [--source-only]
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  vm = require("node:vm");
const args = process.argv.slice(2).filter((s) => !s.startsWith("--"));
const root = path.resolve(args[0] || process.cwd()),
  dist = path.resolve(root, args[1] || "dist");
const ts = require(require.resolve("typescript", { paths: [root] }));
const read = (p) => fs.readFileSync(path.resolve(root, p), "utf8"),
  json = (p) => JSON.parse(read(p));
const host = "co2-score.sasmaz.digital",
  origin = "https://" + host;
const old = /co2-score(?:\\?\.|%2e)online/i;
let successes = 0,
  failures = 0;
function test(label, fn) {
  try {
    fn();
    console.log("PASS", label);
    successes++;
  } catch (e) {
    failures++;
    console.error("FAIL", label, "—", e.message.slice(0, 250));
  }
}
function includes(text, string) {
  assert(text.includes(string), "Missing " + string);
}
function loadSource(file, ctx = {}) {
  const script = ts.transpileModule(read(file), {
    fileName: file,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.React,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  const exports = {};
  vm.runInNewContext(
    script,
    { exports, URL, URLSearchParams, ...ctx },
    { filename: file, timeout: 1200 },
  );
  return exports;
}
const rc = json("vercel.json"),
  app = json("app.json").expo;
const map = {
  "/": [
    "WebLandingScreen",
    "How it works",
    "Desktop + mobile pairing",
    "eianlmbmilpekcapbcpcbapndabkkbol",
    "id6762527333",
  ],
  "/web": ["DesktopSyncWebScreen", "Connect this desktop"],
  "/sync": ["DesktopSyncWebScreen", "Scan the QR code"],
  "/support": [
    "SupportScreen",
    "What to include",
    "Helpful links",
    "Never send pairing codes",
  ],
  "/privacy": [
    "PrivacyScreen",
    "We do not sell personal data",
    origin + "/delete-account",
  ],
  "/terms": ["TermsScreen", "Scores, badges, rankings"],
  "/legal": ["LegalNoticeScreen", "SASMAZ DIGITAL SOLUTIONS"],
  "/delete-account": [
    "DataDeletionScreen",
    "Account and data deletion",
    "To request deletion, email tolgar@sasmaz.digital",
  ],
  "/data-deletion": [
    "DataDeletionScreen",
    "Local-only data stored on your device",
  ],
};
// Execute the application's own route selector with minimal hook and host stubs. No service is imported or called.
function selected(pathname, OS = "web") {
  const react = {
    createElement: (type, props, ...children) => ({ type, children }),
    useEffect: () => {},
    useState: (f) => [typeof f === "function" ? f() : f, () => {}],
    Fragment: "Fragment",
  };
  const mocks = {
    react,
    "react-native": { Platform: { OS }, StyleSheet: { create: (x) => x } },
    "@expo-google-fonts/inter": { useFonts: () => [true] },
    "./src/theme/colors": { colors: {} },
  };
  const App = loadSource("App.tsx", {
    window: { location: { pathname, origin } },
    require: (name) => mocks[name] || new Proxy({}, { get: (_, key) => key }),
  }).default;
  const types = [];
  function collect(n) {
    if (n == null) return;
    types.push(n.type);
    n.children?.forEach(collect);
  }
  collect(App());
  return types;
}
for (const [url, [expected, ...phrases]] of Object.entries(map))
  test("App selector + Vercel route " + url, () => {
    if (url !== "/")
      assert(
        rc.rewrites?.some(
          (r) => r.source === url && r.destination === "/index.html",
        ) ||
          (url === "/privacy" &&
            rc.redirects?.some(
              (r) =>
                r.source === url &&
                r.destination ===
                  "https://www.sasmaz.digital/co2-score-privacy.html",
            )),
        "Missing Vercel route " + url,
      );
    if (url !== "/privacy")
      assert(
        !rc.redirects?.some((r) => r.source === url),
        "Unexpected redirect " + url,
      );
    const route = selected(url);
    assert.deepEqual(
      route.filter((x) => String(x).endsWith("Screen")),
      [expected],
    );
    const code = read("src/screens/" + expected + ".tsx").replace(/\s+/g, " ");
    for (const s of phrases) includes(code, s);
  });
test("iOS and Android retain app navigator and deep-link handler", () => {
  for (const platform of ["ios", "android"]) {
    const types = selected("/support", platform);
    assert(
      types.includes("AppNavigator") &&
        types.includes("IncomingPairLinkHandler") &&
        !types.includes("SupportScreen"),
    );
  }
});
const pairing = loadSource("src/utils/pairing.ts");
test("Pairing code normalization, manual entry and invalid QR input", () => {
  assert.equal(pairing.extractPairingCode(" aB9z "), "AB9Z");
  for (const m of [
    " ",
    "https://example.org",
    "https://",
    "carbonscore://pair?code=",
  ])
    assert.equal(pairing.extractPairingCode(m), null);
});
test("Default production pairing URL, encoded QR and mobile deep link round trip", () => {
  assert.equal(app.scheme, "carbonscore");
  assert.equal(pairing.getCurrentWebOrigin(), origin);
  for (const code of ["G7KP3Q", "A+B &/"]) {
    const input = " " + code.toLowerCase() + " ",
      encoded = encodeURIComponent(code);
    const link = pairing.buildPairingDeepLink(input),
      web = pairing.buildPairingWebUrl(input);
    assert.equal(web, origin + "/web?code=" + encoded);
    assert.equal(link, "carbonscore://pair?code=" + encoded);
    assert.equal(pairing.extractPairingCode(web), code);
    assert.equal(pairing.extractPairingCode(link), code);
  }
});
test("Explicit web origin preserved for preview builds", () => {
  const preview = "https://test.example.org";
  assert.equal(
    loadSource("src/utils/pairing.ts", {
      window: { location: { origin: preview } },
    }).getCurrentWebOrigin(),
    preview,
  );
  assert.equal(
    pairing.buildPairingWebUrl(" z1 ", preview + "/"),
    preview + "/web?code=Z1",
  );
});
test("Metadata helper updates canonical, Open Graph and Twitter image URLs", () => {
  const tags = [];
  const document = {
    documentElement: { style: {} },
    head: {
      appendChild: (t) => tags.push(t),
      querySelector: (s) => {
        const [, k, v] = s.match(/\[(\w+)="([^"]+)"\]/);
        return tags.find((x) => x[k] === v);
      },
    },
    createElement: () => ({
      setAttribute(k, v) {
        this[k] = v;
      },
    }),
  };
  const { applyWebMetadata } = loadSource("src/utils/webMetadata.ts", {
    window: { location: { origin } },
    document,
  });
  for (const route of ["/", "/web"]) {
    applyWebMetadata({
      title: "Test",
      description: "Text",
      canonicalPath: route,
    });
    for (const [k, v, attr, expected] of [
      ["property", "og:url", "content", origin + route],
      ["rel", "canonical", "href", origin + route],
      ["property", "og:image", "content", origin + "/social-preview.png"],
      ["name", "twitter:image", "content", origin + "/social-preview.png"],
    ]) {
      const matches = tags.filter((x) => x[k] === v);
      assert.equal(matches.length, 1);
      assert.equal(matches[0][attr], expected);
    }
  }
});
test("Support actions, privacy policy and account deletion instructions", () => {
  const s = read("src/screens/SupportScreen.tsx");
  for (const link of [
    "/privacy",
    "/terms",
    "/legal",
    "/delete-account",
    "tolgar@sasmaz.digital",
  ])
    includes(s, link);
  includes(
    read("src/screens/PrivacyScreen.tsx"),
    "https://www.sasmaz.digital/co2-score-privacy.html",
  );
  includes(read("src/screens/DataDeletionScreen.tsx"), "tolgar@sasmaz.digital");
});
test("Browser extension manifest, assets and worker syntax", () => {
  const m = json("extension/manifest.json");
  assert.equal(m.manifest_version, 3);
  assert.equal(new URL(m.homepage_url).origin, origin);
  assert.deepEqual(m.host_permissions, [
    "https://jbgzyvgiespdwllohgfl.supabase.co/*",
  ]);
  assert.deepEqual(m.permissions, ["storage", "alarms", "webNavigation"]);
  assert(m.content_scripts.some((s) => s.matches.includes("https://*/*")));
  for (const asset of [
    ...Object.values(m.icons),
    m.background.service_worker,
    m.action.default_popup,
    ...m.content_scripts.flatMap((c) => c.js),
    "popup.js",
  ]) {
    const full = path.join(root, "extension", asset);
    assert(fs.statSync(full).size > 0, "Missing " + asset);
    if (asset.endsWith(".js")) new vm.Script(read(full), { filename: asset });
  }
});
test("Manual pairing, scan instructions and release documentation", () => {
  for (const file of [
    "src/screens/SettingsScreen.tsx",
    "src/components/DesktopQrScannerModal.tsx",
    "docs/launch-checklist.md",
    "docs/desktop-browser-extension.md",
  ])
    assert(/co2-score\.sasmaz\.digital\/(web|sync)/.test(read(file)), file);
});
test("Landing and pairing metadata use stable paths without private pairing codes", () => {
  for (const [file, route] of [
    ["WebLandingScreen", "/"],
    ["DesktopSyncWebScreen", "/web"],
  ]) {
    const src = read("src/screens/" + file + ".tsx");
    includes(src, "applyWebMetadata(");
    assert.equal(
      src.match(/canonicalPath:\s*['"` ]([^'"`]+)['"`]/)?.[1],
      route,
    );
  }
});
test("Browser extension reads test pairing code only from the production host", () => {
  for (const [hostname, expected] of [
    [host, 1],
    ["example.org", 0],
    [host + ".example.org", 0],
    [["www", "co2-score", "online"].join("."), 0],
  ]) {
    const messages = [];
    const doc = {
      documentElement: { dataset: { dcfsDesktopSyncCode: "TEST123" } },
    };
    const chrome = { runtime: { sendMessage: (m) => messages.push(m) } };
    vm.runInNewContext(
      read("extension/content.js"),
      {
        chrome,
        window: {
          location: {
            hostname,
            pathname: "/web",
            origin: "https://" + hostname,
            protocol: "https:",
          },
          setInterval() {},
        },
        document: doc,
        MutationObserver: class {
          observe() {}
        },
      },
      { timeout: 1200 },
    );
    assert.equal(messages.length, expected);
    if (expected)
      assert(
        messages[0].type === "SET_DESKTOP_CODE" &&
          messages[0].desktopCode === "TEST123",
      );
  }
});
test("Extension popup opens the production pairing page without making network calls", () => {
  const clicks = {},
    tabs = [];
  const chrome = {
    runtime: { sendMessage() {} },
    tabs: { create: (m) => tabs.push(m.url) },
  };
  const document = {
    getElementById: (id) => ({
      addEventListener: (evt, cb) => {
        if (evt === "click") clicks[id] = cb;
      },
    }),
  };
  vm.runInNewContext(
    read("extension/popup.js"),
    { chrome, document },
    { timeout: 1200 },
  );
  clicks["open-pairing-page"]();
  assert.deepEqual(tabs, [origin + "/web"]);
});
test("Browser extension categorizes pairing URL and ignores similarly named hosts", () => {
  const src = read("extension/background.js");
  const start = src.indexOf("const deriveCategoryFromUrl ="),
    end = src.indexOf("const updateTelemetry =", start);
  assert(start >= 0 && end > start);
  const derive = vm.runInNewContext(
    src.slice(start, end) + ";deriveCategoryFromUrl",
    { URL },
    { timeout: 1200 },
  );
  assert.equal(derive(origin + "/web"), "pairing");
  assert.notEqual(derive(origin + ".example.org/web"), "pairing");
});
function insights(snapshot) {
  const fixtures = {
    react: {
      useState: (x) => [x, () => {}],
      createElement: (type, props, ...children) =>
        [props?.title || "", ...children].flat(Infinity).join(""),
    },
    "react-native": { StyleSheet: { create: (x) => x } },
    "../context/AppContext": {
      useAppContext: () => ({
        desktopTelemetrySnapshot: snapshot,
        todayBreakdown: { estimatedKgCo2: 3.2, primaryInsight: "TEST summary" },
        todayMetrics: {},
        trackedMetrics: {},
      }),
    },
    "../utils/metrics": { metricSections: [] },
    "../utils/formatters": { formatKgCo2: (v) => v + " kg" },
    "../theme/colors": { colors: {} },
    "../theme/typography": { typography: {} },
    "../theme/spacing": { spacing: {}, radius: {} },
  };
  return loadSource("src/screens/InsightsScreen.tsx", {
    require: (module) => fixtures[module] || {},
  }).InsightsScreen();
}
test("Insights retains totals without desktop data", () => {
  const text = insights(null);
  includes(text, "Today's total");
  includes(text, "TEST summary");
  includes(text, "3.2 kg");
  assert(!text.includes("Desktop Metrics"));
});
test("Insights shows synthetic minutes, loads, megabytes and categories in descending order", () => {
  const text = insights({
    webBrowsingSeconds: 300,
    weightedVideoSeconds: 90,
    pageLoadCount: 41,
    dataTransferBytes: 1572864,
    websiteCategoryTime: { news: 60, work: 180 },
  });
  for (const phrase of [
    "TEST summary",
    "Desktop Metrics",
    "Web browsing time5 min",
    "Video streaming2 min",
    "Page loads41",
    "Data transfer1.50 MB",
    "Category: work3 min",
    "Category: news1 min",
  ])
    includes(text, phrase);
  assert(text.indexOf("Category: work") < text.indexOf("Category: news"));
});
function scan(dir) {
  let bad = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if ([".git", "node_modules", ".expo", ".next", "coverage"].includes(e.name))
      continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) bad = bad.concat(scan(p));
    else if (
      e.isFile() &&
      /\.(?:[mc]?[jt]sx?|json|html|xml|md|css|py|txt|toml|sql|example|svg)$/i.test(
        e.name,
      ) &&
      old.test(read(p))
    )
      bad.push(path.relative(root, p));
  }
  return bad;
}
test("No retired hostname in sources, instructions, manifest or output", () =>
  assert.deepEqual(scan(root), []));
if (!process.argv.includes("--source-only")) {
  test("Built Expo entrypoint, nine route text checks and new URLs", () => {
    const page = read(path.join(dist, "index.html")),
      scripts = [...page.matchAll(/<script[^>]+src=["']([^"']+)["']/g)]
        .map((m) => m[1])
        .filter((x) => x.includes("_expo/static/js/web/"));
    assert(scripts.length > 0, "Expo script missing");
    const bundle = scripts
      .map((s) => read(path.join(dist, new URL(s, origin).pathname)))
      .join("\n")
      .replace(/\s+/g, " ");
    assert(!old.test(bundle), "Old hostname in JavaScript");
    for (const [url, [, ...phrases]] of Object.entries(map)) {
      if (url !== "/") includes(bundle, url);
      for (const phrase of phrases) includes(bundle, phrase);
    }
    for (const token of [
      "tolgar@sasmaz.digital",
      "carbonscore://pair?code=",
      origin,
      "og:url",
      "twitter:image",
      "canonical",
    ])
      includes(bundle, token);
    assert.equal(read(path.join(dist, "app-ads.txt")), read("app-ads.txt"));
  });
  test("Social image available at published metadata path", () =>
    assert(
      fs.existsSync(path.join(dist, "social-preview.png")),
      "Missing dist/social-preview.png",
    ));
}
console.log(
  successes +
    " passed, " +
    failures +
    " failed" +
    (process.argv.includes("--source-only") ? " (source only)" : ""),
);
process.exitCode = Number(failures > 0);
