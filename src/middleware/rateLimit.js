const rateLimit = require("express-rate-limit");

// Brute-force protection on login/register.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: "Too many attempts. Please try again in 15 minutes.",
});

// OpenWeatherMap's free tier caps at 60 calls/min; this keeps any single
// client well under that even before the response cache kicks in.
const weatherLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: "Too many weather requests. Please slow down.",
});

module.exports = { authLimiter, weatherLimiter };
