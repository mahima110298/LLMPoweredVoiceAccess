import { writeFileSync, mkdirSync, existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

interface Trial {
  trial_id: string;
  task_id: string;
  system: "llm_prototype" | "dragon" | "macos_voice_control" | "windows_voice_access";
  tier: "single_action" | "multi_action" | "planning";
  started_at: string;
  ended_at: string;
  success: boolean;
  completion_time_ms?: number;
  commands_issued?: number;
  recovery_attempts?: number;
  fallback_to_mousegrid?: boolean;
  failure_mode?: string;
  language?: string;
  notes?: string;
}

const LOG_DIR = "evaluation/runs";
const LOG_FILE = join(LOG_DIR, "trials.jsonl");

export function logTrial(t: Trial) {
  mkdirSync(LOG_DIR, { recursive: true });
  const line = JSON.stringify(t) + "\n";
  if (!existsSync(LOG_FILE)) writeFileSync(LOG_FILE, "");
  writeFileSync(LOG_FILE, readFileSync(LOG_FILE, "utf8") + line);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, , task_id, system, tier, success] = process.argv;
  if (!task_id) {
    console.error("usage: tsx evaluation/log-trial.ts <task_id> <system> <tier> <success>");
    process.exit(1);
  }
  logTrial({
    trial_id: `${Date.now()}`,
    task_id,
    system: system as Trial["system"],
    tier: tier as Trial["tier"],
    success: success === "true",
    started_at: new Date().toISOString(),
    ended_at: new Date().toISOString(),
  });
  console.log("logged");
}
