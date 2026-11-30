
import jwt from "jsonwebtoken";
import User from "../models/User.js";

export const protect = async (req, res, next) =>
{
    try
    {
        const token = req.cookies?.hiremind_token;

        if (!token)
        {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        const user = await User.findById(decoded.userId).select(
            "_id name companyName email"
        );

        if (!user)
        {
            return res.status(401).json({
                success: false,
                message: "User account not found.",
            });
        }

        req.user = user;

        next();
    } catch (error)
    {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired session.",
        });
    }
};
