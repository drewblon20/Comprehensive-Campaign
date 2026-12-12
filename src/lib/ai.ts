import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/**
 * Claude, used by the AI strategist and the donor simulator. Everything still
 * works without it: when ANTHROPIC_API_KEY isn't set, callers fall back to the
 * built-in rule-based versions.
 *
 * Two tiers keep cost low: "fast" (Haiku) for role-play replies and small
 * jobs, "smart" (Sonnet) where judgment is the product - debriefs, research,
 * the campaign brief, new scenarios. CLAUDE_FAST_MODEL / CLAUDE_SMART_MODEL
 * override either one.
 */
export type AiTier = "fast" | "smart";
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const aiModel = (tier: AiTier) =>
  tier === "smart" ? process.env.CLAUDE_SMART_MODEL || "claude-sonnet-5-5" : process.env.CLAUDE_FAST_MODEL || "claude-haiku-5-5";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 55_000, maxRetries: 1 }));

type Turn = { role: "user" | "assistant"; content: string };

/** One call; returns the reply text, or null if the AI isn't configured or the call failed. */
export async function askClaude(opts: {
  tier: AiTier;
  system: string;
  messages: Turn[];
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  schema?: Record<string, unknown>;
}): Promise<string | null> {
  if (!aiEnabled()) return null;
  const model = aiModel(opts.tier);
  const fallback = /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5)/.test(model);
  try {
    const res = await getClient().beta.messages.create({
      model,
      max_tokens: opts.maxTokens ?? 2000,
      system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
      messages: opts.messages,
      output_config: { effort: opts.effort ?? "low", ...(opts.schema ? { format: { type: "json_schema", schema: opts.schema } } : {}) },
      ...(fallback ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    });
    if (res.stop_reason === "refusal") return null;
    const text = res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("").trim();
    return text || null;
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.error(`Claude API error ${e.status}: ${e.message}`);
    else console.error("Claude call failed", e);
    return null;
  }
}

export type WebFinding = { text: string; sources: { title: string; url: string }[] };

/**
 * One research request with Claude's web search tool. Returns the final text
 * and every page it read or cited, or null if AI is off or the call failed.
 * Server-side searches can pause a long turn; we resume up to twice.
 */
export async function researchWeb(opts: { system: string; prompt: string; maxSearches?: number; maxTokens?: number }): Promise<WebFinding | null> {
  if (!aiEnabled()) return null;
  const model = aiModel("smart");
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: opts.prompt }];
  const sources = new Map<string, string>();
  let text = "";
  try {
    for (let round = 0; round < 3; round++) {
      const res = await getClient().beta.messages.create({
        model,
        max_tokens: opts.maxTokens ?? 4000,
        system: opts.system,
        messages,
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: opts.maxSearches ?? 5 }],
        output_config: { effort: "low" },
      });
      if (res.stop_reason === "refusal") return null;
      for (const b of res.content) {
        if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
          for (const r of b.content) if (r.type === "web_search_result" && /^https:\/\//.test(r.url)) sources.set(r.url, r.title || r.url);
        }
        if (b.type === "text") text += b.text;
      }
      if (res.stop_reason !== "pause_turn") break;
      messages.push({ role: "assistant", content: res.content });
    }
  } catch (e) {
    if (e instanceof Anthropic.APIError) console.error(`Claude API error ${e.status}: ${e.message}`);
    else console.error("Claude research call failed", e);
    return null;
  }
  return { text: text.trim(), sources: [...sources].map(([url, title]) => ({ url, title })) };
}

/** The last JSON object in a model reply (inside a ```json fence or bare). */
export function lastJson(text: string): unknown {
  const fence = [...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/g)].map((m) => m[1]).at(-1);
  const raw = fence ?? text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  try { return JSON.parse(raw); } catch { return null; }
}
