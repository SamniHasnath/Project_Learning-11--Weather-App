# 🌦️ WeatherView

A full-stack weather dashboard with authentication, role-based access control, and Postgres persistence. Every user gets a personal dashboard with live weather, forecasts, favorites, search history, and a map — admins get a full site-management panel on top.

Built with **Node.js**, **Express 5**, **EJS** (server-rendered, no frontend framework/build step), and **PostgreSQL**, backed by the **OpenWeatherMap API**.
<img width="806" height="562" alt="image" src="https://github.com/user-attachments/assets/c4273da3-6f6b-4bf7-ac47-ff3438a2b2d0" />
<img width="1503" height="682" alt="image" src="https://github.com/user-attachments/assets/c6472f5e-4701-4248-afd8-2658ce8d1e92" />
<img width="1482" height="690" alt="image" src="https://github.com/user-attachments/assets/b109b11b-ccfc-4901-a9b0-10338ba8c453" />
<img width="525" height="692" alt="image" src="https://github.com/user-attachments/assets/ea9f1b93-1676-4791-bd94-a1235f267485" />



---

## Features

### For every user
- **Live weather** — current conditions, feels-like, min/max, humidity, wind (speed + direction), visibility, pressure, UV index (best-effort), sunrise/sunset gauge, and air quality (AQI + PM2.5/O₃/SO₂) for any searched city
- **Forecast** — next-24-hours strip, 5-day forecast, and a server-rendered 5-day temperature trend chart (inline SVG, no chart library)
- **Smart Weather Summary** — a plain-language one-line summary of the day, generated with simple rule-based logic (no AI/LLM call)
- **Weather Alerts & Recommendations** — rule-based callouts (thunderstorm, heavy rain, extreme heat, strong wind, poor air quality) and suggestions (umbrella, sunscreen, hydration, good-for-outdoors), derived from the same weather data
- **Favorites** — pin cities from anywhere in the app, or add one directly from the Favorites page; each card shows live temp, icon, and condition, and gracefully shows "Unavailable" if a city's weather can't be fetched
- **Search history** — up to 50 recent unique cities, each with last temperature and searched-at timestamp; re-run a search with one click; a dedicated Save-History on/off toggle
- **Interactive map** — Leaflet map of your favorite cities, with the current temperature shown directly on each marker and a weather-condition popup on click
- **Personal analytics** — total searches, favorite count, top city, a 14-day searches-per-day chart, and a most-searched-cities breakdown
- **Settings** — theme (dark/light) and °C/°F (both persisted client-side), default city / open-to-current-location, notification preferences, privacy controls (clear history & favorites, delete account), and password change
- **°C/°F and dark/light mode** — instant client-side toggling, no server round-trip; every temperature carries its raw Celsius value so unit switching is free

### For admins
- Site-wide dashboard: user counts, total searches, API request volume (with a 7-day chart), recent activity feed
- User management: search/filter, promote/demote role, activate/disable, delete (self-lockout is prevented)
- Weather activity, analytics, and API-monitoring views across all users
- Full activity log with search/filter and clear
- Site settings: site name, maintenance mode (locks out non-admins with a friendly page)
- "View as User" — browse the app as a regular user would without changing your actual role

### Platform
- Email/password auth with `bcryptjs`, sessions stored in Postgres (`connect-pg-simple`), 7-day cookie
- Role-based access control (`user` / `admin`) enforced server-side on every protected route
- Rate limiting on auth and weather endpoints; Helmet CSP (self-hosted Leaflet assets, no third-party script CDN); CORS locked to the app's own origin
- Server-side weather response caching (10 min) to stay well under OpenWeatherMap's free-tier limits, plus every real outbound API call logged for the admin API-monitoring page
- Custom Yes/No confirm dialog (not the browser's native `confirm()`) guarding every destructive action — logout, clearing history, deleting an account, etc.

---

## Tech stack

| Layer | Choice |
|---|---|
| Runtime / framework | Node.js, Express 5 |
| Views | EJS (server-rendered), vanilla CSS + JS (no build step, no frontend framework) |
| Database | PostgreSQL 16 (via Docker Compose), `pg` |
| Sessions | `express-session` + `connect-pg-simple` |
| Auth | `bcryptjs` |
| Validation | `express-validator` |
| Security | `helmet`, `express-rate-limit`, `cors` |
| Weather data | OpenWeatherMap API via `axios`, cached with `node-cache` |
| Map | Leaflet (self-hosted, not CDN-loaded) |
| Dev tooling | `nodemon` |

---

## Project structure

```text
weather-app/
├── index.js                     # entry point - loads .env, starts src/app.js
├── docker-compose.yml           # local Postgres container
├── src/
│   ├── app.js                   # Express app: middleware, security, routing, error handling
│   ├── config/db.js             # pg Pool
│   ├── db/
│   │   ├── schema.sql           # run once against a fresh database
│   │   └── seedAdmin.js         # creates/promotes the first admin account
│   ├── middleware/               # auth guards, rate limiters, request validators
│   ├── routes/                   # auth, weather/dashboard, admin, settings, misc pages
│   └── services/                 # weather API client, users, favorites, history, logs, site settings
├── views/
│   ├── partials/                 # <head>, sidebar (nav + icon sprite)
│   ├── auth/                     # login, register
│   ├── admin*.ejs                # admin dashboard, users, activity, analytics, API monitoring, logs, settings
│   ├── dashboard.ejs             # Overview - the combined "everything at once" view
│   ├── weather.ejs, forecast.ejs, favorites.ejs, history.ejs, map.ejs, analytics.ejs
│   └── settings.ejs, profile.ejs, help.ejs, landing.ejs, error.ejs
└── public/
    ├── css/style.css             # single stylesheet, CSS custom properties for theming
    └── js/                       # theme toggle, unit toggle, geolocation, map, confirm dialog
```

---

## Getting started

### Prerequisites
- Node.js 18+
- Docker (for the local Postgres container) — or any Postgres 14+ instance you point `DATABASE_URL` at
- A free [OpenWeatherMap API key](https://openweathermap.org/api)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy the example file and fill in your own values:
```bash
cp .env.example .env
```

| Variable | Purpose |
|---|---|
| `PORT` | Port the server listens on (default `3000`) |
| `NODE_ENV` | `development` or `production` (affects cookie security, CSP, HTTPS upgrade) |
| `SESSION_SECRET` | Long random string used to sign the session cookie |
| `ALLOWED_ORIGIN` | Origin allowed by CORS (default `http://localhost:3000`) |
| `DATABASE_URL` | Postgres connection string (matches `docker-compose.yml` by default) |
| `OPENWEATHER_API_KEY` | Your OpenWeatherMap API key |
| `ADMIN_EMAIL` / `ADMIN_SEED_PASSWORD` | Used only by `npm run seed:admin` to create/promote the first admin |

### 3. Start the database
```bash
docker compose up -d
```
This runs Postgres 16 in a container, exposed on host port **5433** (not 5432, in case something else on your machine already uses it).

### 4. Create the schema
```bash
docker exec -i weather-app-db psql -U weather_app -d weather_app < src/db/schema.sql
```

### 5. Create your admin account
```bash
npm run seed:admin
```
This creates (or promotes, if it already exists) the user identified by `ADMIN_EMAIL` in `.env` to the `admin` role.

### 6. Run the app
```bash
npm run dev      # nodemon, auto-restarts on file changes
# or
npm start        # plain node
```

Visit **http://localhost:3000**.

---

## How it works

1. Register or log in — sessions are stored in Postgres, so they survive server restarts.
2. Search a city (or allow location access) to see current conditions, forecast, alerts, and recommendations.
3. Star a city to favorite it; it then shows live weather in **My Cities**, on the **Favorites** page, and as a marker on the **Map**.
4. Every search is recorded to **History** (unless you've turned that off), capped at your 50 most recent unique cities.
5. Admins get an additional `/admin` section for managing users, watching site-wide activity, and monitoring outbound API usage — all gated by `requireRole("admin")` on the server, not just hidden in the UI.

---

## Available scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the app with nodemon (auto-restart on changes) |
| `npm start` | Start the app with plain `node` |
| `npm run seed:admin` | Create or promote the admin account from `.env` |

---

## Author

**N. F. Samni Hasnath**

Built as a capstone project to practice full-stack development: authentication, role-based access control, relational data modeling, third-party API integration, and server-rendered UI — without leaning on a frontend framework or a chart library.

## License

Open for learning, modification, and personal use.
