# Panel Analysis Skill

AI-powered consumer research panel analysis for Claude Code. Simulate focus groups with diverse customer segments to evaluate product names, concepts, or messaging.

## How It Works

This is a **Claude Code skill** (custom slash command). When you run `/panel-analysis`, Claude walks you through an interactive setup:

1. **Target customer profiles** — Define your audience segments
2. **Respondents per profile** — Choose panel size (5-20 per segment)
3. **Evaluation dimensions** — Pick scoring criteria (e.g., Appeal, Trust, Recall)
4. **Product context** — Describe what you're building
5. **Items to evaluate** — List the names/concepts to test

Claude then generates realistic panelist personas, runs each evaluation via the Anthropic API, and presents ranked results with per-segment breakdowns.

## Setup

```bash
git clone <this-repo>
cd panel-analysis-skill
cp .env.example .env
# Add your ANTHROPIC_API_KEY to .env
npm install
```

## Usage

### Via Claude Code Skill (Recommended)

Open the project in Claude Code and run:

```
/panel-analysis
```

Claude will guide you through the full setup flow interactively.

### Manual Usage

1. Create `panel-config.json` (see `panel-config.example.json` for the schema)
2. Run the panel:

```bash
npm run panel
```

3. View results in the dashboard:

```bash
npm run dashboard
```

## Configuration Schema

`panel-config.json` drives the entire analysis:

```json
{
  "productContext": "Description of your product...",
  "names": ["Option A", "Option B", "Option C"],
  "criteria": [
    { "key": "snake_case_key", "label": "Display Label" }
  ],
  "archetypes": [
    {
      "id": "segment_id",
      "label": "Segment Name",
      "coreTraits": "Behavioral description...",
      "variants": [
        { "age": 30, "gender": "female", "detail": "Specific background..." }
      ]
    }
  ],
  "settings": {
    "concurrency": 3,
    "delayMs": 500,
    "model": "claude-sonnet-4-20250514"
  }
}
```

## Output

- **CLI**: Colored leaderboard, per-segment breakdowns, sample impressions
- **Dashboard**: Interactive React app with sortable rankings, score bars, and individual panelist feedback
- **JSON**: Full results saved to `results/panel-<timestamp>.json`

## Project Structure

```
.claude/commands/panel-analysis.md  — Skill definition (interactive prompt flow)
config.js                           — Reads panel-config.json, expands archetypes
panel.js                            — Core evaluation engine (API calls)
run.js                              — CLI runner with pretty output
dashboard/                          — React visualization dashboard
panel-config.example.json           — Example configuration
```

## License

MIT
