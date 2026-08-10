const express = require("express");
const router = express.Router();

const userService = require("../services/user.service");
const historyService = require("../services/history.service");
const { requireAuth, requireRole } = require("../middleware/auth");

router.use(requireAuth, requireRole("admin"));

router.get("/admin", async (req, res) => {
    const [users, stats, topCities, recentActivity, searchesPerDay] = await Promise.all([
        userService.listAll(),
        historyService.stats(),
        historyService.topCities(),
        historyService.recentActivity(),
        historyService.searchesPerDay(14),
    ]);

    res.render("admin", { users, stats, topCities, recentActivity, searchesPerDay, notice: null });
});

router.post("/admin/users/:id/role", async (req, res) => {
    const targetId = Number(req.params.id);
    const { role } = req.body;

    if (!["user", "admin"].includes(role)) {
        return res.redirect("/admin");
    }
    if (targetId === req.session.user.id) {
        // Prevents an admin from locking themselves out of the admin panel.
        return res.redirect("/admin");
    }

    await userService.updateRole(targetId, role);
    res.redirect("/admin");
});

router.post("/admin/users/:id/delete", async (req, res) => {
    const targetId = Number(req.params.id);

    if (targetId === req.session.user.id) {
        return res.redirect("/admin");
    }

    await userService.deleteUser(targetId);
    res.redirect("/admin");
});

module.exports = router;
