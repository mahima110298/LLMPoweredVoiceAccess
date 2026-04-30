import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";
import { plan } from "./planner.js";
import { verify } from "./verifier.js";
import { transcribe } from "./asr.js";
import type { PlanRequest } from "../shared/types.js";

const app = express();
app.use(cors());
app.use(express.json({ limit: "10mb" }));

const upload = multer({ storage: multer.memoryStorage() });

app.post("/asr", upload.single("audio"), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: "no audio" });
  const text = await transcribe(req.file.buffer, req.file.mimetype);
  res.json({ text });
});

app.post("/plan", async (req, res) => {
  const body = req.body as PlanRequest;
  const result = await plan(body);
  res.json(result);
});

app.post("/verify", async (req, res) => {
  const verdict = await verify(req.body);
  res.json(verdict);
});

app.get("/health", (_req, res) => res.json({ ok: true }));

const port = Number(process.env.PORT ?? 8787);
app.listen(port, () => console.log(`voice-access backend on :${port}`));
