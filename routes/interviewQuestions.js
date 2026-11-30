import express from "express";
import openai from "../config/openai.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

router.post("/generate", protect, async (req, res) =>
{
    try
    {
        const {
            jobDescription,
            jobTitle,
            questionCount = 10,
            difficulty = "mixed",
            categories = [
                "technical",
                "behavioral",
                "situational",
                "role_specific",
            ],
        } = req.body;

        // Validate input
        if (!jobDescription || !jobDescription.trim())
        {
            return res.status(400).json({
                success: false,
                message: "Job description is required.",
            });
        }

        const count = Math.min(
            Math.max(Number(questionCount) || 10, 1),
            25
        );

        const allowedDifficulties = ["easy", "medium", "hard", "mixed"];

        const selectedDifficulty = allowedDifficulties.includes(
            difficulty
        )
            ? difficulty
            : "mixed";

        const allowedCategories = [
            "technical",
            "behavioral",
            "situational",
            "role_specific",
        ];

        const selectedCategories = Array.isArray(categories)
            ? categories.filter((category) =>
                allowedCategories.includes(category)
            )
            : allowedCategories;

        if (selectedCategories.length === 0)
        {
            return res.status(400).json({
                success: false,
                message: "Please select at least one question category.",
            });
        }

        const prompt = `
You are an experienced technical recruiter and interview specialist.

Generate ${ count } high-quality interview questions based on the job description below.

JOB TITLE:
${ jobTitle || "Not specified" }

JOB DESCRIPTION:
${ jobDescription }

REQUIREMENTS:

1. Generate exactly ${ count } questions.
2. Use only these categories: ${ selectedCategories.join(", ") }.
3. Difficulty: ${ selectedDifficulty }.
4. Questions must be relevant to the actual job requirements.
5. Include practical and scenario-based questions where appropriate.
6. Answers should be detailed enough to help a candidate prepare.
7. Avoid repetitive or generic questions.
8. Do not invent company-specific information.
9. Include 3-5 key points for each suggested answer.
10. Include one useful follow-up question for each question.

Return valid JSON in exactly this structure:

{
  "questions": [
    {
      "question": "Question text",
      "answer": "Suggested answer",
      "category": "technical",
      "difficulty": "medium",
      "keyPoints": [
        "Key point 1",
        "Key point 2",
        "Key point 3"
      ],
      "followUp": "Follow-up question"
    }
  ]
}

The category must be one of:
technical, behavioral, situational, role_specific.

The difficulty must be one of:
easy, medium, hard.
`;

        const completion = await openai.chat.completions.create({
            model: process.env.OPENAI_MODEL || "gpt-4o-mini",
            response_format: { type: "json_object" },
            messages: [
                {
                    role: "system",
                    content:
                        "You generate accurate, practical interview questions and suggested answers. Always return valid JSON.",
                },
                {
                    role: "user",
                    content: prompt,
                },
            ],
            temperature: 0.7,
        });

        const content = completion.choices?.[0]?.message?.content;

        if (!content)
        {
            throw new Error("AI returned an empty response.");
        }

        const parsedResponse = JSON.parse(content);

        if (
            !Array.isArray(parsedResponse.questions) ||
            parsedResponse.questions.length === 0
        )
        {
            throw new Error("AI returned an invalid questions format.");
        }

        // Normalize the response for the frontend
        const questions = parsedResponse.questions.map((item) => ({
            question: item.question || "",
            answer: item.answer || "",
            category: item.category || "role_specific",
            difficulty: item.difficulty || "medium",
            keyPoints: Array.isArray(item.keyPoints)
                ? item.keyPoints
                : [],
            followUp: item.followUp || "",
        }));

        return res.status(200).json({
            success: true,
            message: "Interview questions generated successfully.",
            data: {
                jobTitle: jobTitle || "",
                total: questions.length,
                questions,
            },
        });
    } catch (error)
    {
        console.error("Interview question generation error:", error);

        return res.status(500).json({
            success: false,
            message:
                error.message || "Failed to generate interview questions.",
        });
    }
});

export default router;