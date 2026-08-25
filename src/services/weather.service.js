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
const UV_LEVELS = [
    { max: 2, label: "Low" },
    { max: 5, label: "Moderate" },
    { max: 7, label: "High" },
    { max: 10, label: "Very High" },
    { max: Infinity, label: "Extreme" },
];
const STRONG_WIND_MS = 10.8; // ~Beaufort 6, "strong breeze"
const EXTREME_HEAT_C = 35;
const HEAVY_RAIN_POP = 0.7;
const HIGH_UV = 6;
const HOT_C = 30;
const COMFORTABLE_RANGE = [18, 28];

function uvRiskLabel(uvIndex) {
    return UV_LEVELS.find((level) => uvIndex <= level.max).label;
}

const COMPASS_POINTS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
function degToCompass(deg) {
    if (typeof deg !== "number") return null;
    return COMPASS_POINTS[Math.round(deg / 45) % 8];
}

// Rule-based (no AI/LLM) - just thresholds over data already on the shaped
// weather object, evaluated against the next ~12h of 3-hourly forecast for
// anything forward-looking (rain, storms).
function buildInsights(weather, next12h) {
    const maxPop = next12h.reduce((max, item) => Math.max(max, item.pop || 0), 0);
    const anyThunderstorm = [weather.main, ...next12h.map((h) => h.weather[0].main.toLowerCase())].includes(
        "thunderstorm"
    );
    const rainLikely = weather.main === "rain" || weather.main === "drizzle" || maxPop >= 0.4;

    const alerts = [];
    if (anyThunderstorm) {
        alerts.push({ type: "thunderstorm", severity: "severe", label: "Thunderstorm", message: "Thunderstorms are expected in the next few hours." });
    }
    if (maxPop >= HEAVY_RAIN_POP) {
        alerts.push({ type: "heavy-rain", severity: "warning", label: "Heavy Rain", message: `Rain probability reaches ${Math.round(maxPop * 100)}% in the next 12 hours.` });
    }
    if (weather.temp >= EXTREME_HEAT_C || weather.feels_like >= EXTREME_HEAT_C + 3) {
        alerts.push({ type: "extreme-heat", severity: "warning", label: "Extreme Heat", message: `Feels like ${weather.feels_like}°C - stay hydrated and limit sun exposure.` });
    }
    if (weather.wind >= STRONG_WIND_MS) {
        alerts.push({ type: "strong-wind", severity: "warning", label: "Strong Wind", message: `Sustained wind around ${weather.wind} m/s.` });
    }
    if (weather.airQuality && weather.airQuality.index >= 4) {
        alerts.push({ type: "poor-air-quality", severity: weather.airQuality.index === 5 ? "severe" : "warning", label: "Poor Air Quality", message: `Air quality is "${weather.airQuality.label}" - consider limiting outdoor activity.` });
    }

    const recommendations = [];
    if (rainLikely) {
        recommendations.push({ type: "umbrella", label: "Umbrella Recommended", message: "Rain is likely - bring one along." });
    }
    if (weather.uvIndex !== null && weather.uvIndex >= HIGH_UV) {
        recommendations.push({ type: "sunscreen", label: "Sunscreen Recommended", message: `UV index is ${weather.uvIndex} (${weather.uvRisk}).` });
    }
    if (weather.temp >= HOT_C) {
        recommendations.push({ type: "hydrate", label: "Stay Hydrated", message: `Temperature is ${weather.temp}°C.` });
    }
    if (!rainLikely && !anyThunderstorm && weather.temp >= COMFORTABLE_RANGE[0] && weather.temp <= COMFORTABLE_RANGE[1] && weather.wind < STRONG_WIND_MS) {
        recommendations.push({ type: "outdoor", label: "Good Time for Outdoor Activity", message: "Low rain chance and comfortable temperature." });
    }

    // One plain-language sentence instead of just numbers.
    const summaryParts = [];
    summaryParts.push(
        `${weather.temp}°C and ${weather.description}${weather.city ? ` in ${weather.city}` : ""} right now.`
    );
    if (anyThunderstorm) {
        summaryParts.push("Thunderstorms possible later - keep an eye on the sky.");
    } else if (maxPop >= 0.4) {
        summaryParts.push(`Rain is possible later (${Math.round(maxPop * 100)}% chance) - carry an umbrella if you're heading out.`);
    } else if (weather.temp >= EXTREME_HEAT_C) {
        summaryParts.push("It's a hot one - limit time outdoors during peak heat.");
    } else {
        summaryParts.push("Conditions look settled for the rest of the day.");
    }
    const summary = summaryParts.join(" ");

    return { summary, alerts, recommendations };
}

function shapeWeather(current, forecast, airPollution, uv) {
    const aqi = airPollution?.list?.[0]?.main?.aqi;
    const components = airPollution?.list?.[0]?.components;
    const uvIndex = typeof uv?.value === "number" ? Math.round(uv.value * 10) / 10 : null;

    const weather = {
        city: current.name,
        country: current.sys.country,
        lat: current.coord.lat,
        lon: current.coord.lon,
        temp: Math.round(current.main.temp),
        feels_like: Math.round(current.main.feels_like),
        tempMin: Math.round(current.main.temp_min),
        tempMax: Math.round(current.main.temp_max),
        humidity: current.main.humidity,
        description: current.weather[0].description,
        main: current.weather[0].main.toLowerCase(),
        wind: current.wind.speed,
        windDeg: current.wind.deg ?? null,
        windDirection: degToCompass(current.wind.deg),
        pressure: current.main.pressure,
        visibility: Math.round((current.visibility ?? 10000) / 100) / 10, // metres -> km, 1dp
        icon: current.weather[0].icon,
        observedAt: current.dt,
        uvIndex,
        uvRisk: uvIndex === null ? null : uvRiskLabel(uvIndex),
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

    const { summary, alerts, recommendations } = buildInsights(weather, forecast.list.slice(0, 4));
    weather.summary = summary;
    weather.alerts = alerts;
    weather.recommendations = recommendations;
    return weather;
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

    const [forecast, airPollution, uv] = await Promise.all([
        trackedGet("/forecast", `${BASE_URL}/forecast`, { lat, lon, appid: API_KEY, units: "metric" }),
        trackedGet("/air_pollution", `${BASE_URL}/air_pollution`, { lat, lon, appid: API_KEY }).catch(() => null),
        // Legacy UV endpoint - not on every API key/plan, so a failure here
        // just means no UV data rather than a broken weather request.
        trackedGet("/uvi", `${BASE_URL}/uvi`, { lat, lon, appid: API_KEY }).catch(() => null),
    ]);

    const result = shapeWeather(current.data, forecast.data, airPollution?.data, uv?.data);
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
