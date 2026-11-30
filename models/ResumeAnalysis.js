
import mongoose from "mongoose";

const resumeAnalysisSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        fileName: {
            type: String,
            required: true,
        },

        mimeType: String,
        fileHash: {
            type: String,
            required: true,
        },

        jobDescription: {
            type: String,
            required: true,
        },

        jobDescriptionHash: {
            type: String,
            required: true,
        },

        resumeFile: {
            type: Buffer,
            required: true,
        },

        extractedText: String,

        review: {
            candidateName: String,
            currentRole: String,
            totalExperience: String,
            matchScore: Number,
            recommendation: String,
            summary: String,
            relevantExperience: String,
            matchedSkills: [String],
            missingSkills: [String],
            strengths: [String],
            concerns: [String],
            recommendationReason: String,
        },
    },
    { timestamps: true }
);

// Same user + same resume + same JD = one analysis
resumeAnalysisSchema.index(
    {
        userId: 1,
        fileHash: 1,
        jobDescriptionHash: 1,
    },
    { unique: true }
);

export default mongoose.model("ResumeAnalysis", resumeAnalysisSchema);
