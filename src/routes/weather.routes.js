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

// Resolves what a GET of a weather-showing page (dashboard, weather,
// forecast) should display with no search yet performed this request:
// the user's "open to current location" preference, their saved default
// city, or nothing. Shared so Overview/Weather/Forecast don't each
// reimplement the same fallback chain.
async function resolveDefaultWeather(userId) {
    const prefs = await userService.getPreferences(userId);
    if (prefs.use_geo_on_open) {
        return { weatherInfo: null, favoriteId: null, autoGeo: true };
    }
    if (prefs.default_city) {
        try {
            const weatherInfo = await weatherService.getByCity(prefs.default_city);
            const favorite = await favoritesService.findFavorite(userId, weatherInfo.city);
            return { weatherInfo, favoriteId: favorite?.id || null, autoGeo: false };
        } catch (err) {
            // Default city no longer resolves (typo, renamed, etc.) - fall
            // through to a blank page rather than erroring.
        }
    }
    return { weatherInfo: null, favoriteId: null, autoGeo: false };
}

// The search/geolocation forms on Overview, Weather and Forecast all POST
// to the same two routes below; a hidden "returnView" field says which
// page template to re-render with the result so a search from e.g. the
// Weather page lands back on Weather, not Overview.
const RETURNABLE_VIEWS = new Set(["dashboard", "weather", "forecast"]);
function returnView(body) {
    return RETURNABLE_VIEWS.has(body.returnView) ? body.returnView : "dashboard";
}

// Destructive/list-mutating actions (clear history, add/remove favorite)
// just redirect back to whichever of our own pages the request came from,
// so acting from the History or Favorites page doesn't bounce to Overview.
const REDIRECTABLE_PAGES = new Set(["/dashboard", "/weather", "/forecast", "/favorites", "/history"]);
function redirectBack(req, res, fallback = "/dashboard") {
    const referer = req.get("Referer");
    if (referer) {
        try {
            const { pathname } = new URL(referer);
            if (REDIRECTABLE_PAGES.has(pathname)) {
                return res.redirect(pathname);
            }
        } catch (err) {
            // Malformed/absent referer - fall through to the default.
        }
    }
    res.redirect(fallback);
}

router.get("/dashboard", requireAuth, async (req, res) => {
    if (req.session.user.role === "admin" && !req.session.viewAsUser) {
        return res.redirect("/admin");
    }
    const [{ history, favoritesWeather }, resolved] = await Promise.all([
        loadDashboardExtras(req.session.user.id),
        resolveDefaultWeather(req.session.user.id),
    ]);
    res.render("dashboard", { error: null, history, favoritesWeather, ...resolved });
});

router.get("/weather", requireAuth, async (req, res) => {
    const resolved = await resolveDefaultWeather(req.session.user.id);
    res.render("weather", { error: null, ...resolved });
});

router.get("/forecast", requireAuth, async (req, res) => {
    const resolved = await resolveDefaultWeather(req.session.user.id);
    res.render("forecast", { error: null, weatherInfo: resolved.weatherInfo, autoGeo: resolved.autoGeo });
});

router.get("/favorites", requireAuth, async (req, res) => {
    const favoritesWeather = await loadFavoritesWithWeather(req.session.user.id);
    res.render("favorites", { favoritesWeather });
});

router.get("/history", requireAuth, async (req, res) => {
    const [history, prefs] = await Promise.all([
        historyService.recentForUser(req.session.user.id, 50),
        userService.getPreferences(req.session.user.id),
    ]);
    res.render("history", { history, saveHistory: prefs.save_history });
});

router.post("/weather", requireAuth, weatherLimiter, cityValidators, async (req, res) => {
    const view = returnView(req.body);
    const { history, favoritesWeather } = await loadDashboardExtras(req.session.user.id);
    const validationError = firstErrorMessage(req);
    if (validationError) {
        return res
            .status(400)
            .render(view, { weatherInfo: null, error: validationError, history, favoritesWeather, favoriteId: null, autoGeo: false });
    }

    try {
        const weatherInfo = await weatherService.getByCity(req.body.city);
        const prefs = await userService.getPreferences(req.session.user.id);
        if (prefs.save_history) {
            await historyService.record(req.session.user.id, weatherInfo);
        }
        const favorite = await favoritesService.findFavorite(req.session.user.id, weatherInfo.city);
        const updated = await loadDashboardExtras(req.session.user.id);
        res.render(view, { weatherInfo, error: null, ...updated, favoriteId: favorite?.id || null, autoGeo: false });
    } catch (err) {
        res.status(404).render(view, { weatherInfo: null, error: "City not found.", history, favoritesWeather, favoriteId: null, autoGeo: false });
    }
});

// Renders the full page (like POST /weather) rather than returning JSON.
// The original app returned JSON here and had the client do a bare
// location.reload() on success, which just re-rendered the empty dashboard
// and silently threw the result away. A normal form POST that re-renders
// the page avoids that class of bug entirely.
router.post("/weather/coords", requireAuth, weatherLimiter, async (req, res) => {
    const view = returnView(req.body);
    const { history, favoritesWeather } = await loadDashboardExtras(req.session.user.id);
    const lat = Number(req.body.lat);
    const lon = Number(req.body.lon);

    if (Number.isNaN(lat) || Number.isNaN(lon)) {
        return res
            .status(400)
            .render(view, { weatherInfo: null, error: "Invalid location.", history, favoritesWeather, favoriteId: null, autoGeo: false });
    }

    try {
        const weatherInfo = await weatherService.getByCoords(lat, lon);
        const prefs = await userService.getPreferences(req.session.user.id);
        if (prefs.save_history) {
            await historyService.record(req.session.user.id, weatherInfo);
        }
        const favorite = await favoritesService.findFavorite(req.session.user.id, weatherInfo.city);
        const updated = await loadDashboardExtras(req.session.user.id);
        res.render(view, { weatherInfo, error: null, ...updated, favoriteId: favorite?.id || null, autoGeo: false });
    } catch (err) {
        res.status(500).render(view, {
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
    redirectBack(req, res);
});

router.post("/favorites/add", requireAuth, async (req, res) => {
    const { city, country } = req.body;
    if (city) {
        await favoritesService.add(req.session.user.id, city, country || null);
    }
    redirectBack(req, res);
});

router.post("/favorites/:id/remove", requireAuth, async (req, res) => {
    await favoritesService.remove(req.session.user.id, Number(req.params.id));
    redirectBack(req, res);
});

module.exports = router;
