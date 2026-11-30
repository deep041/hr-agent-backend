
import express from "express";
import mongoose from "mongoose";
import JobDescription from "../models/JobDescription.js";
import { protect } from "../middleware/auth.js";
import OpenAI from "openai";
import { z } from "zod";

const router = express.Router();

// All routes require authentication
router.use(protect);

// SAVE JOB DESCRIPTION
router.post("/", async (req, res) =>
{
    try
    {
        const {
            title,
            summary,
            about,
            responsibilities,
            requirements,
            preferredQualifications,
            skills,
            preferredSkills,
            benefits,
            details,
            form,
        } = req.body;

        if (!title?.trim())
        {
            return res.status(400).json({
                success: false,
                message: "Job title is required.",
            });
        }

        const jobDescription = await JobDescription.create({
            userId: req.user._id,
            title: title.trim(),
            summary,
            about,
            responsibilities,
            requirements,
            preferredQualifications,
            skills,
            preferredSkills,
            benefits,
            details,
            form,
        });

        return res.status(201).json({
            success: true,
            message: "Job description saved successfully.",
            data: jobDescription,
        });
    } catch (error)
    {
        console.error("Save job description error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to save job description.",
        });
    }
});

// GET ALL JOB DESCRIPTIONS FOR LOGGED-IN USER
router.get("/", async (req, res) =>
{
    try
    {
        const jobDescriptions = await JobDescription.find({
            userId: req.user._id,
        }).sort({ createdAt: -1 });

        return res.json({
            success: true,
            total: jobDescriptions.length,
            data: jobDescriptions,
        });
    } catch (error)
    {
        console.error("Fetch job descriptions error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch job descriptions.",
        });
    }
});

// GET ONE JOB DESCRIPTION
router.get("/:id", async (req, res) =>
{
    try
    {
        if (!mongoose.isValidObjectId(req.params.id))
        {
            return res.status(400).json({
                success: false,
                message: "Invalid job description ID.",
            });
        }

        const jobDescription = await JobDescription.findOne({
            _id: req.params.id,
            userId: req.user._id,
        });

        if (!jobDescription)
        {
            return res.status(404).json({
                success: false,
                message: "Job description not found.",
            });
        }

        return res.json({
            success: true,
            data: jobDescription,
        });
    } catch (error)
    {
        console.error("Get job description error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to fetch job description.",
        });
    }
});

// DELETE JOB DESCRIPTION
router.delete("/:id", async (req, res) =>
{
    try
    {
        if (!mongoose.isValidObjectId(req.params.id))
        {
            return res.status(400).json({
                success: false,
                message: "Invalid job description ID.",
            });
        }

        const deleted = await JobDescription.findOneAndDelete({
            _id: req.params.id,
            userId: req.user._id,
        });

        if (!deleted)
        {
            return res.status(404).json({
                success: false,
                message: "Job description not found.",
            });
        }

        return res.json({
            success: true,
            message: "Job description deleted successfully.",
        });
    } catch (error)
    {
        console.error("Delete job description error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to delete job description.",
        });
    }
});

router.post("/generate", async (req, res) => {
    // Validate incoming form data
    const jobFormSchema = z.object({
        jobTitle: z.string().trim().min(2).max(120),
        department: z.string().max(80).default("Engineering"),
        experience: z.string().max(50).default(""),
        employmentType: z.string().max(50).default("Full-time"),
        workMode: z.string().max(50).default("Hybrid"),
        location: z.string().max(120).default(""),
        salary: z.string().max(100).default(""),
        vacancies: z.string().max(10).default("1"),
        education: z.string().max(150).default(""),
        skills: z.string().max(2000).default(""),
        responsibilities: z.string().max(4000).default(""),
        qualifications: z.string().max(4000).default(""),
        companyDescription: z.string().max(2000).default(""),
        benefits: z.string().max(2000).default(""),
        tone: z.string().max(50).default("Professional"),
    });

    // Strict structured output schema
    const jobDescriptionSchema = {
        type: "object",
        additionalProperties: false,
        properties: {
            title: { type: "string" },
            summary: { type: "string" },
            about: { type: "string" },
            responsibilities: {
                type: "array",
                items: { type: "string" },
            },
            requirements: {
                type: "array",
                items: { type: "string" },
            },
            preferredQualifications: {
                type: "array",
                items: { type: "string" },
            },
            skills: {
                type: "array",
                items: { type: "string" },
            },
            preferredSkills: {
                type: "array",
                items: { type: "string" },
            },
            benefits: {
                type: "array",
                items: { type: "string" },
            },
        },
        required: [
            "title",
            "summary",
            "about",
            "responsibilities",
            "requirements",
            "preferredQualifications",
            "skills",
            "preferredSkills",
            "benefits",
        ],
    };

    const MODEL = process.env.OPENAI_MODEL || "gpt-4o-mini";
    
    const openai = process.env.OPENAI_API_KEY
        ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
        : null;

    if (!openai)
    {
        return res.status(503).json({
            error: "OpenAI API key is not configured on the server.",
        });
    }

    const validation = jobFormSchema.safeParse(req.body);

    if (!validation.success)
    {
        return res.status(400).json({
            error: "Please check your job information.",
            details: validation.error.issues.map((issue) => ({
                field: issue.path.join("."),
                message: issue.message,
            })),
        });
    }

    const form = validation.data;

    try
    {
        const response = await openai.responses.create({
            model: MODEL,

            instructions: `
You are HireMind AI, an expert HR recruitment specialist
and professional job description writer.

Your task is to create high-quality, realistic and detailed
job descriptions based on the HR user's input.

CONTENT RULES:

1. Create a professional and engaging job summary.
2. Write responsibilities relevant to the actual role.
3. Separate mandatory requirements from preferred qualifications.
4. Separate required skills from preferred skills.
5. Use the specified experience level and seniority.
6. Keep the selected writing tone consistent.
7. Use clear, inclusive and professional language.
8. Do not invent company facts, salary, benefits,
   certifications or job requirements.
9. If company information is missing, use a neutral
   placeholder instead of inventing company details.
10. Only include benefits explicitly supplied by the HR user.
11. Do not introduce discriminatory or protected-characteristic
    requirements into the job description.
12. Do not turn preferred qualifications into mandatory ones.
13. Do not add skills that are unrelated to the position.
14. Produce useful, detailed content rather than generic filler.

Return the result strictly using the provided JSON schema.
`,

            input: `
Create a complete job description using these HR requirements:

${ JSON.stringify(form, null, 2) }

For responsibilities and qualifications, use the supplied
information as the primary source.

You may improve the wording and add role-relevant detail,
but do not invent company-specific facts or mandatory
requirements that the HR user did not provide.

If no benefits are supplied, return an empty benefits array.
`,

            text: {
                format: {
                    type: "json_schema",
                    name: "job_description",
                    strict: true,
                    schema: jobDescriptionSchema,
                },
            },
        });

        if (!response.output_text)
        {
            throw new Error("The AI returned an empty response.");
        }

        const generatedJD = JSON.parse(response.output_text);

        return res.json({
            success: true,
            data: generatedJD,
        });

    } catch (error)
    {
        console.error("Job description generation failed:", error.message);

        return res.status(502).json({
            error: "Unable to generate the job description. Please try again.",
        });
    }
})

export default router;
