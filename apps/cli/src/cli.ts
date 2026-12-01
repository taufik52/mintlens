#!/usr/bin/env node
/**
 * mintlens CLI — verify a BSC mint contract, read-only.
 *
 *   mintlens verify 0x... [--wallet 0x...] [--json] [--trace]
 *
 * Exit code: 0 when a verdict was produced (any verdict), 1 on usage errors,
 * 2 when the verification itself failed (network / bad address).
 */
import { verifyMint } from "@mintlens/verifier";

const VERSION = "0.1.0";

function help(): string {
  return [
    "mintlens — on-chain mint verification agent (BSC, read-only)",
    "",
    "Usage:",
    "  mintlens verify <contract-address> [--wallet <address>] [--json] [--trace]",
    "  mintlens --help | --version",
    "",
    "The verifier only reads chain state (eth_call / eth_getCode). It never",
    "builds a transaction, never asks for a signature, and never needs a key.",
    "",
    "Verdicts: SAFE | CAUTION | AVOID | NEEDS_REVIEW",
  ].join("\n");
}

function verdictBadge(v: string): string {
  switch (v) {
    case "SAFE":
      return "SAFE ✓";
    case "CAUTION":
      return "CAUTION ⚠";
    case "AVOID":
      return "AVOID ✕";
    default:
      return "NEEDS_REVIEW ?";
  }
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log(help());
    return 0;
  }
  if (args.includes("--version") || args.includes("-v")) {
    console.log(`mintlens ${VERSION}`);
    return 0;
  }
  if (args[0] !== "verify" || !args[1]) {
    console.error(help());
    return 1;
  }
  const address = args[1];
  const walletIdx = args.indexOf("--wallet");
  const wallet = walletIdx >= 0 ? args[walletIdx + 1] : undefined;
  const json = args.includes("--json");
  const trace = args.includes("--trace");

  try {
    const report = await verifyMint(address, {
      wallet,
      onTrace: trace
        ? (e) => console.error(`[${String(e.at).padStart(5, " ")}ms] ${e.agent} · ${e.stage} — ${e.message}`)
        : undefined,
    });
    if (json) {
      console.log(JSON.stringify(report, null, 2));
      return 0;
    }
    console.log(`\nMintLens verdict for ${report.address}`);
    console.log(`  ${verdictBadge(report.verdict)}`);
    if (report.name || report.symbol) {
      console.log(`  Contract: ${report.name ?? "?"}${report.symbol ? ` (${report.symbol})` : ""}`);
    }
    console.log(`  Standard: ${report.standard}${report.isProxy ? " (proxy)" : ""}`);
    if (report.priceBnb !== undefined) console.log(`  Price: ${report.priceBnb} BNB`);
    if (report.totalSupply !== undefined) {
      console.log(
        `  Supply: ${report.totalSupply}${report.maxSupply !== undefined ? ` / ${report.maxSupply}` : ""}`,
      );
    }
    if (report.primaryMint) console.log(`  Mint path: ${report.primaryMint}`);
    console.log(`  Checks:`);
    for (const c of report.checks) {
      const mark = c.status === "pass" ? "✓" : c.status === "fail" ? "✕" : c.status === "warn" ? "⚠" : "–";
      console.log(`    ${mark} ${c.label}: ${c.evidence}`);
    }
    console.log(`  Reasons:`);
    for (const r of report.reasons) console.log(`    - ${r}`);
    console.log(`  (${report.durationMs}ms, read-only, chain 56)`);
    return 0;
  } catch (err) {
    console.error(`Verification failed: ${err instanceof Error ? err.message : String(err)}`);
    return 2;
  }
}

process.exitCode = await main();
