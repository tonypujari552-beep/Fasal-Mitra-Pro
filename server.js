
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = process.env.PORT || 3000;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Render proxy configuration
app.set("trust proxy", 1);

// Security
app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json({ limit: "20kb" }));

app.use(express.static(
  path.join(__dirname, "public")
));

// Rate limiting
const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

app.use("/api", limiter);

// Gemini configuration
const GEMINI_MODEL = "gemini-3.8-flash";

let ai = null;

function getAI() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing");
  }

  if (!ai) {
    ai = new GoogleGenAI({
      apiKey: apiKey
    });
  }

  return ai;
}

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    app: "Fasal Mitra Pro",
    model: GEMINI_MODEL
  });
});

// AI chat
app.post("/api/chat", async (req, res) => {
  try {
    const { message, language = "Hindi" } = req.body || {};

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 5000
    ) {
      return res.status(400).json({
        error: "Please enter a valid farming question."
      });
    }

    if (
      typeof language !== "string" ||
      language.length > 50
    ) {
      return res.status(400).json({
        error: "Invalid language."
      });
    }

    const client = getAI();

    const prompt = `
You are Fasal Mitra Pro, an intelligent agricultural
assistant designed to help Indian farmers.

IMPORTANT INSTRUCTIONS:

1. Always answer in ${language}.
2. Understand the farmer's question before answering.
3. Give simple, practical and clear farming guidance.
4. Use locally understandable agricultural terminology.
5. Explain possible causes of crop problems.
6. Suggest safe and practical preventive measures.
7. Never invent pesticide or fertilizer dosages.
8. Do not claim certainty when a diagnosis is uncertain.
9. Ask for crop details or photos when necessary.
10. Keep answers easy for farmers to understand.

Farmer's question:
${message.trim()}
`;

    const response = await client.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt
    });

    const reply = response.text;

    if (!reply || !reply.trim()) {
      throw new Error("Gemini returned an empty response");
    }

    return res.json({
      success: true,
      reply: reply.trim(),
      language: language,
      model: GEMINI_MODEL
    });

  } catch (error) {
    // Detailed server-side debugging
    console.error("========== GEMINI ERROR ==========");
    console.error("Message:", error.message);
    console.error("Status:", error.status || "Unknown");
    console.error("Code:", error.code || "Unknown");
    console.error("===================================");

    const status = Number(error.status || error.statusCode);

    if (error.message?.includes("GEMINI_API_KEY is missing")) {
      return res.status(503).json({
        error: "Gemini API key is not configured."
      });
    }

    if (status === 429) {
      return res.status(429).json({
        error: "AI request limit reached. Please try again later."
      });
    }

    if (status === 503 || status === 504) {
      return res.status(503).json({
        error: "AI service is temporarily busy. Please try again."
      });
    }

    return res.status(502).json({
      error: "AI service temporarily unavailable."
    });
  }
});

// Frontend
app.get("*", (req, res) => {
  res.sendFile(
    path.join(__dirname, "public", "index.html")
  );
});

// Start server
app.listen(PORT, () => {
  console.log("================================");
  console.log("Fasal Mitra Pro is running");
  console.log("Port:", PORT);
  console.log("Gemini Model:", GEMINI_MODEL);
  console.log("================================");
});

