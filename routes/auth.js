
import express from "express";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();
const isProduction = process.env.NODE_ENV === "production";

const cookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: "/",
};

const generateToken = (userId) =>
{
    return jwt.sign(
        { userId },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
    );
};

const sendToken = (res, user) =>
{
    const token = generateToken(user._id);

    res.cookie("hiremind_token", token, cookieOptions);

    return res.json({
        success: true,
        user: {
            id: user._id,
            name: user.name,
            companyName: user.companyName,
            email: user.email,
        },
    });
};

// REGISTER
router.post("/register", async (req, res) =>
{
    try
    {
        const { name, companyName, email, password } = req.body;

        if (
            !name?.trim() ||
            !companyName?.trim() ||
            !email?.trim() ||
            !password
        )
        {
            return res.status(400).json({
                success: false,
                message: "All fields are required.",
            });
        }

        if (password.length < 8)
        {
            return res.status(400).json({
                success: false,
                message: "Password must contain at least 8 characters.",
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const existingUser = await User.findOne({
            email: normalizedEmail,
        });

        if (existingUser)
        {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists.",
            });
        }

        const user = await User.create({
            name: name.trim(),
            companyName: companyName.trim(),
            email: normalizedEmail,
            password,
        });

        return sendToken(res, user);
    } catch (error)
    {
        console.error("Registration error:", error);

        if (error.code === 11000)
        {
            return res.status(409).json({
                success: false,
                message: "Email is already registered.",
            });
        }

        return res.status(500).json({
            success: false,
            message: "Registration failed.",
        });
    }
});

// LOGIN
router.post("/login", async (req, res) =>
{
    try
    {
        const { email, password } = req.body;

        if (!email?.trim() || !password)
        {
            return res.status(400).json({
                success: false,
                message: "Email and password are required.",
            });
        }

        const user = await User.findOne({
            email: email.trim().toLowerCase(),
        }).select("+password");

        if (!user || !(await user.comparePassword(password)))
        {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password.",
            });
        }

        return sendToken(res, user);
    } catch (error)
    {
        console.error("Login error:", error);

        return res.status(500).json({
            success: false,
            message: "Login failed.",
        });
    }
});

// CURRENT USER
router.get("/me", protect, (req, res) =>
{
    return res.json({
        success: true,
        user: req.user,
    });
});

// LOGOUT
router.post("/logout", (req, res) =>
{
    res.clearCookie("hiremind_token", {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? "none" : "lax",
        path: "/",
    });

    return res.json({
        success: true,
        message: "Logged out successfully.",
    });
});

export default router;
