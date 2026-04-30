import type { AxNode, AxSnapshot } from "../shared/types";

const INTERACTIVE_ROLES = new Set([
  "button", "link", "textbox", "checkbox", "radio", "combobox", "listbox",
  "menuitem", "tab", "switch", "searchbox", "slider", "spinbutton",
]);

const TEXT_ROLES = new Set(["heading", "label", "status", "alert"]);

let nodeCounter = 0;
const elementToId = new WeakMap<Element, string>();
export const idToElement = new Map<string, Element>();

function getId(el: Element): string {
  let id = elementToId.get(el);
  if (!id) {
    id = `ax-${++nodeCounter}`;
    elementToId.set(el, id);
    idToElement.set(id, el);
  }
  return id;
}

function accessibleName(el: Element): string {
  const aria = el.getAttribute("aria-labelledby");
  if (aria) {
    const labelEl = aria.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ").trim();
    if (labelEl) return labelEl;
  }
  const label = el.getAttribute("aria-label");
  if (label) return label.trim();

  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    if (el.labels && el.labels.length) return Array.from(el.labels).map((l) => l.textContent ?? "").join(" ").trim();
    if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.placeholder) return el.placeholder;
    if (el.name) return el.name;
  }

  if (el instanceof HTMLImageElement && el.alt) return el.alt;

  const title = el.getAttribute("title");
  if (title) return title;

  return (el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
}

function inferRole(el: Element): string {
  const explicit = el.getAttribute("role");
  if (explicit) return explicit;
  const tag = el.tagName.toLowerCase();
  if (tag === "a" && el.hasAttribute("href")) return "link";
  if (tag === "button") return "button";
  if (tag === "input") {
    const t = (el as HTMLInputElement).type;
    if (t === "checkbox") return "checkbox";
    if (t === "radio") return "radio";
    if (t === "submit" || t === "button") return "button";
    if (t === "search") return "searchbox";
    return "textbox";
  }
  if (tag === "textarea") return "textbox";
  if (tag === "select") return "combobox";
  if (/^h[1-6]$/.test(tag)) return "heading";
  if (tag === "label") return "label";
  return "";
}

function isVisible(el: Element): boolean {
  const rect = (el as HTMLElement).getBoundingClientRect?.();
  if (!rect || rect.width === 0 || rect.height === 0) return false;
  const style = getComputedStyle(el as HTMLElement);
  if (style.visibility === "hidden" || style.display === "none" || Number(style.opacity) < 0.05) return false;
  return true;
}

function nodeState(el: Element) {
  const out: AxNode["state"] = {};
  if (document.activeElement === el) out.focused = true;
  if ((el as HTMLInputElement).disabled) out.disabled = true;
  if (el.getAttribute("aria-expanded") === "true") out.expanded = true;
  if (el.getAttribute("aria-checked") === "true" || (el as HTMLInputElement).checked) out.checked = true;
  return Object.keys(out).length ? out : undefined;
}

function detectModal(): Element | null {
  const candidates = document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], dialog[open]');
  for (const c of candidates) if (isVisible(c)) return c;
  return null;
}

export function snapshot(): AxSnapshot {
  nodeCounter = 0;
  idToElement.clear();

  const modal = detectModal();
  const root: Element = modal ?? document.body;

  const nodes: AxNode[] = [];
  const liveRegions: string[] = [];
  let focusedId: string | undefined;

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (node) => {
      const el = node as Element;
      if (el.closest("#lva-overlay")) return NodeFilter.FILTER_REJECT;
      if (!isVisible(el)) return NodeFilter.FILTER_REJECT;
      const role = inferRole(el);
      const live = el.getAttribute("aria-live");
      if (live && live !== "off") {
        const text = (el.textContent ?? "").trim();
        if (text) liveRegions.push(text.slice(0, 200));
      }
      if (INTERACTIVE_ROLES.has(role) || TEXT_ROLES.has(role)) return NodeFilter.FILTER_ACCEPT;
      return NodeFilter.FILTER_SKIP;
    },
  });

  let cur: Node | null = walker.currentNode === root ? walker.nextNode() : walker.currentNode;
  while (cur) {
    const el = cur as Element;
    const role = inferRole(el);
    const id = getId(el);
    const rect = (el as HTMLElement).getBoundingClientRect();
    const node: AxNode = {
      id,
      role,
      name: accessibleName(el),
      state: nodeState(el),
      bbox: { x: Math.round(rect.x), y: Math.round(rect.y), w: Math.round(rect.width), h: Math.round(rect.height) },
    };
    if (node.state?.focused) focusedId = id;
    nodes.push(node);
    cur = walker.nextNode();
  }

  return {
    url: location.href,
    title: document.title,
    nodes,
    focusedId,
    modalOpen: !!modal,
    liveRegions: liveRegions.slice(-5),
  };
}
