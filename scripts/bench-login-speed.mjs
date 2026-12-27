import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";

const ROUNDS = 30;
const TIMEOUT_MS = 15_000;
const contextOptions = {
  locale: "es-AR",
  timezoneId: "America/Argentina/Buenos_Aires",
  viewport: { width: 1366, height: 900 },
};

function installLoginProbe({ identifierSelector, passwordSelector }) {
  const readyFields = () => {
    const editable = (field) => {
      if (
        !(field instanceof HTMLInputElement) ||
        field.matches(":disabled, [readonly], [aria-disabled=true]") ||
        !field.checkVisibility({
          contentVisibilityAuto: true,
          opacityProperty: true,
          visibilityProperty: true,
        })
      ) return false;
      const { x, y, width, height } = field.getBoundingClientRect();
      return width > 0 && height > 0 &&
        document.elementFromPoint(x + width / 2, y + height / 2) === field;
    };
    const identifier = [...document.querySelectorAll(identifierSelector)].find(editable);
    const password = [...document.querySelectorAll(passwordSelector)].find(editable);
    return identifier && password && identifier.form && identifier.form === password.form
      ? [identifier, password]
      : null;
  };

  let previous;
  const onFrame = () => {
    const current = readyFields();
    if (current && previous?.[0] === current[0] && previous[1] === current[1]) {
      // The inputs persisted through a rendering opportunity. Record in the
      // document's navigation clock, not on the Playwright/Node polling clock.
      globalThis.__sytmBenchLoginReadyMs = performance.now();
      return;
    }
    previous = current;
    requestAnimationFrame(onFrame);
  };
  requestAnimationFrame(onFrame);
}

export async function measureLogin(browser, target, timeout = TIMEOUT_MS) {
  const context = await browser.newContext(contextOptions);
  try {
    await context.addInitScript(installLoginProbe, target);
    const page = await context.newPage();
    const expectedUrl = new URL(target.url);
    const isExpectedPage = () => {
      const currentUrl = new URL(page.url());
      const withoutTrailingSlash = (pathname) => pathname.replace(/\/$/, "");
      return currentUrl.origin === expectedUrl.origin &&
        withoutTrailingSlash(currentUrl.pathname) === withoutTrailingSlash(expectedUrl.pathname);
    };
    const response = await page.goto(target.url, { waitUntil: "commit", timeout });
    if (!response?.ok()) return { failure: `HTTP ${response?.status() ?? "unknown"}` };
    if (!isExpectedPage()) return { failure: "unexpected destination" };
    const result = await page.waitForFunction(
      () => globalThis.__sytmBenchLoginReadyMs,
      undefined,
      { timeout },
    );
    if (!isExpectedPage()) return { failure: "unexpected destination" };
    return { ms: await result.jsonValue() };
  } catch (error) {
    if (error.name === "TimeoutError") return { failure: "login fields not ready before timeout" };
    const navigationFailure = /^page\.goto: net::(ERR_[A-Z_]+)/.exec(error.message);
    if (navigationFailure) return { failure: navigationFailure[1] };
    throw error;
  } finally {
    await context.close();
  }
}

function summarize(samples) {
  const valid = samples.map(({ ms }) => ms).filter((ms) => Number.isFinite(ms) && ms > 0);
  valid.sort((a, b) => a - b);
  const percentile = (q) => valid[Math.ceil(q * valid.length) - 1] ?? null;
  return {
    attempted: samples.length,
    valid: valid.length,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
  };
}

export function summarizeLoginComparison(rounds) {
  const sytm = summarize(rounds.map((round) => round.sytm));
  const facebook = summarize(rounds.map((round) => round.facebook));
  let target = "UNMEASURED";
  if (sytm.valid === rounds.length && facebook.valid === rounds.length && rounds.length >= ROUNDS) {
    target = sytm.p50Ms <= facebook.p50Ms && sytm.p95Ms <= facebook.p95Ms
      ? "MET"
      : "NOT_MET";
  }
  return { sytm, facebook, target };
}

async function main() {
  const { values } = parseArgs({
    options: {
      "sytm-base": { type: "string", default: "https://sayittome-app.web.app" },
      out: { type: "string", default: "artifacts/login-speed.json" },
    },
  });
  const targets = {
    sytm: {
      url: new URL("/login", values["sytm-base"]).href,
      identifierSelector: 'input[type="email"]',
      passwordSelector: 'input[type="password"]',
    },
    facebook: {
      url: "https://www.facebook.com/login/",
      identifierSelector: 'input[name="email"]',
      passwordSelector: 'input[type="password"]',
    },
  };
  const browser = await chromium.launch({ channel: "chrome" });
  const rounds = [];
  const measuredAt = new Date().toISOString();
  const browserVersion = browser.version();
  try {
    for (let i = 0; i < ROUNDS; i++) {
      const order = i % 2 === 0 ? ["sytm", "facebook"] : ["facebook", "sytm"];
      const round = { order };
      for (const app of order) round[app] = await measureLogin(browser, targets[app]);
      rounds.push(round);
      console.log(`Round ${i + 1}/${ROUNDS}: ${JSON.stringify(round)}`);
    }
  } finally {
    await browser.close();
  }
  const result = {
    flow: "public-login-form",
    metric: "navigation start → visible, editable identifier and password fields",
    environment: {
      measuredAt,
      browser: `Chrome ${browserVersion} (headless)`,
      ...contextOptions,
      cache: "fresh browser context per sample",
      timeoutMs: TIMEOUT_MS,
    },
    targets: Object.fromEntries(Object.entries(targets).map(([app, { url }]) => [app, url])),
    rounds,
    ...summarizeLoginComparison(rounds),
  };
  await mkdir(dirname(values.out), { recursive: true });
  await writeFile(values.out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`Public login speed: ${result.target} (${values.out})`);
  if (result.target !== "MET") process.exitCode = result.target === "NOT_MET" ? 1 : 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 2;
  });
}
