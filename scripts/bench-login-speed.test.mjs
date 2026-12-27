import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { chromium } from "playwright";
import { measureLogin, summarizeLoginComparison } from "./bench-login-speed.mjs";

const makeRounds = (sytmMs, facebookMs, n = 30) => Array.from(
  { length: n },
  () => ({ sytm: { ms: sytmMs }, facebook: { ms: facebookMs } }),
);

test("the speed target requires both p50 and p95 to match or beat Facebook", () => {
  const rounds = makeRounds(90, 100);
  assert.equal(summarizeLoginComparison(rounds).target, "MET");
  assert.equal(summarizeLoginComparison(makeRounds(100, 100)).target, "MET");
  rounds[5].sytm.ms = 110;
  rounds[20].sytm.ms = 120;
  const report = summarizeLoginComparison(rounds);
  assert.equal(report.sytm.p50Ms, 90);
  assert.equal(report.sytm.p95Ms, 110);
  assert.equal(report.target, "NOT_MET");
});

test("incomplete runs do not qualify, even when valid timings are faster", () => {
  const rounds = makeRounds(25, 50);
  rounds[0].facebook = { failure: "login fields not ready before timeout" };
  assert.equal(summarizeLoginComparison(rounds).facebook.valid, 29);
  assert.equal(summarizeLoginComparison(rounds).target, "UNMEASURED");
  assert.equal(summarizeLoginComparison(makeRounds(25, 50, 29)).target, "UNMEASURED");
});

test("the browser measures delayed usable controls and rejects non-equivalent destinations", async (t) => {
  const fields = `<form><input type="email"><input type="password"></form>`;
  const overlay = `<div id="overlay" style="position:fixed;inset:0;background:white"></div>`;
  const server = createServer((req, res) => {
    if (req.url === "/redirect") {
      res.writeHead(302, { Location: "/other" }).end();
      return;
    }
    if (req.url === "/unavailable") {
      res.writeHead(503, { "Content-Type": "text/html" }).end("Service unavailable");
      return;
    }
    if (req.url === "/empty-error") {
      res.writeHead(503).end();
      return;
    }
    res.setHeader("Content-Type", "text/html");
    if (req.url === "/login") {
      res.end(`<!doctype html>${fields}${overlay}
        <script>setTimeout(() => document.getElementById("overlay").remove(), 250)</script>`);
    } else if (req.url === "/blocked") {
      res.end(`<!doctype html>${fields}${overlay}`);
    } else if (req.url === "/disabled") {
      res.end(`<!doctype html><fieldset disabled>${fields}</fieldset>`);
    } else {
      res.end(`<!doctype html>${fields}`);
    }
  });
  server.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());

  const measure = (route, timeout = 3_000) => measureLogin(browser, {
    url: `http://127.0.0.1:${server.address().port}${route}`,
    identifierSelector: 'input[type="email"]',
    passwordSelector: 'input[type="password"]',
  }, timeout);

  const result = await measure("/login");
  assert.ok(result.ms >= 250, JSON.stringify(result));
  assert.deepEqual(await measure("/blocked", 400), {
    failure: "login fields not ready before timeout",
  });
  assert.deepEqual(await measure("/disabled", 400), {
    failure: "login fields not ready before timeout",
  });
  assert.deepEqual(await measure("/redirect"), { failure: "unexpected destination" });
  assert.deepEqual(await measure("/unavailable"), { failure: "HTTP 503" });
  assert.deepEqual(await measure("/empty-error"), { failure: "ERR_HTTP_RESPONSE_CODE_FAILURE" });
});
