const express = require("express");
const router = express.Router();

const weatherService = require("../services/weather.service");
const historyService = require("../services/history.service");
const favoritesService = require("../services/favorites.service");
const userService = require("../services/user.service");
const { loadFavoritesWithWeather } = require("../services/dashboardData.service");
const { requireAuth } = require("../middleware/auth");
const { weatherLimiter } = require("../middleware/rateLimit");
const { cityValidators, firstErrorMessage } = require("../middleware/validators");

// Shared data every dashboard render needs besides the searched-for city:
// recent history, and current weather for each favorite (so the "My Cities"
// grid shows live conditions, not just names).
async function loadDashboardExtras(userId) {
    const [history, favoritesWeather] = await Promise.all([
        historyService.recentForUser(userId),
        loadFavoritesWithWeather(userId),
    ]);
    return { history, favoritesWeather };
}

router.get("/dashboard", requireAuth, async (req, res) => {
    if (req.session.user.role === "admin" && !req.session.viewAsUser) {
        return res.redirect("/admin");
    }
    const [{ history, favoritesWeather }, prefs] = await Promise.all([
        loadDashboardExtras(req.session.user.id),
        userService.getPreferences(req.session.user.id),
    ]);

    // "Use current location" needs a browser geolocation prompt, so it's
    // handled client-side (geo.js auto-clicks the location button on load);
    // a default city can be resolved right here on the server instead.
    if (prefs.use_geo_on_open) {
        return res.render("dashboard", {
            weatherInfo: null,
            error: null,
            history,
            favoritesWeather,
            favoriteId: null,
            autoGeo: true,
        });
    }

    if (prefs.default_city) {
        try {
            const weatherInfo = await weatherService.getByCity(prefs.default_city);
            const favorite = await favoritesService.findFavorite(req.session.user.id, weatherInfo.city);
            return res.render("dashboard", {
                weatherInfo,
                error: null,
                history,
                favoritesWeather,
                favoriteId: favorite?.id || null,
                autoGeo: false,
            });
        } catch (err) {
            // Default city no longer resolves (typo, renamed, etc.) - fall
            // through to the normal blank dashboard rather than erroring.
        }
    }

    res.render("dashboard", { weatherInfo: null, error: null, history, favoritesWeather, favoriteId: null, autoGeo: false });
});

router.post("/weather", requireAuth, weatherLimiter, cityValidators, async (req, res) => {
    const { history, favoritesWeather } = await loadDashboardExtras(req.session.user.id);
    const validationError = firstErrorMessage(req);
    if (validationError) {
        return res
            .status(400)
            .render("dashboard", { weatherInfo: null, error: validationError, history, favoritesWeather, favoriteId: null, autoGeo: false });
    }

    try {
        const weatherInfo = await weatherService.getByCity(req.body.city);
        const prefs = await userService.getPreferences(req.session.user.id);
        if (prefs.save_history) {
            await historyService.record(req.session.user.id, weatherInfo);
        }
        const favorite = await favoritesService.findFavorite(req.session.user.id, weatherInfo.city);
        const updated = await loadDashboardExtras(req.session.user.id);
        res.render("dashboard", { weatherInfo, error: null, ...updated, favoriteId: favorite?.id || null, autoGeo: false });
    } catch (err) {
        res.status(404).render("dashboard", { weatherInfo: null, error: "City not found.", history, favoritesWeather, favoriteId: null, autoGeo: false });
    }
});

// Renders the full dashboard (like POST /weather) rather than returning JSON.
// The original app returned JSON here and had the client do a bare
// location.reload() on success, which just re-rendered the empty dashboard
// and silently threw the result away. A normal form POST that re-renders
// the page avoids that class of bug entirely.
router.post("/weather/coords", requireAuth, weatherLimiter, async (req, res) => {
    const { history, favoritesWeather } = await loadDashboardExtras(req.session.user.id);
    const lat = Number(req.body.lat);
    const lon = Number(req.body.lon);

    if (Number.isNaN(lat) || Number.isNaN(lon)) {
        return res
            .status(400)
            .render("dashboard", { weatherInfo: null, error: "Invalid location.", history, favoritesWeather, favoriteId: null, autoGeo: false });
    }

    try {
        const weatherInfo = await weatherService.getByCoords(lat, lon);
        const prefs = await userService.getPreferences(req.session.user.id);
        if (prefs.save_history) {
            await historyService.record(req.session.user.id, weatherInfo);
        }
        const favorite = await favoritesService.findFavorite(req.session.user.id, weatherInfo.city);
        const updated = await loadDashboardExtras(req.session.user.id);
        res.render("dashboard", { weatherInfo, error: null, ...updated, favoriteId: favorite?.id || null, autoGeo: false });
    } catch (err) {
        res.status(500).render("dashboard", {
            weatherInfo: null,
            error: "Could not resolve weather for that location.",
            history,
            favoritesWeather,
            favoriteId: null,
            autoGeo: false,
        });
    }
});

router.post("/history/clear", requireAuth, async (req, res) => {
    await historyService.clearForUser(req.session.user.id);
    res.redirect("/dashboard");
});

router.post("/favorites/add", requireAuth, async (req, res) => {
    const { city, country } = req.body;
    if (city) {
        await favoritesService.add(req.session.user.id, city, country || null);
    }
    res.redirect("/dashboard");
});

router.post("/favorites/:id/remove", requireAuth, async (req, res) => {
    await favoritesService.remove(req.session.user.id, Number(req.params.id));
    res.redirect("/dashboard");
});

module.exports = router;
