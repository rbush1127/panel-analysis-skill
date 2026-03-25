#!/usr/bin/env node
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { runPanel } = require("./panel");
const { NAMES, CRITERIA, PANELISTS, ARCHETYPES } = require("./config");

// ---------------------------------------------------------------------------
// CLI argument parsing — pass names as args, or fall back to config defaults
// ---------------------------------------------------------------------------

const args = process.argv.slice(2);
const names = args.length > 0 ? args : NAMES;

// ---------------------------------------------------------------------------
// Pretty-print helpers
// ---------------------------------------------------------------------------

function bar(value, width = 20) {
  const filled = Math.round((value / 10) * width);
  return "#".repeat(filled) + "-".repeat(width - filled);
}

function scoreColor(v) {
  if (v >= 8) return "\x1b[32m";
  if (v >= 6) return "\x1b[33m";
  return "\x1b[31m";
}
const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";

// ---------------------------------------------------------------------------
// Compute per-archetype aggregates for a single name
// ---------------------------------------------------------------------------

function archetypeAggregates(nameResult) {
  const byArch = {};
  for (const p of PANELISTS) {
    if (!byArch[p.archetype]) byArch[p.archetype] = [];
    const resp = nameResult.panelists[p.id];
    if (resp) byArch[p.archetype].push(resp);
  }

  const result = {};
  for (const arch of ARCHETYPES) {
    const responses = byArch[arch.id] || [];
    if (responses.length === 0) { result[arch.id] = null; continue; }

    const agg = {};
    for (const c of CRITERIA) {
      const vals = responses.map((r) => r.scores?.[c.key]).filter((v) => typeof v === "number");
      agg[c.key] = vals.length > 0 ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : 0;
    }
    agg.overall = +(CRITERIA.reduce((sum, c) => sum + agg[c.key], 0) / CRITERIA.length).toFixed(1);
    agg.download_yes = responses.filter((r) => r.would_download === "yes").length;
    agg.download_maybe = responses.filter((r) => r.would_download === "maybe").length;
    agg.download_no = responses.filter((r) => r.would_download === "no").length;
    agg.n = responses.length;
    result[arch.id] = agg;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Standard deviation helper
// ---------------------------------------------------------------------------

function stdDev(values) {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log();
  console.log(`${BOLD}Panel Analysis${RESET}`);
  console.log(`${DIM}${names.length} names x ${PANELISTS.length} panelists (${ARCHETYPES.length} archetypes x 10 each) = ${names.length * PANELISTS.length} evaluations${RESET}`);
  console.log();

  const startTime = Date.now();

  const results = await runPanel(names, {
    onProgress({ done, total }) {
      const pct = Math.round((done / total) * 100);
      process.stdout.write(`\r  Progress: ${done}/${total} (${pct}%)  `);
    },
    onLog(msg) {
      process.stdout.write("\r" + " ".repeat(80) + "\r");
      console.log(msg);
    },
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log();
  console.log(`${DIM}Completed in ${elapsed}s${RESET}`);
  console.log();

  // --- Leaderboard ---
  const ranked = Object.entries(results)
    .filter(([, v]) => v.aggregate)
    .sort((a, b) => b[1].aggregate.overall - a[1].aggregate.overall);

  if (ranked.length === 0) {
    console.log("No results collected. Check your ANTHROPIC_API_KEY.");
    process.exit(1);
  }

  console.log(`${BOLD}=== LEADERBOARD ===${RESET}`);
  console.log();

  const colW = 14;
  const criteriaHeaders = CRITERIA.map((c) =>
    c.label.length > colW ? c.label.slice(0, colW) : c.label.padEnd(colW)
  ).join(" ");
  console.log(
    `${"Rank".padEnd(6)}${"Name".padEnd(18)}${criteriaHeaders} ${"Overall".padEnd(9)}DL%`
  );
  console.log("-".repeat(6 + 18 + CRITERIA.length * (colW + 1) + 9 + 4));

  for (let i = 0; i < ranked.length; i++) {
    const [name, data] = ranked[i];
    const agg = data.aggregate;
    const scores = CRITERIA.map((c) => {
      const v = agg[c.key];
      return `${scoreColor(v)}${v.toFixed(1).padStart(5)}${RESET}${" ".repeat(colW - 5)}`;
    }).join(" ");

    const ov = agg.overall;
    console.log(
      `${String(i + 1).padStart(3)}.  ${name.padEnd(18)}${scores} ${scoreColor(ov)}${BOLD}${ov.toFixed(1).padStart(5)}${RESET}    ${agg.download_pct}%`
    );
  }

  console.log();

  // --- Per-name detail with archetype breakdown ---
  for (const [name, data] of ranked) {
    console.log(`${BOLD}=== ${name} ===${RESET}  Overall: ${scoreColor(data.aggregate.overall)}${BOLD}${data.aggregate.overall}${RESET}  |  Download: ${data.aggregate.download_pct}%`);
    console.log();

    // Aggregate scores with std dev
    console.log(`  ${BOLD}Aggregate Scores (n=${Object.values(data.panelists).filter(Boolean).length})${RESET}`);
    for (const c of CRITERIA) {
      const v = data.aggregate[c.key];
      const allVals = Object.values(data.panelists)
        .filter(Boolean)
        .map((r) => r.scores?.[c.key])
        .filter((x) => typeof x === "number");
      const sd = stdDev(allVals).toFixed(1);
      console.log(
        `    ${c.label.padEnd(24)} ${scoreColor(v)}${v.toFixed(1)}${RESET} ${DIM}(sd ${sd})${RESET}  ${DIM}${bar(v)}${RESET}`
      );
    }
    console.log();

    // Per-archetype breakdown
    const archAggs = archetypeAggregates(data);
    console.log(`  ${BOLD}By Segment${RESET}`);

    const archHeader = `    ${"Segment".padEnd(28)}`;
    const archCols = CRITERIA.map((c) => c.label.slice(0, 7).padEnd(8)).join("");
    console.log(`${archHeader}${archCols} Overall  DL`);
    console.log(`    ${"-".repeat(28 + CRITERIA.length * 8 + 12)}`);

    for (const arch of ARCHETYPES) {
      const a = archAggs[arch.id];
      if (!a) { console.log(`    ${arch.label.padEnd(28)}${DIM}No data${RESET}`); continue; }

      const vals = CRITERIA.map((c) => {
        const v = a[c.key];
        return `${scoreColor(v)}${v.toFixed(1).padStart(5)}${RESET}   `;
      }).join("");

      const dlStr = `${a.download_yes}Y/${a.download_maybe}M/${a.download_no}N`;
      console.log(
        `    ${arch.label.padEnd(28)}${vals}${scoreColor(a.overall)}${BOLD}${a.overall.toFixed(1).padStart(5)}${RESET}    ${dlStr}`
      );
    }
    console.log();

    // Notable impressions (sample a few)
    const allResps = Object.entries(data.panelists)
      .filter(([, r]) => r?.first_impression)
      .map(([pid, r]) => {
        const p = PANELISTS.find((x) => x.id === pid);
        return { label: p?.label || pid, ...r };
      });

    if (allResps.length > 0) {
      console.log(`  ${BOLD}Sample Impressions${RESET}`);
      // Show one from each archetype
      for (const arch of ARCHETYPES) {
        const archResps = allResps.filter((r) =>
          PANELISTS.find((p) => p.id.startsWith(arch.id) && p.label === r.label)
        );
        const sample = archResps[0] || allResps.find((r) => r.label.includes(arch.label));
        if (sample) {
          const dl =
            sample.would_download === "yes" ? `${"\x1b[32m"}Yes${RESET}` :
            sample.would_download === "maybe" ? `${"\x1b[33m"}Maybe${RESET}` :
            `${"\x1b[31m"}No${RESET}`;
          console.log(`    [${arch.label}] ${dl} — "${sample.first_impression}"`);
          if (sample.concern && sample.concern !== "None") {
            console.log(`      ${DIM}Concern: ${sample.concern}${RESET}`);
          }
        }
      }
      console.log();
    }
  }

  // --- Save results ---
  const outDir = path.join(__dirname, "results");
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const outFile = path.join(outDir, `panel-${timestamp}.json`);

  const output = {
    timestamp: new Date().toISOString(),
    names,
    archetypes: ARCHETYPES.map((a) => ({ id: a.id, label: a.label, n: a.variants.length })),
    criteria: CRITERIA,
    totalEvaluations: names.length * PANELISTS.length,
    elapsedSeconds: parseFloat(elapsed),
    leaderboard: ranked.map(([name, data]) => ({
      name,
      overall: data.aggregate.overall,
      download_pct: data.aggregate.download_pct,
      scores: Object.fromEntries(CRITERIA.map((c) => [c.key, data.aggregate[c.key]])),
      byArchetype: archetypeAggregates(data),
    })),
    rawResults: results,
  };

  fs.writeFileSync(outFile, JSON.stringify(output, null, 2));
  console.log(`${DIM}Results saved to ${outFile}${RESET}`);
}

main().catch((e) => {
  console.error("Fatal error:", e.message);
  process.exit(1);
});
