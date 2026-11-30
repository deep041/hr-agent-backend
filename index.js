
import "dotenv/config";
import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import resumeMatchingRoutes from "./routes/resumeMatching.js";
import cookieParser from "cookie-parser";
import authRoutes from "./routes/auth.js";
import connectDB from "./config/db.js";
import savedJobDescriptionRoutes from "./routes/savedJobDescriptions.js";
import interviewQuestionsRoutes from "./routes/interviewQuestions.js";
import dashboardRoutes from "./routes/dashboard.js";
import OpenAI from "openai";

const app = express();

app.use(cookieParser());
app.use(
    cors({
        origin: process.env.FRONTEND_URL || "http://localhost:5173",
        credentials: true,
    })
);

await connectDB();

const PORT = Number(process.env.PORT || 3001);

const openai = process.env.OPENAI_API_KEY
        ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
        : null;

app.use(express.json({ limit: "20kb" }));

app.use(
    "/api/",
    rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 500,
        standardHeaders: true,
        legacyHeaders: false,
    })
);



app.get("/api/health", (req, res) =>
{
    res.json({
        status: "ok",
        service: "HireMind AI Gateway",
        aiConfigured: Boolean(openai),
    });
});

app.use("/api/auth", authRoutes);
app.use("/api/resume-matching", resumeMatchingRoutes);
app.use("/api/job-descriptions", savedJobDescriptionRoutes);
app.use("/api/interview-questions", interviewQuestionsRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.listen(PORT, () =>
{
    console.log(`HireMind AI gateway running on port ${ PORT }`);
});
