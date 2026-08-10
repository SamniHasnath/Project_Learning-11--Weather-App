const express = require("express");
const router = express.Router();

const userService = require("../services/user.service");
const { requireAuth } = require("../middleware/auth");
const { profileValidators, passwordChangeValidators, firstErrorMessage } = require("../middleware/validators");

router.get("/settings", requireAuth, (req, res) => {
    res.render("settings", { notice: null, error: null });
});

router.post("/settings/profile", requireAuth, profileValidators, async (req, res) => {
    const validationError = firstErrorMessage(req);
    if (validationError) {
        return res.status(400).render("settings", { notice: null, error: validationError });
    }

    const updated = await userService.updateName(req.session.user.id, req.body.name.trim());
    req.session.user.name = updated.name;
    res.render("settings", { notice: "Profile updated.", error: null });
});

router.post("/settings/password", requireAuth, passwordChangeValidators, async (req, res) => {
    const validationError = firstErrorMessage(req);
    if (validationError) {
        return res.status(400).render("settings", { notice: null, error: validationError });
    }

    const user = await userService.findByIdWithPassword(req.session.user.id);
    const currentOk = await userService.verifyPassword(user, req.body.currentPassword);
    if (!currentOk) {
        return res.status(401).render("settings", { notice: null, error: "Current password is incorrect." });
    }

    await userService.updatePassword(req.session.user.id, req.body.newPassword);
    res.render("settings", { notice: "Password updated.", error: null });
});

module.exports = router;
