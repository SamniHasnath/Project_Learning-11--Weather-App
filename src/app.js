const path = require("path");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const session = require("express-session");
const pgSession = require("connect-pg-simple")(session);

const pool = require("./config/db");
const siteSettingsService = require("./services/siteSettings.service");
const authRoutes = require("./routes/auth.routes");
const weatherRoutes = require("./routes/weather.routes");
const adminRoutes = require("./routes/admin.routes");
const settingsRoutes = require("./routes/settings.routes");
const pagesRoutes = require("./routes/pages.routes");

const app = express();

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "..", "views"));
app.set("trust proxy", 1);

app.use(
    helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                styleSrc: ["'self'", "https://fonts.googleapis.com"],
                fontSrc: ["'self'", "https://fonts.gstatic.com"],
                imgSrc: ["'self'", "https://openweathermap.org", "https://*.tile.openstreetmap.org", "data:"],
                scriptSrc: ["'self'"],
                // Helmet's default directive forces http->https redirects,
                // which breaks plain-HTTP localhost dev. Only want it in prod.
                upgradeInsecureRequests: process.env.NODE_ENV === "production" ? [] : null,
            },
        },
    })
);
app.use(
    cors({
        origin: process.env.ALLOWED_ORIGIN || "http://localhost:3000",
    })
);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));
// Self-hosted so the CSP script/style-src can stay locked to 'self' - no
// third-party CDN for the map library.
app.use("/vendor/leaflet", express.static(path.join(__dirname, "..", "node_modules", "leaflet", "dist")));

app.use(
    session({
        store: new pgSession({ pool, createTableIfMissing: true }),
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            maxAge: 7 * 24 * 60 * 60 * 1000,
        },
    })
);

// Makes the logged-in user (or null) available in every EJS view without
// threading it through each render() call.
app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    res.locals.viewAsUser = req.session.viewAsUser || false;
    next();
});

app.use(async (req, res, next) => {
    const settings = await siteSettingsService.get();
    res.locals.siteName = settings.siteName;

    const isAdmin = res.locals.user?.role === "admin";
    const exemptPath = req.path === "/login" || req.path === "/logout";
    if (settings.maintenanceMode && !isAdmin && !exemptPath) {
        return res.status(503).render("error", {
            title: "Under Maintenance",
            message: `${settings.siteName} is currently undergoing maintenance. Please check back soon.`,
            user: res.locals.user,
        });
    }
    next();
});

app.get("/", (req, res) => {
    if (req.session.user) {
        return res.redirect("/dashboard");
    }
    res.render("landing");
});

app.use(authRoutes);
app.use(weatherRoutes);
app.use("/admin", adminRoutes);
app.use(settingsRoutes);
app.use(pagesRoutes);

app.use((req, res) => {
    res.status(404).render("error", { title: "Not Found", message: "That page doesn't exist.", user: res.locals.user });
});

app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).render("error", { title: "Server Error", message: "Something went wrong.", user: res.locals.user });
});

module.exports = app;
