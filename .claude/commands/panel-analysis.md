---
description: Run an AI-powered consumer research panel analysis with simulated focus groups
---

You are running the **Panel Analysis** skill. This tool simulates a consumer research focus group using AI-generated panelists to evaluate product names, concepts, or messaging across diverse customer segments.

## REQUIRED: Interactive Setup Flow

**You MUST complete this setup flow before running any analysis. Do NOT skip any step. Ask each question and wait for the user's response before proceeding.**

### Step 1: Target Customer Profiles

Ask the user:

> **What are your target customer profiles/segments?**
>
> For each profile, I need:
> - A label (e.g., "Busy Parent", "Health-Focused Millennial", "Enterprise IT Manager")
> - A brief description of their core traits, behaviors, and relationship with your product category
>
> I recommend 3-5 segments for the best balance of breadth and depth. Minimum 2.

Wait for the user's response. Help them refine if needed.

### Step 2: Respondents Per Profile

Ask the user:

> **How many respondents do you want per customer profile?**
>
> - **5** — Quick directional read (fast, lower cost)
> - **10** — Recommended for statistical relevance (default)
> - **15-20** — Deep analysis with high confidence
>
> Each respondent is a unique persona with distinct demographics and background within the segment.

Wait for the user's response. Default to 10 if they don't have a preference.

### Step 3: Evaluation Dimensions

Ask the user:

> **Are there specific questions or dimensions you want analyzed?**
>
> Each item is evaluated and scored on a 1-10 scale. Examples by product type:
>
> **For product/brand names:** Emotional Warmth, Trust/Dependability, 24-Hour Recall, Intent to Download, Relevance, Uniqueness, Conversation Test, Modern Appeal
>
> **For product concepts:** Clarity, Appeal, Differentiation, Purchase Intent, Value Perception, Credibility
>
> **For messaging/taglines:** Memorability, Emotional Impact, Clarity, Brand Fit, Persuasiveness
>
> You can use these suggestions, customize them, or define your own. I recommend 5-8 dimensions.

Wait for the user's response. If they say "use defaults" or similar, choose appropriate defaults based on what they're testing.

### Step 4: Product Context

Ask the user:

> **Describe your product or concept in 2-3 sentences.**
>
> What is it? What are its core benefits? What category does it compete in?
> This context helps panelists give authentic, grounded reactions.

Wait for the user's response.

### Step 5: Items to Evaluate

Ask the user:

> **What specific names, concepts, or messages do you want to test?**
>
> List all the items you want evaluated. Minimum 2, I recommend 4-8 for meaningful comparison.

Wait for the user's response.

## Config Generation

After collecting all inputs, generate the `panel-config.json` file in the project root with this exact structure:

```json
{
  "productContext": "<user's product description>",
  "names": ["<item1>", "<item2>", "..."],
  "criteria": [
    { "key": "<snake_case_key>", "label": "<Display Label>" }
  ],
  "archetypes": [
    {
      "id": "<snake_case_id>",
      "label": "<Display Label>",
      "coreTraits": "<detailed behavioral/psychographic description>",
      "variants": [
        { "age": <number>, "gender": "<male|female|non-binary>", "detail": "<specific background, job, life situation>" }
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

**Important rules for generating archetypes:**
- Each variant must be a distinct, realistic person with specific age, background, occupation, and life details
- Vary demographics meaningfully within each segment (age range, gender mix, socioeconomic diversity)
- The `coreTraits` field should describe how this segment thinks about, evaluates, and uses products in the relevant category
- Make variant `detail` fields specific enough that the AI can roleplay authentically (not generic descriptions)

## Running the Analysis

After writing `panel-config.json`:

1. Confirm the config looks correct with the user — show a summary of segments, respondent count, criteria, and items to evaluate
2. Check that `node_modules` exists; if not, run `npm install`
3. Run the panel: `node run.js`
4. After completion, copy the latest results file to `dashboard/public/results.json`
5. Offer to launch the dashboard: `npm run dashboard`

## Error Handling

- If `ANTHROPIC_API_KEY` is not set, tell the user to create a `.env` file with their key
- If the panel fails partway through, the partial results are still saved — inform the user
