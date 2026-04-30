# LLMPoweredVoiceAccess

Thesis prototype: an intent-based, LLM-powered voice agent for the open web, evaluated against Dragon NaturallySpeaking, macOS Voice Control, and Windows Voice Access.

## Architecture

Dual-LLM (Planner + Verifier) over a Whisper ASR front-end. DOM actions are grounded in an accessibility-tree-first snapshot to mitigate WCAG 2.5.3 (Label-in-Name) failures.

```
[Mic ─► Whisper] ─► utterance
                    │
                    ▼
   AxSnapshot ─► Planner (Claude Sonnet 4.6) ─► Plan(steps[])
                                     │
                                     ▼
                          Executor (DOM ops) ──┐
                                     │         │
                                     ▼         │
                           AxSnapshot' ────────┘
                                     │
                                     ▼
                  Verifier (Claude Haiku 4.5) ─► {ok, retry, ask, abort}
                                     │
                                     ▼
                              loop or done
```

- **Planner** — `backend/planner.ts`. Claude Sonnet 4.6. Strong tool-use + structured output for DOM-grounded action emission.
- **Verifier** — `backend/verifier.ts`. Claude Haiku 4.5. Cheap, fast post-action state check; vision-capable for screenshot fallback.
- **ASR** — `backend/asr.ts`. Whisper. Multilingual coverage for RQ5.
- **Snapshot** — `extension/ax-snapshot.ts`. Walks the DOM, prefers `aria-labelledby` → `aria-label` → `<label>` → `placeholder` → text content (the WCAG 2.5.3 fix).
- **Executor** — `extension/executor.ts`. Plain DOM actions; element handles are looked up by AxNode id, never by text re-search.

## Setup

```sh
npm i
cp .env.example .env   # add ANTHROPIC_API_KEY and OPENAI_API_KEY
npm run dev            # backend on :8787
npm run build:extension
# Then load extension/dist as an unpacked extension in chrome://extensions
```

## Evaluation

- Task taxonomy: `evaluation/tasks.json` (3 tiers × 3 sample tasks; expand to ~30–40 for thesis).
- Metrics schema: `evaluation/metrics-schema.json`.
- Trial logger: `evaluation/log-trial.ts`.

## Pinned model versions (record in methods)

- Planner: `claude-sonnet-4-6` (snapshot date noted at run-time)
- Verifier: `claude-haiku-4-5-20251001`
- ASR: `whisper-1`

## Scope

Researcher self-evaluation only. Findings are technical-feasibility evidence, not a generalizable accessibility claim. A future IRB-approved study with motor-impaired participants is required for the substantive RQs.
