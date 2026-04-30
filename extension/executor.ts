import type { Action } from "../shared/types";
import { idToElement } from "./ax-snapshot";

export async function execute(action: Action): Promise<{ ok: boolean; reason?: string }> {
  switch (action.kind) {
    case "click": {
      const el = idToElement.get(action.targetId);
      if (!el) return { ok: false, reason: "element_not_found" };
      (el as HTMLElement).scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
      (el as HTMLElement).click();
      return { ok: true };
    }
    case "type": {
      const el = idToElement.get(action.targetId) as HTMLInputElement | HTMLTextAreaElement | undefined;
      if (!el) return { ok: false, reason: "element_not_found" };
      el.focus();
      const setter = Object.getOwnPropertyDescriptor(
        el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(el, action.text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      return { ok: true };
    }
    case "press": {
      const target = (document.activeElement ?? document.body) as HTMLElement;
      target.dispatchEvent(new KeyboardEvent("keydown", { key: action.key, bubbles: true }));
      target.dispatchEvent(new KeyboardEvent("keyup", { key: action.key, bubbles: true }));
      return { ok: true };
    }
    case "scroll": {
      const dy = (action.amount ?? 600) * (action.direction === "up" ? -1 : 1);
      window.scrollBy({ top: dy, behavior: "instant" as ScrollBehavior });
      return { ok: true };
    }
    case "navigate": {
      location.href = action.url;
      return { ok: true };
    }
    case "wait": {
      await new Promise((r) => setTimeout(r, action.ms));
      return { ok: true };
    }
    default:
      return { ok: true };
  }
}

export async function waitForSettle(ms = 600) {
  await new Promise((r) => setTimeout(r, ms));
}
