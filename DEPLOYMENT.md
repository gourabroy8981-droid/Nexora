# Nexora Free Production Deployment & Mobile App Guide

Everything in this repository is pre-configured for **100% free** cloud deployment plus **PWA / Android APK** mobile support.

---

## 1. Free MySQL Database (Aiven)
1. Create a free account at [aiven.io](https://aiven.io/) (no credit card required) and launch a **MySQL Free Plan**.
2. Copy the connection details (`Host`, `Port`, `Database`, `User`, `Password`).
3. Build your JDBC URL:
   ```text
   jdbc:mysql://<HOST>:<PORT>/<DB_NAME>?useSSL=true&serverTimezone=UTC&allowPublicKeyRetrieval=true
   ```

---

## 2. Free Backend Hosting (Render — Docker)
This repo includes `render.yaml` and `nexora-backend/Dockerfile` (tuned with `-XX:+UseSerialGC -XX:MaxRAMPercentage=75.0` for 512MB free containers) plus a public `/api/health` endpoint.

1. Push your code to GitHub (`dev` or `main`).
2. Go to [render.com](https://render.com/) -> **New +** -> **Blueprint** (or **Web Service** using Docker with Root Directory `nexora-backend`).
3. Set the required Environment Variables (see `nexora-backend/.env.example`):
   - `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`
   - `JWT_SECRET` (auto-generated in `render.yaml` or set a 32+ char secret)
   - `CORS_ALLOWED_ORIGINS` = `https://<your-app>.vercel.app`
   - `GOOGLE_CLIENT_ID`
   - `ADMIN_EMAIL`, `ADMIN_PASSWORD`
   - `MAIL_USERNAME`, `MAIL_PASSWORD` (Gmail App Password for OTP emails)
4. **Prevent Cold Starts (Optional, Free)**: Create a free monitor on [uptimerobot.com](https://uptimerobot.com/) pinging `https://<your-backend>.onrender.com/api/health` every 10 minutes.

---

## 3. Free Frontend Hosting (Vercel)
`nexora-frontend/vercel.json` is already configured for SPA client-side routing.

1. Go to [vercel.com](https://vercel.com/) -> **Add New Project** -> Import your GitHub repository.
2. Configure:
   - **Root Directory**: `nexora-frontend`
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Set Environment Variables (see `nexora-frontend/.env.example`):
   - `VITE_API_URL` = `https://<your-backend>.onrender.com/api`
   - `VITE_WS_URL` = `https://<your-backend>.onrender.com/ws`
   - `VITE_GOOGLE_CLIENT_ID` = `<same Google Client ID as backend>`
   - *(Optional for WebRTC calls on strict networks)*: `VITE_TURN_URL`, `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` (e.g. from Metered.ca free tier).
4. **Google OAuth**: Add `https://<your-app>.vercel.app` under **Authorized JavaScript origins** in Google Cloud Console.

---

## 4. Mobile App (Android & iOS)
- **Built-in PWA (Ready immediately)**: `manifest.json`, `sw.js`, icons, and the **Get App** modal in `Navbar.jsx` are already active. On HTTPS (Vercel), users can install Nexora directly from Android Chrome or iOS Safari ("Add to Home Screen").
- **Android APK / Play Store**: Paste your live Vercel URL into [pwabuilder.com](https://www.pwabuilder.com/) to package a free signed Android `.apk` / `.aab`.
