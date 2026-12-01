
import express from "express";
import multer from "multer";
import OpenAI from "openai";
import path from "path";

import crypto from "crypto";
import ResumeAnalysis from "../models/ResumeAnalysis.js";
import { protect } from "../middleware/auth.js";

import pdfParse from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";

const router = express.Router();

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});


const createHash = (value) =>
{
    return crypto
        .createHash("sha256")
        .update(value)
        .digest("hex");
};


const MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";

const allowedMimeTypes = [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const allowedExtensions = [".pdf", ".docx"];

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024,
        files: 10,
    },
    fileFilter: (req, file, cb) =>
    {
        const extension = path.extname(file.originalname).toLowerCase();

        if (
            allowedExtensions.includes(extension) &&
            allowedMimeTypes.includes(file.mimetype)
        )
        {
            return cb(null, true);
        }

        cb(new Error("Unsupported resume format. Please upload PDF or DOCX."));
    },
});

const reviewSchema = {
    type: "object",
    additionalProperties: false,
    properties: {
        candidateName: { type: "string" },
        currentRole: { type: "string" },
        totalExperience: { type: "string" },
        matchScore: { type: "integer" },
        recommendation: {
            type: "string",
            enum: ["Strong Match", "Moderate Match", "Low Match"],
        },
        summary: { type: "string" },
        relevantExperience: { type: "string" },
        matchedSkills: {
            type: "array",
            items: { type: "string" },
        },
        missingSkills: {
            type: "array",
            items: { type: "string" },
        },
        strengths: {
            type: "array",
            items: { type: "string" },
        },
        concerns: {
            type: "array",
            items: { type: "string" },
        },
        recommendationReason: { type: "string" },
    },
    required: [
        "candidateName",
        "currentRole",
        "totalExperience",
        "matchScore",
        "recommendation",
        "summary",
        "relevantExperience",
        "matchedSkills",
        "missingSkills",
        "strengths",
        "concerns",
        "recommendationReason",
    ],
};

async function extractResumeText(file)
{
    const extension = file.originalname
        .split(".")
        .pop()
        .toLowerCase();

    if (extension === "pdf")
    {
        try
        {
            const parsed = await pdfParse(file.buffer);

            if (!parsed.text || !parsed.text.trim())
            {
                throw new Error(
                    "No readable text found in PDF. It may be a scanned document."
                );
            }

            return parsed.text.trim();
        } catch (error)
        {
            console.error("PDF extraction error:", error.message);
            throw new Error("Unable to extract text from PDF: " + error.message);
        }
    }

    if (extension === "docx")
    {
        try
        {
            const result = await mammoth.extractRawText({
                buffer: file.buffer,
            });

            if (!result.value || !result.value.trim())
            {
                throw new Error("No readable text found in DOCX.");
            }

            return result.value.trim();
        } catch (error)
        {
            console.error("DOCX extraction error:", error.message);
            throw new Error("Unable to extract text from DOCX.");
        }
    }

    throw new Error("Unsupported resume format. Upload PDF or DOCX.");
}

async function analyzeResumeWithAI(jobDescription, resumeText)
{
    const response = await openai.responses.create({
        model: MODEL,

        instructions: `
You are an experienced recruitment and resume evaluation assistant.

Evaluate the candidate only against the supplied job description.

Evaluation rules:
- Assess relevant skills, experience, responsibilities and qualifications.
- Give a match score from 0 to 100 based on job-related evidence.
- Distinguish required skills from preferred skills.
- Do not assume a candidate has a skill unless the resume provides evidence.
- Do not invent experience, qualifications or achievements.
- Missing information should be described as not evident, not automatically treated as proof that the candidate lacks it.
- Keep feedback factual, fair and concise.
- Never use age, gender, religion, ethnicity, disability, marital status, photograph or other protected/personal characteristics to score or rank candidates.
- Do not penalize career breaks.
- Do not infer protected characteristics from names, photographs or other resume details.
- If the resume has insufficient readable information, explain this in the concerns.
- Return only the requested structured result.
`,

        input: `
JOB DESCRIPTION:

${ jobDescription }

CANDIDATE RESUME:

${ resumeText.slice(0, 25000) }
`,

        text: {
            format: {
                type: "json_schema",
                name: "resume_review",
                strict: true,
                schema: reviewSchema,
            },
        },
    });

    if (!response.output_text)
    {
        throw new Error("AI did not return a review.");
    }

    const review = JSON.parse(response.output_text);

    return {
        ...review,
        matchScore: Math.max(
            0,
            Math.min(100, review.matchScore)
        ),
    };
}

// Analyze multiple resumes

router.post("/analyze", protect, upload.array("resumes", 10), async (req, res) =>
{
    try
    {
        const { jobDescription } = req.body;

        if (!jobDescription?.trim())
        {
            return res.status(400).json({
                success: false,
                message: "Job description is required.",
            });
        }

        if (!req.files?.length)
        {
            return res.status(400).json({
                success: false,
                message: "Please upload at least one resume.",
            });
        }

        const jdHash = createHash(jobDescription.trim());

        const results = [];

        for (const file of req.files)
        {
            try
            {
                // 1. Calculate hash before extracting text or calling AI
                const fileHash = createHash(file.buffer);

                // 2. Check MongoDB for an existing analysis
                const existing = await ResumeAnalysis.findOne({
                    userId: req.user._id,
                    fileHash,
                    jobDescriptionHash: jdHash,
                });

                if (existing)
                {
                    results.push({
                        success: true,
                        duplicate: true,
                        fileName: file.originalname,
                        message: "Duplicate resume. Existing AI analysis reused.",
                        review: existing.review,
                        savedId: existing._id,
                    });

                    // IMPORTANT: No AI call for duplicate resumes
                    continue;
                }

                // 3. Extract resume text
                const resumeText = await extractResumeText(file);

                if (!resumeText?.trim())
                {
                    throw new Error("Could not extract text from resume.");
                }

                // 4. Use your EXISTING OpenAI analysis logic here.
                // It must return the same review object as before.
                const review = await analyzeResumeWithAI(
                    jobDescription,
                    resumeText
                );

                // 5. Save original file and AI result in MongoDB
                const savedResume = await ResumeAnalysis.create({
                    userId: req.user._id,
                    fileName: file.originalname,
                    mimeType: file.mimetype,
                    fileHash,
                    jobDescription,
                    jobDescriptionHash: jdHash,
                    resumeFile: file.buffer,
                    extractedText: resumeText,
                    review,
                });

                results.push({
                    success: true,
                    duplicate: false,
                    fileName: file.originalname,
                    review,
                    savedId: savedResume._id,
                });

            } catch (error)
            {
                // Handles simultaneous uploads that hit the unique index
                if (error.code === 11000)
                {
                    const existing = await ResumeAnalysis.findOne({
                        userId: req.user._id,
                        fileHash: createHash(file.buffer),
                        jobDescriptionHash: jdHash,
                    });

                    if (existing)
                    {
                        results.push({
                            success: true,
                            duplicate: true,
                            fileName: file.originalname,
                            review: existing.review,
                            savedId: existing._id,
                        });
                        continue;
                    }
                }

                results.push({
                    success: false,
                    fileName: file.originalname,
                    error: error.message,
                });
            }
        }

        const analyzed = results.filter(
            (item) => item.success && !item.duplicate
        ).length;

        res.json({
            success: true,
            total: results.length,
            analyzed,
            duplicates: results.filter(
                (item) => item.duplicate
            ).length,
            failed: results.filter(
                (item) => !item.success
            ).length,
            results,
        });

    } catch (error)
    {
        console.error("Resume matching error:", error);

        res.status(500).json({
            success: false,
            message: "Resume matching failed.",
        });
    }
});


router.get("/saved", protect, async (req, res) =>
{
    try
    {
        const resumes = await ResumeAnalysis.find({
            userId: req.user._id,
        })
            .select("-resumeFile -extractedText")
            .sort({ createdAt: -1 });

        res.json({
            success: true,
            total: resumes.length,
            data: resumes,
        });
    } catch (error)
    {
        res.status(500).json({
            success: false,
            message: "Failed to retrieve saved resumes.",
        });
    }
});



export default router;
