import assert from "node:assert/strict";
import test from "node:test";
import { canRefreshVault, differentBuild } from "../lib/release-update";

test("new deploy or rollback is detected, same or invalid build is ignored", () => {
  assert.equal(differentBuild("old123", "new456"), true);
  assert.equal(differentBuild("new456", "old123"), true);
  assert.equal(differentBuild("old123", "old123"), false);
  for (const value of [null, 42, "", "not a build", "x".repeat(129)]) {
    assert.equal(differentBuild("old123", value), false);
  }
});

test("auto refresh requires the visible and ready vault dashboard", () => {
  assert.equal(canRefreshVault("/", true, true), true);
  assert.equal(canRefreshVault("/", true, false), false);
  assert.equal(canRefreshVault("/", false, true), false);
  for (const route of ["/scan", "/manual", "/card/abc", "/admin", "/login", "/shop"]) {
    assert.equal(canRefreshVault(route, true, true), false);
  }
});
