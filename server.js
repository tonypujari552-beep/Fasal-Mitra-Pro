
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = process.env.PORT || 3000;
const __dirname = path.dirname(fileURLToPath(import.meta.url));

const MODEL = "gemini-3.8-flash";

// Render configuration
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
app.use("/api", rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false
}));

// Gemini client
let aiClient;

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

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "online",
    app: "Fasal Mitra Pro",
    model: MODEL
  });
});

// Farming AI
app.post("/api/chat", async (req, res) => {
  try {
    const { message, language = "Hindi" } = req.body || {};

    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.length > 5000
    ) {
      return res.status(400).json({
        error: "Please enter a valid question."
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

    const ai = getAI();

    const prompt = `
You are Fasal Mitra Pro, an agricultural
assistant for Indian farmers.

LANGUAGE: ${language}

Instructions:
- Always answer in the requested language.
- Support Hindi, English, Kannada and other
  languages supported by the model.
- Understand the crop and farming problem.
- Give clear and practical farming guidance.
- Explain possible causes of crop problems.
- Suggest safe prevention methods.
- Never invent pesticide or fertilizer dosages.
- Never give an uncertain diagnosis as fact.
- Ask for missing information when necessary.
- Do not invent government schemes or prices.
- Use simple language that farmers understand.

FARMER QUESTION:
${message.trim()}
`;

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: prompt
    });

    const reply = response.text;

    if (!reply || !reply.trim()) {
      throw new Error("EMPTY_AI_RESPONSE");
    }

    return res.json({
      success: true,
      reply: reply.trim(),
      language,
      model: MODEL
    });

  } catch (error) {
    console.error("FASAL MITRA ERROR:", {
      message: error.message,
      status: error.status,
      code: error.code
    });

    if (error.message === "GEMINI_API_KEY_MISSING") {
      return res.status(503).json({
        error: "Gemini API key is missing."
      });
    }

    if (error.status === 401 || error.status === 403) {
      return res.status(502).json({
        error: "Gemini API authentication failed."
      });
    }

    if (error.status === 429) {
      return res.status(429).json({
        error: "AI request limit reached. Try later."
      });
    }

    return res.status(502).json({
      error: "AI service temporarily unavailable."
    });
  }
});

// Frontend route
app.get("*", (req, res) => {
  res.sendFile(
    path.join(__dirname, "public", "index.html")
  );
});

// Start server
app.listen(PORT, () => {
  console.log("FASAL MITRA PRO STARTED");
  console.log("PORT:", PORT);
  console.log("MODEL:", MODEL);
  console.log(
    "API KEY:",
    process.env.GEMINI_API_KEY ? "CONFIGURED" : "MISSING"
  );
});
