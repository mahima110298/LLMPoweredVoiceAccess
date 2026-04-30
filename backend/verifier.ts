import Anthropic from "@anthropic-ai/sdk";
import type { Action, AxSnapshot, VerifierVerdict } from "../shared/types.js";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.VERIFIER_MODEL ?? "claude-haiku-4-5-20251001";

interface VerifyInput {
  goal: string;
  attemptedAction: Action;
  before: AxSnapshot;
  after: AxSnapshot;
  screenshotBase64?: string;
}

const SYSTEM = `You verify whether a single web action achieved the user's intent.

Given the goal, the action taken, and before/after accessibility snapshots (and optionally a post-action screenshot), decide:
- "ok": action succeeded; planner should proceed.
- "retry": action failed but recoverable; suggest alternativeTargetId from the new snapshot if visible.
- "ask_user": ambiguous state; supply clarifyingQuestion.
- "abort": unrecoverable (auth wall, captcha, destructive prompt).

Watch specifically for:
- Modal/dialog appeared after click → may need to handle it before continuing.
- Focus did not move → element was likely disabled or selector hit wrong node.
- Live region announced an error → surface it in reason.
- URL changed unexpectedly → could be a redirect or wrong link.

Output strict JSON:
{"status":"ok"|"retry"|"abort"|"ask_user","reason":string,"alternativeTargetId"?:string,"clarifyingQuestion"?:string}`;

export async function verify(input: VerifyInput): Promise<VerifierVerdict> {
  const content: Anthropic.ContentBlockParam[] = [
    {
      type: "text",
      text: JSON.stringify({
        goal: input.goal,
        attemptedAction: input.attemptedAction,
        before: summarize(input.before),
        after: summarize(input.after),
      }),
    },
  ];

  if (input.screenshotBase64) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: "image/png", data: input.screenshotBase64 },
    });
  }

  const resp = await client.messages.create({
    model: MODEL,
    max_tokens: 400,
    system: SYSTEM,
    messages: [{ role: "user", content }],
  });

  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");

  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return JSON.parse(fence ? fence[1] : text) as VerifierVerdict;
}

function summarize(s: AxSnapshot) {
  return {
    url: s.url,
    title: s.title,
    focusedId: s.focusedId,
    modalOpen: s.modalOpen,
    liveRegions: s.liveRegions,
    nodeCount: s.nodes.length,
    nodesPreview: s.nodes.slice(0, 60).map((n) => ({
      id: n.id,
      role: n.role,
      name: n.name,
      state: n.state,
    })),
  };
}
