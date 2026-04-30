export {};
const out = document.getElementById("out") as HTMLDivElement;

document.getElementById("grant")!.addEventListener("click", async () => {
  out.textContent = "Requesting...";
  out.className = "";
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    out.textContent = "✓ Microphone granted. You can close this tab and use the toolbar popup.";
    out.className = "ok";
  } catch (err) {
    out.textContent = `✗ ${(err as Error).message}`;
    out.className = "err";
  }
});
