const express = require("express");
const router = express.Router();

const historyService = require("../services/history.service");
const favoritesService = require("../services/favorites.service");
const { loadFavoritesWithWeather } = require("../services/dashboardData.service");
const { requireAuth } = require("../middleware/auth");

router.get("/map", requireAuth, async (req, res) => {
    const favoritesWeather = await loadFavoritesWithWeather(req.session.user.id);
    const pins = favoritesWeather.filter((f) => f.weather);
    res.render("map", { pins });
});

router.get("/analytics", requireAuth, async (req, res) => {
    const userId = req.session.user.id;
    const [stats, topCities, searchesPerDay, favorites] = await Promise.all([
        historyService.statsForUser(userId),
        historyService.topCities(5, userId),
        historyService.searchesPerDay(14, userId),
        favoritesService.listForUser(userId),
    ]);
    res.render("analytics", { stats, topCities, searchesPerDay, favoriteCount: favorites.length });
});

router.get("/help", requireAuth, (req, res) => {
    res.render("help");
});

module.exports = router;
