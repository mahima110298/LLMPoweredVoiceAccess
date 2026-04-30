export {};
const BACKEND = "http://localhost:8787";

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.kind === "PLAN") {
    fetch(`${BACKEND}/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(msg.payload),
    })
      .then((r) => r.json())
      .then(sendResponse);
    return true;
  }
  if (msg.kind === "VERIFY") {
    fetch(`${BACKEND}/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(msg.payload),
    })
      .then((r) => r.json())
      .then(sendResponse);
    return true;
  }
});
