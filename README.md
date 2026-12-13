# Nexora

Developer Social Platform built with **Spring Boot 4** (Java 17, MySQL, Spring Security + JWT, STOMP WebSockets) and **React 19 + Vite + Tailwind CSS**.

---

## Features

- **Authentication & Roles**: JWT login/registration, role-based access (`USER` / `ADMIN`), account lock & soft-delete enforcement, and 6-digit OTP Forgot Password reset.
- **Developer Profiles & Gamification**: Bio, avatar upload (stored in MySQL `LONGBLOB`), GitHub & Portfolio links, DevScore (`+10` per follower, `+5` per project like, `+5` per skill endorsement), automatic badges (`NONE` -> `BRONZE` 50 -> `SILVER` 100 -> `GOLD` 200), and Leaderboard.
- **Skills & Endorsements**: Add/remove skills with 1–5 proficiency levels and endorse peers.
- **Projects, Likes, Bookmarks & Threaded Comments**: Create/edit/delete projects with DB-backed image upload, search & filter by tech stack, sort by Latest or Most Liked, paginated feed, bookmarking, like/unlike toggle, dedicated project detail view, and nested comment replies.
- **Real-Time Chat & Notifications**: 1-to-1 private messaging over STOMP/SockJS with live online presence, typing indicators, read receipts, unread badges, and live Notification Bell alerts.
- **Activity Feed**: Real-time log of project creations, likes, follows, and badge milestones.
- **Admin Dashboard**: Platform analytics, user block/unblock/soft-delete/hard-delete, and project moderation.

---

## Project Structure

```text
nexora/
├── nexora-backend/     # Spring Boot 4 REST + WebSocket API & MySQL JPA
└── nexora-frontend/    # React 19 + Vite + Tailwind CSS SPA
```

---

## Running Locally

### 1. MySQL Database
Ensure MySQL is running on `localhost:3306` and create the schema:
```sql
CREATE DATABASE IF NOT EXISTS nexora;
```

### 2. Environment Variables
Copy the example `.env.example` files and fill in your local values (`.env` files are gitignored):
- Backend: copy `nexora-backend/.env.example` to `nexora-backend/.env` (`DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `CORS_ALLOWED_ORIGINS`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`).
- Frontend: copy `nexora-frontend/.env.example` to `nexora-frontend/.env` (`VITE_API_URL`, `VITE_WS_URL`).

### 3. Backend (`nexora-backend`)
```powershell
cd nexora-backend
mvn spring-boot:run
```
- Runs on **`http://localhost:8080`**
- Run tests: `mvn test`

### 4. Frontend (`nexora-frontend`)
```powershell
cd nexora-frontend
npm install
npm run dev
```
- Runs on **`http://localhost:3000`** (`npm start` also runs Vite on port `3000`).
- Build for production: `npm run build`
