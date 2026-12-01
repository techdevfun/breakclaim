import test from "node:test";
import assert from "node:assert/strict";

// Live smoke tests: real network, soft-skip on 403/429/network failure.
// The org-repo check accepts 404 OR 200: after the flip the repo exists,
// so a hard 404 assertion would go red on the public repo.
// The npm check asserts 404: the name is reserved for this project and
// npm publish is pending an owner decision. If npm is ever published,
// update this test to accept 200.

function isSoftSkip(res) {
  return res === null || res.status === 403 || res.status === 429;
}

async function get(url, timeoutMs = 10000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      headers: { "user-agent": "breakclaim-live-test/0.1.0" },
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

test("live: NIST FIPS 203 page is reachable and names ML-KEM-768", async () => {
  const res = await get("https://csrc.nist.gov/pubs/fips/203/final");
  if (isSoftSkip(res)) {
    test.skip("csrc.nist.gov unavailable (network/403/429) - soft skip");
    return;
  }
  assert.ok(res, "no response from csrc.nist.gov");
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.match(text, /ML-KEM-768/);
});

test("live: CIRG site is reachable", async () => {
  const res = await get("https://cirg.org/");
  if (isSoftSkip(res)) {
    test.skip("cirg.org unavailable (network/403/429) - soft skip");
    return;
  }
  assert.ok(res, "no response from cirg.org");
  assert.equal(res.status, 200);
});

test("live: npm package name breakclaim is still unclaimed (404)", async () => {
  const res = await get("https://registry.npmjs.org/breakclaim");
  if (isSoftSkip(res)) {
    test.skip("registry.npmjs.org unavailable (network/403/429) - soft skip");
    return;
  }
  assert.ok(res, "no response from registry.npmjs.org");
  assert.equal(res.status, 404);
});

test("live: org repo techdevfun/breakclaim is 404 or 200 (404 before flip)", async () => {
  const res = await get("https://api.github.com/repos/techdevfun/breakclaim");
  if (isSoftSkip(res)) {
    test.skip("api.github.com unavailable (network/403/429) - soft skip");
    return;
  }
  assert.ok(res, "no response from api.github.com");
  assert.ok(
    res.status === 404 || res.status === 200,
    `expected 404 or 200, got ${res.status}`,
  );
});
