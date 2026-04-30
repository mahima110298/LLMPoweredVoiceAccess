export interface AxNode {
  id: string;
  role: string;
  name: string;
  value?: string;
  description?: string;
  state?: { focused?: boolean; disabled?: boolean; expanded?: boolean; checked?: boolean };
  bbox?: { x: number; y: number; w: number; h: number };
  children?: string[];
}

export interface AxSnapshot {
  url: string;
  title: string;
  nodes: AxNode[];
  focusedId?: string;
  modalOpen?: boolean;
  liveRegions?: string[];
}

export type Action =
  | { kind: "click"; targetId: string; rationale: string }
  | { kind: "type"; targetId: string; text: string; rationale: string }
  | { kind: "press"; key: string; rationale: string }
  | { kind: "scroll"; direction: "up" | "down"; amount?: number; rationale: string }
  | { kind: "navigate"; url: string; rationale: string }
  | { kind: "wait"; ms: number; rationale: string }
  | { kind: "ask_user"; question: string; rationale: string }
  | { kind: "done"; summary: string };

export interface Plan {
  goal: string;
  steps: Action[];
  assumptions: string[];
}

export interface VerifierVerdict {
  status: "ok" | "retry" | "abort" | "ask_user";
  reason: string;
  alternativeTargetId?: string;
  clarifyingQuestion?: string;
}

export interface PlanRequest {
  utterance: string;
  snapshot: AxSnapshot;
  history: { action: Action; verdict?: VerifierVerdict }[];
}
