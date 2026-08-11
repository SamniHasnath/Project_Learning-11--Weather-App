const express = require("express");
const router = express.Router();

const userService = require("../services/user.service");
const historyService = require("../services/history.service");
const activityLogService = require("../services/activityLog.service");
const apiLogService = require("../services/apiLog.service");
const siteSettingsService = require("../services/siteSettings.service");
const { requireAuth, requireRole } = require("../middleware/auth");

// Mounted at /admin in src/app.js, so every path below is relative to that
// (e.g. "/" here is actually "/admin"). Keeping this router path-scoped
// means the requireRole("admin") guard below can never leak onto routes
// mounted by other routers, unlike an unscoped app.use(adminRoutes).
router.use(requireAuth, requireRole("admin"));

router.get("/", async (req, res) => {
    const [userCounts, searchStats, apiStats, apiPerDay, activity] = await Promise.all([
        userService.counts(),
        historyService.stats(),
        apiLogService.stats(),
        apiLogService.requestsPerDay(7),
        activityLogService.recent({ limit: 8 }),
    ]);

    res.render("admin", { userCounts, searchStats, apiStats, apiPerDay, activity });
});

router.get("/users", async (req, res) => {
    const q = req.query.q || "";
    const status = ["active", "disabled"].includes(req.query.status) ? req.query.status : "all";
    const users = await userService.listAll({ q, status });

    res.render("admin-users", { users, q, status });
});

router.post("/users/:id/role", async (req, res) => {
    const targetId = Number(req.params.id);
    const { role } = req.body;

    if (!["user", "admin"].includes(role)) {
        return res.redirect("/admin/users");
    }
    if (targetId === req.session.user.id) {
        // Prevents an admin from locking themselves out of the admin panel.
        return res.redirect("/admin/users");
    }

    const updated = await userService.updateRole(targetId, role);
    if (updated) {
        activityLogService.record(req.session.user.id, `Changed role of ${updated.email} to ${role}`).catch(() => {});
    }
    res.redirect("/admin/users");
});

router.post("/users/:id/status", async (req, res) => {
    const targetId = Number(req.params.id);
    const { status } = req.body;

    if (!["active", "disabled"].includes(status)) {
        return res.redirect("/admin/users");
    }
    if (targetId === req.session.user.id) {
        return res.redirect("/admin/users");
    }

    const updated = await userService.updateStatus(targetId, status);
    if (updated) {
        activityLogService.record(req.session.user.id, `Set ${updated.email} to ${status}`).catch(() => {});
    }
    res.redirect("/admin/users");
});

router.post("/users/:id/delete", async (req, res) => {
    const targetId = Number(req.params.id);

    if (targetId === req.session.user.id) {
        return res.redirect("/admin/users");
    }

    const target = await userService.findById(targetId);
    await userService.deleteUser(targetId);
    if (target) {
        activityLogService.record(req.session.user.id, `Deleted user ${target.email}`).catch(() => {});
    }
    res.redirect("/admin/users");
});

router.get("/activity", async (req, res) => {
    const [topCities, topUsers, searchesPerDay] = await Promise.all([
        historyService.topCities(6),
        historyService.topUsers(6),
        historyService.searchesPerDay(14),
    ]);

    res.render("admin-activity", { topCities, topUsers, searchesPerDay });
});

router.get("/analytics", async (req, res) => {
    const [growth, roleSplit, statusSplit] = await Promise.all([
        userService.growthByMonth(6),
        userService.roleCounts(),
        userService.counts(),
    ]);

    res.render("admin-analytics", { growth, roleSplit, statusSplit });
});

router.get("/api", async (req, res) => {
    const [stats, perDay, endpoints] = await Promise.all([
        apiLogService.stats(),
        apiLogService.requestsPerDay(14),
        apiLogService.byEndpoint(),
    ]);

    res.render("admin-api", { stats, perDay, endpoints });
});

router.get("/logs", async (req, res) => {
    const q = req.query.q || "";
    const logs = await activityLogService.recent({ q, limit: 50 });

    res.render("admin-logs", { logs, q });
});

router.post("/logs/clear", async (req, res) => {
    await activityLogService.clear();
    res.redirect("/admin/logs");
});

router.get("/settings", async (req, res) => {
    const settings = await siteSettingsService.get();
    res.render("admin-settings", { settings, notice: null });
});

router.post("/settings", async (req, res) => {
    const siteName = (req.body.siteName || "").trim();
    if (siteName) {
        await siteSettingsService.update({ siteName });
    }
    const settings = await siteSettingsService.get();
    res.render("admin-settings", { settings, notice: "Site settings updated." });
});

router.post("/settings/maintenance", async (req, res) => {
    const current = await siteSettingsService.get();
    await siteSettingsService.update({ maintenanceMode: !current.maintenanceMode });
    res.redirect("/admin/settings");
});

// Lets an admin browse the app as a regular user would, without changing
// their actual role - the requireRole("admin") guard above is unaffected by
// this flag, so it can only ever be reached by a real admin.
router.post("/view-as-user", (req, res) => {
    req.session.viewAsUser = true;
    res.redirect("/dashboard");
});

router.post("/exit-view-as-user", (req, res) => {
    req.session.viewAsUser = false;
    res.redirect("/admin");
});

module.exports = router;
