export {};
const BACKEND = "http://localhost:8787";

const micBtn = document.getElementById("mic") as HTMLButtonElement;
const statusEl = document.getElementById("status") as HTMLDivElement;
const logEl = document.getElementById("log") as HTMLDivElement;

let recorder: MediaRecorder | null = null;
let chunks: Blob[] = [];
let recording = false;

function log(line: string) {
  logEl.textContent += line + "\n";
  logEl.scrollTop = logEl.scrollHeight;
}

function setStatus(s: string) {
  statusEl.textContent = s;
}

async function checkBackend(): Promise<boolean> {
  try {
    const r = await fetch(`${BACKEND}/health`);
    return r.ok;
  } catch {
    return false;
  }
}

async function startRecording() {
  try {
    if (!(await checkBackend())) {
      setStatus("Backend not reachable on :8787. Run `npm run dev` in a terminal.");
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
    chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    recorder.start();
    recording = true;
    micBtn.classList.add("recording");
    micBtn.textContent = "Click to stop";
    setStatus("Listening... click again to stop.");
  } catch (err) {
    setStatus(`Mic error: ${(err as Error).message}. Open permissions.html to grant.`);
    log(`mic error: ${(err as Error).message}`);
  }
}

async function stopRecording() {
  if (!recorder || !recording) return;
  recording = false;
  await new Promise<void>((res) => {
    recorder!.onstop = () => res();
    recorder!.stop();
  });
  recorder.stream.getTracks().forEach((t) => t.stop());
  micBtn.classList.remove("recording");
  micBtn.textContent = "Click to speak";

  const blob = new Blob(chunks, { type: "audio/webm" });
  setStatus("Transcribing...");
  try {
    const fd = new FormData();
    fd.append("audio", blob, "speech.webm");
    const asrRes = await fetch(`${BACKEND}/asr`, { method: "POST", body: fd });
    if (!asrRes.ok) throw new Error(`ASR ${asrRes.status}: ${await asrRes.text()}`);
    const { text } = await asrRes.json();
    log(`> ${text}`);

    setStatus("Sending to active tab...");
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      setStatus("No active tab.");
      return;
    }
    if (!tab.url || !/^https?:/.test(tab.url)) {
      setStatus(`Open a regular http(s) page first. Current: ${tab.url ?? "?"}`);
      return;
    }
    try {
      await chrome.tabs.sendMessage(tab.id, { kind: "RUN_INTENT", utterance: text });
    } catch {
      log("content script not present, injecting...");
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
      await new Promise((r) => setTimeout(r, 200));
      await chrome.tabs.sendMessage(tab.id, { kind: "RUN_INTENT", utterance: text });
    }
    setStatus("Executing on page...");
  } catch (err) {
    setStatus(`Error: ${(err as Error).message}`);
    log(`error: ${(err as Error).message}`);
  }
}

micBtn.addEventListener("click", () => {
  if (recording) stopRecording();
  else startRecording();
});

micBtn.textContent = "Click to speak";

chrome.runtime.onMessage.addListener((msg) => {
  if (msg.kind === "AGENT_LOG") log(msg.line);
  if (msg.kind === "AGENT_DONE") setStatus(msg.summary);
});
