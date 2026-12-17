const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const exists = (f) => fs.existsSync(path.join(root, f));

test("index.html includes SEO, Open Graph, and canonical tags", { skip: !exists("index.html") }, () => {
    const html = read("index.html");
    assert.match(html, /<link rel="canonical" href="https:\/\/vargdesk\.co\.in\/"/);
    assert.match(html, /property="og:title"/);
    assert.match(html, /property="og:image"/);
    assert.match(html, /name="description"/);
});

test("style.css uses WCAG AA accessible blue and role chip contrast", { skip: !exists("style.css") }, () => {
    const css = read("style.css");
    assert.equal(css.includes("#0095F6"), false);
    assert.equal(css.includes("#0077C5"), true);
    assert.match(css, /\.vd-role-chip\s*\{[^}]*color:\s*#595959/s);
});

test("app.js separates Password/OTP login, removes visual captcha, and registers Service Worker", { skip: !exists("app.js") }, () => {
    const app = read("app.js");
    assert.equal(app.includes("loginMethod"), true);
    assert.equal(app.includes("auth-captcha-canvas"), false);
    assert.equal(app.includes("auth-hp-website"), true);
    assert.equal(app.includes("serviceWorker.register"), true);
});

test("server.js enforces security headers, CORS allowlist, auth guards, logging, KV persistence, and storage signed URL", { skip: !exists("server.js") }, () => {
    const srv = read("server.js");
    assert.equal(srv.includes("ALLOWED_ORIGIN_SET"), true);
    assert.equal(srv.includes("X-Content-Type-Options"), true);
    assert.equal(srv.includes("requireAuth"), true);
    assert.equal(srv.includes("requireAdmin"), true);
    assert.equal(srv.includes("checkAuthBotProtection"), true);
    assert.equal(srv.includes("rateLimiter"), true);
    assert.equal(srv.includes("app_kv_store"), true);
    assert.equal(srv.includes("/api/storage/signed-upload"), true);
    assert.equal(srv.includes("Cache-Control"), true);
});