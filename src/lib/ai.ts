import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/**
 * Claude, used by the AI strategist and the donor simulator. Everything still
 * works without it: when ANTHROPIC_API_KEY isn't set, callers fall back to the
 * built-in rule-based versions. CLAUDE_MODEL can point at a cheaper model
 * (for example claude-haiku-5-5) to lower cost.
 */
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY);
export const aiModel = () => process.env.CLAUDE_MODEL || "claude-opus-5-5";

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ timeout: 55_000, maxRetries: 1 }));

type Turn = { role: "user" | "assistant"; content: string };

/** One call; returns the reply text, or null if the AI isn't configured or the call failed. */
export async function askClaude(opts: {
  system: string;
  messages: Turn[];
  maxTokens?: number;
  effort?: "low" | "medium" | "high";
  schema?: Record<string, unknown>;
}): Promise<string | null> {
  if (!aiEnabled()) return null;
  const model = aiModel();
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
