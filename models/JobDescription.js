
import mongoose from "mongoose";

const jobDescriptionSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },

        title: {
            type: String,
            required: true,
            trim: true,
        },

        summary: {
            type: String,
            default: "",
        },

        about: {
            type: String,
            default: "",
        },

        responsibilities: {
            type: [String],
            default: [],
        },

        requirements: {
            type: [String],
            default: [],
        },

        preferredQualifications: {
            type: [String],
            default: [],
        },

        skills: {
            type: [String],
            default: [],
        },

        preferredSkills: {
            type: [String],
            default: [],
        },

        benefits: {
            type: [String],
            default: [],
        },

        details: {
            department: String,
            experience: String,
            employmentType: String,
            workMode: String,
            location: String,
            salary: String,
            vacancies: mongoose.Schema.Types.Mixed,
        },

        form: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
    },
    {
        timestamps: true,
    }
);

jobDescriptionSchema.index({ userId: 1, createdAt: -1 });

const JobDescription = mongoose.model(
    "JobDescription",
    jobDescriptionSchema
);

export default JobDescription;
