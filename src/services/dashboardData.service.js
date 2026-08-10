const weatherService = require("./weather.service");
const favoritesService = require("./favorites.service");

// Shared by the dashboard's "My Cities" grid and the Map page - both need
// each favorite paired with its current weather (including lat/lon).
async function loadFavoritesWithWeather(userId) {
    const favorites = await favoritesService.listForUser(userId);
    const results = await Promise.allSettled(favorites.map((f) => weatherService.getByCity(f.city)));
    return results.map((result, i) => ({
        id: favorites[i].id,
        city: favorites[i].city,
        weather: result.status === "fulfilled" ? result.value : null,
    }));
}

module.exports = { loadFavoritesWithWeather };
