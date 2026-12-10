
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { GoogleGenerativeAI } from "@google/generative-ai";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const PORT = process.env.PORT || 3000;

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// FIX: Render reverse proxy configuration
app.set("trust proxy", 1);

app.use(helmet({
  contentSecurityPolicy: false
}));

app.use(express.json({ limit: "20kb" }));
app.use(express.static(path.join(__dirname, "public")));

const limiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false
});

app.use("/api", limiter);

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    app: "Fasal Mitra Pro"
  });
});

app.post("/api/chat", async (req, res) => {
  try {
    const { message, language = "Hindi" } = req.body;

    if (
      !message ||
      typeof message !== "string" ||
      message.length > 5000
    ) {
      return res.status(400).json({
        error: "Valid message required."
      });
    }

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error: "AI service is not configured."
      });
    }

    const genAI = new GoogleGenerativeAI(
      process.env.GEMINI_API_KEY
    );

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash"
    });

    const result = await model.generateContent(
      `You are Fasal Mitra Pro, an agricultural assistant for Indian farmers.
Answer in ${language}. Give clear, practical farming guidance.
Mention uncertainty when necessary. Do not invent pesticide dosages.
Farmer's question: ${message}`
    );

    res.json({
      reply: result.response.text()
    });

  } catch (error) {
    console.error("AI error:", error);
    res.status(500).json({
      error: "AI service temporarily unavailable."
    });
  }
});

app.get("*", (req, res) => {
  res.sendFile(
    path.join(__dirname, "public", "index.html")
  );
});

app.listen(PORT, () => {
  console.log(
    `Fasal Mitra Pro running on port ${PORT}`
  );
});


