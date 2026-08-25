const express = require("express");
const router = express.Router();

const userService = require("../services/user.service");
const historyService = require("../services/history.service");
const favoritesService = require("../services/favorites.service");
const { requireAuth } = require("../middleware/auth");
const { profileValidators, passwordChangeValidators, firstErrorMessage } = require("../middleware/validators");

router.get("/profile", requireAuth, (req, res) => {
    res.render("profile", { notice: null, error: null });
});

router.post("/profile/name", requireAuth, profileValidators, async (req, res) => {
    const validationError = firstErrorMessage(req);
    if (validationError) {
        return res.status(400).render("profile", { notice: null, error: validationError });
    }

    const updated = await userService.updateName(req.session.user.id, req.body.name.trim());
    req.session.user.name = updated.name;
    res.render("profile", { notice: "Profile updated.", error: null });
});

async function renderSettings(req, res, extra) {
    const prefs = await userService.getPreferences(req.session.user.id);
    res.render("settings", { prefs, notice: null, error: null, ...extra });
}

router.get("/settings", requireAuth, async (req, res) => {
    await renderSettings(req, res, {});
});

router.post("/settings/preferences", requireAuth, async (req, res) => {
    await userService.updatePreferences(req.session.user.id, {
        defaultCity: (req.body.defaultCity || "").trim(),
        useGeoOnOpen: req.body.useGeoOnOpen === "on",
        saveHistory: req.body.saveHistory === "on",
        notifyAlerts: req.body.notifyAlerts === "on",
        notifyDaily: req.body.notifyDaily === "on",
        notifySevere: req.body.notifySevere === "on",
    });
    await renderSettings(req, res, { notice: "Settings updated." });
});

// Same preference the "Save search history" toggle in Settings controls,
// but reachable directly from the History page without resubmitting every
// other preference field.
router.post("/history/save-history", requireAuth, async (req, res) => {
    await userService.updateSaveHistoryPref(req.session.user.id, req.body.saveHistory === "on");
    res.redirect("/history");
});

router.post("/settings/password", requireAuth, passwordChangeValidators, async (req, res) => {
    const validationError = firstErrorMessage(req);
    if (validationError) {
        return res.status(400).render("settings", {
            prefs: await userService.getPreferences(req.session.user.id),
            notice: null,
            error: validationError,
        });
    }

    const user = await userService.findByIdWithPassword(req.session.user.id);
    const currentOk = await userService.verifyPassword(user, req.body.currentPassword);
    if (!currentOk) {
        return res.status(401).render("settings", {
            prefs: await userService.getPreferences(req.session.user.id),
            notice: null,
            error: "Current password is incorrect.",
        });
    }

    await userService.updatePassword(req.session.user.id, req.body.newPassword);
    await renderSettings(req, res, { notice: "Password updated." });
});

router.post("/settings/clear-data", requireAuth, async (req, res) => {
    await Promise.all([
        historyService.clearForUser(req.session.user.id),
        favoritesService.clearForUser(req.session.user.id),
    ]);
    await renderSettings(req, res, { notice: "Your search history and favorites have been cleared." });
});

router.post("/settings/delete-account", requireAuth, async (req, res) => {
    const user = await userService.findByIdWithPassword(req.session.user.id);
    const currentOk = await userService.verifyPassword(user, req.body.currentPassword || "");
    if (!currentOk) {
        return res.status(401).render("settings", {
            prefs: await userService.getPreferences(req.session.user.id),
            notice: null,
            error: "Current password is incorrect.",
        });
    }

    await userService.deleteUser(req.session.user.id);
    req.session.destroy(() => {
        res.clearCookie("connect.sid");
        res.redirect("/login?deleted=1");
    });
});

module.exports = router;
