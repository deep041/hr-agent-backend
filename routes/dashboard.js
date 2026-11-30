import express from "express";
import mongoose from "mongoose";
import { protect } from "../middleware/auth.js";
import JobDescription from "../models/JobDescription.js";
import ResumeAnalysis from "../models/ResumeAnalysis.js";

const router = express.Router();

router.get("/stats", protect, async (req, res) =>
{
    try
    {
        const userId = new mongoose.Types.ObjectId(
            req.user._id.toString()
        );

        const now = new Date();
        const startOfToday = new Date(now);
        startOfToday.setHours(0, 0, 0, 0);

        const sevenDaysAgo = new Date(startOfToday);
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);

        const [
            totalJobDescriptions,
            totalResumesAnalyzed,
            strongMatches,
            averageResult,
            recentResumeRecords,
            weeklyActivity,
            recentJobDescriptions,
        ] = await Promise.all([
            JobDescription.countDocuments({ userId }),

            ResumeAnalysis.countDocuments({ userId }),

            ResumeAnalysis.countDocuments({
                userId,
                "review.recommendation": "Strong",
            }),

            ResumeAnalysis.aggregate([
                { $match: { userId } },
                {
                    $group: {
                        _id: null,
                        averageScore: { $avg: "$review.matchScore" },
                    },
                },
            ]),

            ResumeAnalysis.find({ userId })
                .sort({ createdAt: -1 })
                .limit(5)
                .select("fileName review createdAt")
                .lean(),

            ResumeAnalysis.aggregate([
                {
                    $match: {
                        userId,
                        createdAt: { $gte: sevenDaysAgo },
                    },
                },
                {
                    $group: {
                        _id: {
                            $dateToString: {
                                format: "%Y-%m-%d",
                                date: "$createdAt",
                            },
                        },
                        candidates: { $sum: 1 },
                    },
                },
                { $sort: { _id: 1 } },
            ]),

            JobDescription.find({ userId })
                .sort({ createdAt: -1 })
                .limit(5)
                .select("title summary createdAt details")
                .lean(),
        ]);

        // Include days with zero activity in the chart.
        const activityMap = new Map(
            weeklyActivity.map((item) => [item._id, item.candidates])
        );

        const chartData = [];

        for (let i = 0; i < 7; i++)
        {
            const date = new Date(sevenDaysAgo);
            date.setDate(sevenDaysAgo.getDate() + i);

            const dateKey = [
                date.getFullYear(),
                String(date.getMonth() + 1).padStart(2, "0"),
                String(date.getDate()).padStart(2, "0"),
            ].join("-");

            chartData.push({
                date: dateKey,
                day: date.toLocaleDateString("en-US", {
                    weekday: "short",
                }),
                candidates: activityMap.get(dateKey) || 0,
            });
        }

        const averageMatchScore = Math.round(
            averageResult[0]?.averageScore || 0
        );

        const candidates = recentResumeRecords.map((record) =>
        {
            const review = record.review || {};
            const recommendation = review.recommendation || "Low";

            const status =
                recommendation === "Strong"
                    ? "Shortlisted"
                    : recommendation === "Moderate"
                        ? "Under Review"
                        : "New";

            return {
                id: record._id,
                name: review.candidateName || record.fileName || "Unknown Candidate",
                email: review.email || "",
                role: review.currentRole || "Not specified",
                experience: review.totalExperience || "Not specified",
                score: Number(review.matchScore) || 0,
                recommendation,
                status,
                createdAt: record.createdAt,
            };
        });

        return res.status(200).json({
            success: true,
            data: {
                stats: {
                    totalJobDescriptions,
                    totalResumesAnalyzed,
                    averageMatchScore,
                    strongMatches,
                },
                chartData,
                recentCandidates: candidates,
                recentJobDescriptions,
            },
        });
    } catch (error)
    {
        console.error("Dashboard stats error:", error);

        return res.status(500).json({
            success: false,
            message: "Unable to load dashboard statistics.",
        });
    }
});

export default router;