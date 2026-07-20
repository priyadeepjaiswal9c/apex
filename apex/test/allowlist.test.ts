import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { checkAllowed, checkNavigationAllowed } from "../src/lib/auto/allowlist";

test("file allowlist accepts only the repository's bundled mock HTML", () => {
  const bundled = pathToFileURL(path.resolve("public/mock/hackathon-form.html")).href;
  assert.equal(checkAllowed(bundled).ok, true);

  const evil = "file:///tmp/evil/public/mock/x.html";
  assert.deepEqual(checkAllowed(evil), {
    ok: false,
    reason: "file:// targets are limited to public/mock/*.html",
  });
});

test("every navigation destination is revalidated against the allowlist", () => {
  assert.equal(checkNavigationAllowed("https://httpbin.org/forms/post").ok, true);
  const redirected = checkNavigationAllowed("https://jobs.example.com/apply");
  assert.equal(redirected.ok, false);
  assert.match(redirected.reason, /blocked navigation/);
});
