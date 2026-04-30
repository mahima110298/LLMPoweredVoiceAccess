import { snapshot } from "./ax-snapshot";
import { execute, waitForSettle } from "./executor";
import type { Action, Plan, VerifierVerdict } from "../shared/types";

const MAX_STEPS = 20;
const STORAGE_KEY = "lva_active_intent";

interface ActiveIntent {
  utterance: string;
  history: { action: Action; verdict?: VerifierVerdict }[];
  stepsTaken: number;
}

let overlay: HTMLDivElement | null = null;

function ensureOverlay(): HTMLDivElement {
  if (overlay && document.body.contains(overlay)) return overlay;
  overlay = document.createElement("div");
  overlay.id = "lva-overlay";
  overlay.setAttribute("aria-hidden", "true");
  overlay.style.cssText = [
    "position:fixed", "top:12px", "right:12px", "z-index:2147483647",
    "background:rgba(26,115,232,0.96)", "color:white",
    "padding:10px 14px", "border-radius:10px", "font:13px system-ui",
    "max-width:340px", "box-shadow:0 4px 14px rgba(0,0,0,0.25)",
    "pointer-events:auto",
  ].join(";");
  overlay.innerHTML = `
    <div style="display:flex;align-items:center;gap:8px">
      <div id="lva-spinner" style="width:10px;height:10px;border-radius:50%;background:#fff;animation:lva-pulse 1s infinite"></div>
      <strong>Voice Access</strong>
      <button id="lva-stop" style="margin-left:auto;background:rgba(255,255,255,0.2);border:0;color:#fff;padding:3px 9px;border-radius:5px;cursor:pointer;font:12px system-ui">Stop</button>
    </div>
    <div id="lva-status" style="margin-top:6px;font-size:12px;opacity:0.95"></div>
    <div id="lva-log" style="margin-top:6px;max-height:140px;overflow:auto;font-family:ui-monospace,monospace;font-size:11px;opacity:0.9;white-space:pre-wrap"></div>
  `;
  const style = document.createElement("style");
  style.id = "lva-overlay-style";
  style.textContent = `@keyframes lva-pulse{0%,100%{opacity:1}50%{opacity:0.3}}`;
  document.head.appendChild(style);
  document.body.appendChild(overlay);
  overlay.querySelector<HTMLButtonElement>("#lva-stop")!.addEventListener("click", () => stopIntent());
  return overlay;
}

function setStatus(s: string) {
  ensureOverlay();
  (overlay!.querySelector("#lva-status") as HTMLDivElement).textContent = s;
}

function appendLog(line: string) {
  ensureOverlay();
  const el = overlay!.querySelector("#lva-log") as HTMLDivElement;
  el.textContent += line + "\n";
  el.scrollTop = el.scrollHeight;
  chrome.runtime.sendMessage({ kind: "AGENT_LOG", line });
}

function dismissOverlay(finalMsg: string, ok: boolean) {
  if (!overlay) return;
  const spinner = overlay.querySelector<HTMLDivElement>("#lva-spinner");
  if (spinner) {
    spinner.style.animation = "none";
    spinner.style.background = ok ? "#34d399" : "#f87171";
  }
  setStatus(finalMsg);
  chrome.runtime.sendMessage({ kind: "AGENT_DONE", summary: finalMsg });
  setTimeout(() => {
    overlay?.remove();
    overlay = null;
  }, 5000);
}

async function saveIntent(i: ActiveIntent) {
  await chrome.storage.session.set({ [STORAGE_KEY]: i });
}
async function loadIntent(): Promise<ActiveIntent | null> {
  const r = await chrome.storage.session.get(STORAGE_KEY);
  return (r[STORAGE_KEY] as ActiveIntent | undefined) ?? null;
}
async function clearIntent() {
  await chrome.storage.session.remove(STORAGE_KEY);
}
async function stopIntent() {
  await clearIntent();
  dismissOverlay("Stopped by user.", false);
}

function send(kind: string, payload: unknown): Promise<unknown> {
  return new Promise((res) => chrome.runtime.sendMessage({ kind, payload }, res));
}

async function runIntent(utterance?: string) {
  let intent: ActiveIntent | null = utterance
    ? { utterance, history: [], stepsTaken: 0 }
    : await loadIntent();
  if (!intent) return;

  ensureOverlay();
  setStatus(`Goal: ${intent.utterance}`);
  await saveIntent(intent);

  while (intent.stepsTaken < MAX_STEPS) {
    const before = snapshot();
    let plan: Plan;
    try {
      plan = (await send("PLAN", {
        utterance: intent.utterance,
        snapshot: before,
        history: intent.history,
      })) as Plan;
    } catch (err) {
      dismissOverlay(`Planner error: ${(err as Error).message}`, false);
      await clearIntent();
      return;
    }

    if (!plan?.steps?.length) {
      dismissOverlay("Planner returned no steps.", false);
      await clearIntent();
      return;
    }
    const step = plan.steps[0];
    appendLog(`→ ${step.kind}${"targetId" in step ? ` ${step.targetId}` : ""}${"text" in step ? ` "${step.text}"` : ""}`);

    if (step.kind === "done") {
      await clearIntent();
      dismissOverlay(`✓ ${step.summary}`, true);
      return;
    }
    if (step.kind === "ask_user") {
      await clearIntent();
      dismissOverlay(`Ask: ${step.question}`, false);
      return;
    }

    const result = await execute(step);
    await waitForSettle();

    intent.history.push({ action: step });
    intent.stepsTaken++;
    await saveIntent(intent);

    if (step.kind === "navigate") return;

    const after = snapshot();
    if (after.url !== before.url) return;

    if (!result.ok) {
      const last = intent.history.at(-1)!;
      last.verdict = { status: "retry", reason: result.reason ?? "exec_failed" };
      await saveIntent(intent);
      appendLog(`✗ ${result.reason}`);
      continue;
    }

    let verdict: VerifierVerdict;
    try {
      verdict = (await send("VERIFY", {
        goal: plan.goal,
        attemptedAction: step,
        before,
        after,
      })) as VerifierVerdict;
    } catch (err) {
      appendLog(`verifier error: ${(err as Error).message}`);
      continue;
    }
    appendLog(`✓ ${verdict.status}: ${verdict.reason}`);
    intent.history.at(-1)!.verdict = verdict;
    await saveIntent(intent);

    if (verdict.status === "abort") {
      await clearIntent();
      dismissOverlay(`Aborted: ${verdict.reason}`, false);
      return;
    }
    if (verdict.status === "ask_user") {
      await clearIntent();
      dismissOverlay(`Ask: ${verdict.clarifyingQuestion}`, false);
      return;
    }
  }

  await clearIntent();
  dismissOverlay(`Stopped after ${MAX_STEPS} steps.`, false);
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.kind === "RUN_INTENT") runIntent(msg.utterance);
  if (msg.kind === "STOP_INTENT") stopIntent();
});

loadIntent().then((i) => {
  if (i) {
    appendLog(`Resuming: ${i.utterance}`);
    runIntent();
  }
});
