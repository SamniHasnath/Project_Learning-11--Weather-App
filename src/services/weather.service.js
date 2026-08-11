const axios = require("axios");
const NodeCache = require("node-cache");
const apiLogService = require("./apiLog.service");

const API_KEY = process.env.OPENWEATHER_API_KEY;
const BASE_URL = "https://api.openweathermap.org/data/2.5";

// Weather doesn't change meaningfully minute to minute, so caching for a
// few minutes cuts duplicate calls (repeat searches, popular cities) well
// under OpenWeatherMap's free-tier rate limit.
const cache = new NodeCache({ stdTTL: 10 * 60 });

const AQI_LABELS = ["", "Good", "Fair", "Moderate", "Poor", "Very Poor"];

function shapeWeather(current, forecast, airPollution) {
    const aqi = airPollution?.list?.[0]?.main?.aqi;
    const components = airPollution?.list?.[0]?.components;
    return {
        city: current.name,
        country: current.sys.country,
        lat: current.coord.lat,
        lon: current.coord.lon,
        temp: Math.round(current.main.temp),
        feels_like: Math.round(current.main.feels_like),
        humidity: current.main.humidity,
        description: current.weather[0].description,
        main: current.weather[0].main.toLowerCase(),
        wind: current.wind.speed,
        pressure: current.main.pressure,
        visibility: Math.round((current.visibility ?? 10000) / 100) / 10, // metres -> km, 1dp
        icon: current.weather[0].icon,
        // Unix seconds + the city's UTC offset (seconds), so the view can
        // render sunrise/sunset in the searched city's local time rather
        // than the server's.
        sunrise: current.sys.sunrise,
        sunset: current.sys.sunset,
        timezoneOffset: current.timezone,
        airQuality: aqi
            ? {
                  index: aqi,
                  label: AQI_LABELS[aqi],
                  pm2_5: components ? Math.round(components.pm2_5) : null,
                  o3: components ? Math.round(components.o3) : null,
                  so2: components ? Math.round(components.so2) : null,
              }
            : null,
        // Free-tier forecast endpoint returns 3-hourly data for 5 days;
        // one entry per day (midday) gives a clean daily strip.
        daily: forecast.list.filter((item) => item.dt_txt.includes("12:00:00")),
        // Next 24h at the same 3-hourly resolution the API already returns.
        hourly: forecast.list.slice(0, 8),
    };
}

// Logs every real outbound OpenWeatherMap call (never cache hits) for the
// admin API Monitoring page. Logging failures never break a weather
// request - they're swallowed with .catch(() => {}).
async function trackedGet(endpoint, url, params) {
    const start = Date.now();
    try {
        const response = await axios.get(url, { params });
        apiLogService.record({ endpoint, success: true, durationMs: Date.now() - start }).catch(() => {});
        return response;
    } catch (err) {
        apiLogService.record({ endpoint, success: false, durationMs: Date.now() - start }).catch(() => {});
        throw err;
    }
}

async function fetchBundle({ cacheKey, currentRequest }) {
    const cached = cache.get(cacheKey);
    if (cached) return cached;

    const current = await currentRequest();
    const { lat, lon } = current.data.coord;

    const [forecast, airPollution] = await Promise.all([
        trackedGet("/forecast", `${BASE_URL}/forecast`, { lat, lon, appid: API_KEY, units: "metric" }),
        trackedGet("/air_pollution", `${BASE_URL}/air_pollution`, { lat, lon, appid: API_KEY }).catch(() => null),
    ]);

    const result = shapeWeather(current.data, forecast.data, airPollution?.data);
    cache.set(cacheKey, result);
    return result;
}

function getByCity(city) {
    const normalized = city.trim().toLowerCase();
    return fetchBundle({
        cacheKey: `city:${normalized}`,
        currentRequest: () =>
            trackedGet("/weather", `${BASE_URL}/weather`, { q: city, appid: API_KEY, units: "metric" }),
    });
}

function getByCoords(lat, lon) {
    const normalized = `${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`;
    return fetchBundle({
        cacheKey: `coords:${normalized}`,
        currentRequest: () =>
            trackedGet("/weather", `${BASE_URL}/weather`, { lat, lon, appid: API_KEY, units: "metric" }),
    });
}

module.exports = { getByCity, getByCoords };
