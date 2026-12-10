
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = process.env.PORT || 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// AI models
const MODELS = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite"
];

let aiClient = null;

// Render proxy
app.set("trust proxy", 1);

// Security
app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json({
  limit: "20kb"
}));

app.use(express.static(
  path.join(__dirname, "public")
));

// Rate limiting
app.use("/api", rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false
}));

// Gemini client
function getAI() {
  const key = process.env.GEMINI_API_KEY?.trim();

  if (!key) {
    throw new Error("GEMINI_API_KEY_MISSING");
  }

  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey: key
    });
  }

  return aiClient;
}

// Detect temporary Gemini errors
function isTemporaryError(error) {
  const status = Number(
    error.status || error.statusCode ||
    error.response?.status
  );

  const message = String(error.message || "");

  return (
    [429, 500, 502, 503, 504].includes(status) ||
    /UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|temporarily unavailable/i.test(message)
  );
}

// Automatic primary + backup model
async function generateAI(prompt) {
  const client = getAI();
  let lastError;

  for (const model of MODELS) {
    try {
      console.log("Trying Gemini model:", model);

      const response = await client.models.generateContent({
        model,
        contents: prompt
      });

      const reply = response.text;

      if (!reply || !reply.trim()) {
        throw new Error("EMPTY_AI_RESPONSE");
      }

      console.log("AI response successful:", model);

      return {
        reply: reply.trim(),
        model
      };

    } catch (error) {
      lastError = error;

      console.error("Model failed:", model);
      console.error("Error:", error.message);
      console.error("Status:", error.status);

      // Try backup only for temporary errors
      if (!isTemporaryError(error)) {
        throw error;
      }

      console.log("Switching to backup model...");
    }
  }

  throw lastError;
}

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    app: "Fasal Mitra Pro",
    primaryModel: MODELS[0],
    backupModel: MODELS[1]
  });
});

// Farming AI endpoint
app.post("/api/chat", async (req, res) => {
  try {
    const {
      message,
      language = "Hindi"
    } = req.body || {};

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

    const prompt = `
You are Fasal Mitra Pro, an agricultural
assistant for Indian farmers.

LANGUAGE: ${language}

INSTRUCTIONS:
1. Always answer in the requested language.
2. Support Hindi, English, Kannada and other
   languages supported by the model.
3. Understand the crop and farmer's problem.
4. Give clear and practical farming guidance.
5. Explain possible causes of crop problems.
6. Suggest safe prevention and management.
7. Never invent pesticide or fertilizer dosages.
8. Never present an uncertain diagnosis as fact.
9. Ask for missing information when necessary.
10. Use simple language farmers can understand.
11. Do not invent government schemes or prices.
12. Recommend local agricultural expert inspection
    when the problem needs physical diagnosis.

FARMER QUESTION:
${message.trim()}
`;

    const result = await generateAI(prompt);

    return res.json({
      success: true,
      reply: result.reply,
      language,
      model: result.model
    });

  } catch (error) {
    console.error("FASAL MITRA FINAL ERROR:", {
      message: error.message,
      status: error.status,
      code: error.code
    });

    if (error.message === "GEMINI_API_KEY_MISSING") {
      return res.status(503).json({
        error: "Gemini API key is missing."
      });
    }

    const status = Number(error.status || error.statusCode);

    if (status === 401 || status === 403) {
      return res.status(502).json({
        error: "Gemini API authentication failed."
      });
    }

    if (status === 429) {
      return res.status(429).json({
        error: "Both AI models are busy. Please try again later."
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
  console.log("--------------------------------");
  console.log("FASAL MITRA PRO STARTED");
  console.log("PORT:", PORT);
  console.log("PRIMARY MODEL:", MODELS[0]);
  console.log("BACKUP MODEL:", MODELS[1]);
  console.log(
    "API KEY:",
    process.env.GEMINI_API_KEY ? "CONFIGURED" : "MISSING"
  );
  console.log("--------------------------------");
});
