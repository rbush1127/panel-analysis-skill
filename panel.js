const Anthropic = require("@anthropic-ai/sdk");
const {
  CRITERIA,
  PANELISTS,
  PRODUCT_CONTEXT,
  CONCURRENCY,
  DELAY_BETWEEN_CALLS_MS,
  MODEL,
} = require("./config");

// ---------------------------------------------------------------------------
// Prompt builder
// ---------------------------------------------------------------------------

function buildMessages(name, panelist) {
  const criteriaKeys = CRITERIA.map((c) => `"${c.key}":<1-10>`).join(",");

  const system = [
    `IDENTITY: ${panelist.prompt}`,
    "",
    `You are sitting in a consumer research focus group. A moderator is showing you potential names for a new app and asking for your honest, personal reaction.`,
    "",
    `THE PRODUCT: ${PRODUCT_CONTEXT}`,
    "",
    `INSTRUCTIONS FOR AUTHENTIC RESPONSE:`,
    `- React as YOUR specific person would — draw on your age, life stage, daily routine, cultural background, and personal relationship with food and technology.`,
    `- Your "first_impression" should sound like something you'd actually SAY out loud in a focus group — use your natural voice, vocabulary, and frame of reference. No marketing-speak.`,
    `- Reference specific details from your life when relevant (e.g., "As someone who's juggling clinicals and studying..." or "When I'm scrolling the App Store after my Sunday meal prep...").`,
    `- Your scores should reflect YOUR priorities. A busy single mom and a biohacking ML engineer will weight "emotional warmth" vs "modern appeal" very differently.`,
    `- Be honest about whether you'd realistically download this. Think about the last 3 apps you actually downloaded and whether this name would catch your eye among them.`,
    `- For "concern": name a specific worry rooted in YOUR situation, not a generic marketing critique. "None" is fine if you genuinely have no concern.`,
    `- Don't hedge everything to the middle. If the name genuinely excites or repels you, let that show in the scores.`,
    "",
    `Respond ONLY with a JSON object, no markdown, no backticks, no preamble.`,
    `The JSON must have this exact structure:`,
    `{"scores":{${criteriaKeys}},"first_impression":"<one sentence in your natural voice>","would_download":"<yes/maybe/no>","concern":"<one specific personal concern, or None>"}`,
  ].join("\n");

  return {
    system,
    messages: [
      {
        role: "user",
        content: `The moderator holds up a card with the name "${name}" on it. What's your honest reaction? Score it and give your gut response. Remember — speak as yourself, from your own life. JSON only.`,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// Response parser
// ---------------------------------------------------------------------------

function parseResponse(text) {
  try {
    const cleaned = text.replace(/```json|```/g, "").trim();
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Aggregate scores across panelists for one name
// ---------------------------------------------------------------------------

function computeAggregate(panelistResults) {
  const valid = Object.values(panelistResults).filter(Boolean);
  if (valid.length === 0) return null;

  const agg = {};
  for (const { key } of CRITERIA) {
    const vals = valid
      .map((p) => p.scores?.[key])
      .filter((v) => typeof v === "number");
    agg[key] =
      vals.length > 0
        ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1)
        : 0;
  }
  agg.overall = +(
    CRITERIA.reduce((sum, c) => sum + agg[c.key], 0) / CRITERIA.length
  ).toFixed(1);
  agg.download_pct = Math.round(
    (valid.filter((p) => p.would_download === "yes").length / valid.length) * 100
  );
  return agg;
}

// ---------------------------------------------------------------------------
// Concurrency-limited runner
// ---------------------------------------------------------------------------

async function runWithConcurrency(tasks, limit, delayMs) {
  const results = [];
  let idx = 0;

  async function worker() {
    while (idx < tasks.length) {
      const i = idx++;
      results[i] = await tasks[i]();
      if (delayMs > 0) await sleep(delayMs);
    }
  }

  const workers = Array.from({ length: Math.min(limit, tasks.length) }, () =>
    worker()
  );
  await Promise.all(workers);
  return results;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// ---------------------------------------------------------------------------
// Main panel runner
// ---------------------------------------------------------------------------

async function runPanel(names, { onProgress, onLog } = {}) {
  const client = new Anthropic();

  const totalCalls = names.length * PANELISTS.length;
  let completed = 0;
  const allResults = {};

  for (const name of names) {
    allResults[name] = { panelists: {}, aggregate: null };
  }

  // Build a flat list of tasks
  const tasks = [];
  for (const name of names) {
    for (const panelist of PANELISTS) {
      tasks.push(async () => {
        const tag = `[${panelist.label}] "${name}"`;
        onLog?.(`  Evaluating ${tag}...`);

        try {
          const { system, messages } = buildMessages(name, panelist);

          // The SDK has built-in retry with exponential backoff for 429/5xx
          const response = await client.messages.create({
            model: MODEL,
            max_tokens: 1200,
            temperature: 0.9,
            system,
            messages,
          });

          const text = response.content
            .map((c) => c.text || "")
            .join("\n");
          const parsed = parseResponse(text);

          if (parsed?.scores) {
            allResults[name].panelists[panelist.id] = parsed;
            const avg = (
              Object.values(parsed.scores).reduce((a, b) => a + b, 0) /
              CRITERIA.length
            ).toFixed(1);
            onLog?.(`  OK ${tag} — avg ${avg}`);
          } else {
            allResults[name].panelists[panelist.id] = null;
            onLog?.(`  WARN parse failed for ${tag}`);
          }
        } catch (e) {
          allResults[name].panelists[panelist.id] = null;
          onLog?.(`  FAIL ${tag}: ${e.message}`);
        }

        completed++;
        onProgress?.({ done: completed, total: totalCalls });
      });
    }
  }

  // Run with concurrency control
  await runWithConcurrency(tasks, CONCURRENCY, DELAY_BETWEEN_CALLS_MS);

  // Compute aggregates
  for (const name of names) {
    allResults[name].aggregate = computeAggregate(allResults[name].panelists);
  }

  return allResults;
}

module.exports = { runPanel, computeAggregate, CRITERIA };
