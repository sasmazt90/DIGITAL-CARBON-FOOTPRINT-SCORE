// Run from the repository root with node scripts/check-store-pairing.cjs.
// The optional comparison directory contains the previous client sources, used only locally.
const fs = require("node:fs"),
  vm = require("node:vm"),
  ts = require("typescript"),
  assert = require("node:assert/strict");
const read = (p) => fs.readFileSync(p, "utf8");
const previous = process.argv[2],
  host = "https://co2-score.sasmaz.digital",
  code = "CO2-TEST0001";
function loadTS(src, globals = {}) {
  const box = { exports: {}, URL, ...globals };
  const compiled = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  vm.runInNewContext(compiled, box, { timeout: 1500 });
  return box.exports;
}
async function run(legacyPhone, legacyChrome) {
  const folder = legacyChrome ? previous + "/chrome" : "extension";
  const app = read(
    legacyPhone ? previous + "/oldctx.ts" : "src/context/AppContext.tsx",
  );
  const helper = loadTS(
    read(legacyPhone ? previous + "/oldpair.ts" : "src/utils/pairing.ts"),
  );
  let row,
    listener,
    saved = {},
    sent = 0,
    phoneStatus;
  const profile = { id: "desktop", friendCode: code };
  const service = loadTS(read("src/services/desktopTelemetrySyncService.ts"), {
    require: () => ({
      supabase: {
        from: (table) => ({
          upsert: async (data) => {
            assert.equal(table, "desktop_pairings");
            row = data;
            return { error: null };
          },
        }),
      },
    }),
  });
  const start = app.indexOf("const pairDesktopByCode ="),
    end = app.indexOf(
      legacyPhone ? "const inviteToChallenge =" : "const unpairDesktop =",
      start,
    );
  assert(start >= 0 && end > start);
  const phone = loadTS(app.slice(start, end) + "\nexport {pairDesktopByCode}", {
    lookupProfileByCode: async (k) => (k === code ? profile : null),
    ensureSocialProfile: async () => ({ id: "mobile" }),
    pullDesktopSyncState: async () => ({}),
    setDesktopSyncStatus: (x) => (phoneStatus = x),
    setPairedDesktopProfile: () => {},
    setDesktopTelemetrySnapshot: () => {},
    fetchPairedDesktopTelemetryForMobile: async () => null,
    upsertDesktopPairing: service.upsertDesktopPairing,
  });
  const event = { addListener: () => {} };
  const chrome = {
    storage: {
      local: {
        get: async () => saved,
        set: async (s) => {
          saved = s;
        },
      },
    },
    alarms: { onAlarm: event },
    webNavigation: { onCompleted: event },
    runtime: {
      onInstalled: event,
      onStartup: event,
      onMessage: { addListener: (fn) => (listener = fn) },
    },
  };
  const fetch = async (url, options) => {
    const u = new URL(url);
    let result;
    if (u.pathname.endsWith("/profiles")) {
      assert.equal(u.searchParams.get("friend_code"), "eq." + code);
      result = [profile];
    } else if (u.pathname.endsWith("/desktop_pairings")) {
      assert.equal(u.searchParams.get("desktop_profile_id"), "eq.desktop");
      result = row?.status === "active" ? [row] : [];
    } else {
      assert(u.pathname.endsWith("/desktop_telemetry_daily"));
      assert.equal(options.method, "POST");
      assert.equal(JSON.parse(options.body)[0].desktop_profile_id, "desktop");
      sent++;
      result = [];
    }
    return { ok: true, json: async () => result };
  };
  vm.runInNewContext(
    read(folder + "/background.js"),
    { chrome, fetch, URL },
    { timeout: 1500 },
  );
  const msg = (type, url = host + "/web", desktopCode = code, frameId = 0) =>
    new Promise((resolve) =>
      listener({ type, desktopCode }, { url, frameId }, resolve),
    );
  const state = async () => (await msg("GET_EXTENSION_STATE")).state;
  assert.equal(
    (await msg("SET_DESKTOP_CODE", host + "/web", code, 1)).ok,
    false,
  );
  assert.equal((await msg("SET_DESKTOP_CODE", host + "/other")).ok, false);
  if (!legacyChrome)
    for (const domain of ["co2-score", "www.co2-score"]) {
      assert.equal(
        (await msg("SET_DESKTOP_CODE", "https://" + domain + ".online/web")).ok,
        false,
      );
    }
  assert.equal((await msg("SET_DESKTOP_CODE", host + "/sync")).ok, true);
  assert.equal((await state()).pairingStatus, "waiting");
  assert.equal(
    (await msg("SET_DESKTOP_CODE", host + "/web", "CO2-OTHER000"))
      .retainedCurrentPairing,
    true,
  );
  assert.equal((await state()).desktopCode, code);
  for (const input of [
    host + "/web?code=" + code,
    code.toLowerCase(),
    "carbonscore://pair?code=" + code,
  ]) {
    const parsed = helper.extractPairingCode(input);
    assert.equal(parsed, code);
    await phone.pairDesktopByCode(parsed);
    assert.equal(phoneStatus, "ready");
  }
  await msg("SYNC_NOW");
  if (!legacyPhone) {
    assert.equal(row.mobile_profile_id, "mobile");
    assert.equal(row.desktop_profile_id, "desktop");
  }
  assert.equal(
    (await state()).pairingStatus,
    legacyPhone ? "waiting" : "paired",
  );
  assert.equal(sent, legacyPhone ? 0 : 1);
  console.log(
    "iOS",
    legacyPhone ? "1.0.6 branch" : "1.0.7 candidate",
    "Chrome",
    legacyChrome ? "0.1.3" : "0.1.4",
    "phone",
    phoneStatus,
    "extension",
    (await state()).pairingStatus,
    "test uploads",
    sent,
  );
}
(async () => {
  if (previous) {
    await run(true, true);
    await run(true, false);
    await run(false, true);
  }
  await run(false, false);
})().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
