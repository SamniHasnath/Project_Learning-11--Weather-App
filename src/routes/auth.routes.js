const express = require("express");
const router = express.Router();

const userService = require("../services/user.service");
const activityLogService = require("../services/activityLog.service");
const { requireGuest } = require("../middleware/auth");
const { authLimiter } = require("../middleware/rateLimit");
const { registerValidators, loginValidators, firstErrorMessage } = require("../middleware/validators");

router.get("/login", requireGuest, (req, res) => {
    const notice = req.query.deleted === "1" ? "Your account has been deleted." : null;
    const portal = req.query.portal === "admin" ? "admin" : "user";
    res.render("auth/login", { error: null, notice, portal });
});

router.post("/login", requireGuest, authLimiter, loginValidators, async (req, res) => {
    const portal = req.body.portal === "admin" ? "admin" : "user";
    const validationError = firstErrorMessage(req);
    if (validationError) {
        return res.status(400).render("auth/login", { error: validationError, notice: null, portal });
    }

    const { email, password } = req.body;
    const user = await userService.findByEmail(email);
    const passwordOk = user && (await userService.verifyPassword(user, password));

    if (!passwordOk) {
        // Same message whether the email or the password was wrong, so a
        // login attempt can't be used to enumerate registered accounts.
        return res.status(401).render("auth/login", { error: "Invalid email or password.", notice: null, portal });
    }

    if (user.status === "disabled") {
        // Same generic message as a wrong password, for the same
        // anti-enumeration reasoning - don't reveal *why* it failed.
        return res.status(401).render("auth/login", { error: "Invalid email or password.", notice: null, portal });
    }

    if (portal === "admin" && user.role !== "admin") {
        // Credentials were valid, they just picked the wrong door - this is
        // a self-service correction, not a security bypass, so it's fine to
        // be specific here (unlike the generic message above).
        return res.status(403).render("auth/login", {
            error: "This account doesn't have admin access. Try the user sign-in instead.",
            notice: null,
            portal,
        });
    }

    req.session.regenerate((err) => {
        if (err) throw err;
        req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.created_at };
        activityLogService.record(user.id, "Logged in").catch(() => {});
        res.redirect(user.role === "admin" ? "/admin" : "/dashboard");
    });
});

router.get("/register", requireGuest, (req, res) => {
    res.render("auth/register", { error: null });
});

router.post("/register", requireGuest, authLimiter, registerValidators, async (req, res) => {
    const validationError = firstErrorMessage(req);
    if (validationError) {
        return res.status(400).render("auth/register", { error: validationError });
    }

    const { name, email, password } = req.body;
    const existing = await userService.findByEmail(email);
    if (existing) {
        return res.status(409).render("auth/register", { error: "An account with that email already exists." });
    }

    const user = await userService.createUser({ name, email, password });

    req.session.regenerate((err) => {
        if (err) throw err;
        req.session.user = { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.created_at };
        activityLogService.record(user.id, "Registered").catch(() => {});
        res.redirect("/dashboard");
    });
});

router.post("/logout", (req, res) => {
    req.session.destroy(() => {
        res.clearCookie("connect.sid");
        res.redirect("/login");
    });
});

module.exports = router;
