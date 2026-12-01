/**
 * Smoke tests for @mintlens/verifier — live BSC RPC, read-only.
 *
 * Run: npm test -w @mintlens/verifier   (after npm run build)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { verifyMint } from "../dist/index.js";

const USDT_BSC = "0x55d398326f99059ff775485246999027b3197955";
const WBNB_BSC = "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c";
// Bound Agents: sold out long ago (totalSupply 10000 / maxSupply 10000).
const BOUND_AGENTS = "0xa75526d63bd5E3b3e8A65a5f2efEF45072904d04";

test("USDT (BSC): ERC-20 token, not an NFT mint", { timeout: 90000 }, async () => {
  const r = await verifyMint(USDT_BSC);
  assert.equal(r.standard, "ERC20");
  assert.equal(r.name, "Tether USD");
  assert.equal(r.symbol, "USDT");
  assert.equal(r.verdict, "NEEDS_REVIEW");
  assert.ok(r.checks.some((c) => c.id === "code" && c.status === "pass"));
});

test("WBNB (BSC): ERC-20 token, not an NFT mint", { timeout: 90000 }, async () => {
  const r = await verifyMint(WBNB_BSC);
  assert.equal(r.standard, "ERC20");
  assert.equal(r.name, "Wrapped BNB");
  assert.equal(r.verdict, "NEEDS_REVIEW");
});

test("Bound Agents: sold out -> AVOID", { timeout: 90000 }, async () => {
  const r = await verifyMint(BOUND_AGENTS);
  assert.equal(r.verdict, "AVOID");
  assert.ok(r.reasons.join(" ").toLowerCase().includes("sold out"));
  assert.equal(r.totalSupply, "10000");
  assert.equal(r.maxSupply, "10000");
});

test("invalid address throws", async () => {
  await assert.rejects(() => verifyMint("0x1234"), /Invalid BSC address/);
});
