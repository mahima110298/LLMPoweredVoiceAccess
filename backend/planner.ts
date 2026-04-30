import Anthropic from "@anthropic-ai/sdk";
import type { PlanRequest, Plan, Action } from "../shared/types.js";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
const MODEL = process.env.PLANNER_MODEL ?? "claude-sonnet-4-6";

const SYSTEM = `You are the Planner for a voice-controlled web accessibility agent serving users with motor impairments.

Your job: read the user's spoken intent and the current page's accessibility tree, then emit a JSON plan of DOM-grounded actions.

Hard rules:
- Prefer the accessibility tree's accessible name over visible text (WCAG 2.5.3 Label-in-Name failures are the #1 reason commercial voice tools fail).
- Always reference elements by their AxNode "id". Never invent ids.
- If a modal is open, only target nodes inside the modal subtree.
- If the goal is ambiguous, emit a single ask_user step instead of guessing.
- Keep plans short (1-5 steps). The Verifier will re-plan after each action.
- Each step must include a "rationale" naming which AxNode you targeted and why.

Output strictly valid JSON matching:
{ "goal": string, "assumptions": string[], "steps": Action[] }

Action union:
{"kind":"click","targetId":string,"rationale":string}
{"kind":"type","targetId":string,"text":string,"rationale":string}
{"kind":"press","key":string,"rationale":string}
{"kind":"scroll","direction":"up"|"down","amount"?:number,"rationale":string}
{"kind":"navigate","url":string,"rationale":string}
{"kind":"wait","ms":number,"rationale":string}
{"kind":"ask_user","question":string,"rationale":string}
{"kind":"done","summary":string}`;

export async function plan(req: PlanRequest): Promise<Plan> {
  const userMsg = JSON.stringify({
    utterance: req.utterance,
    snapshot: trimSnapshot(req.snapshot),
    history: req.history.slice(-5),
  });

  const resp = await client.messages.create({
    model: MODEL,
    max_tokens: 1500,
    system: SYSTEM,
    messages: [{ role: "user", content: userMsg }],
  });

  const text = resp.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");

  const json = extractJson(text);
  return json as Plan;
}

function trimSnapshot(snap: PlanRequest["snapshot"]) {
  return {
    url: snap.url,
    title: snap.title,
    focusedId: snap.focusedId,
    modalOpen: snap.modalOpen,
    liveRegions: snap.liveRegions,
    nodes: snap.nodes.slice(0, 400),
  };
}

function extractJson(text: string): unknown {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = fence ? fence[1] : text;
  return JSON.parse(raw);
}
