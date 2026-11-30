# New Indian Group of Colleges — Student, Fee, Document & Referral Platform

Monorepo containing:
- `backend/` — Node.js + Express + TypeScript + Prisma + PostgreSQL API
- `admin-web/` — React + Vite + TypeScript + Tailwind Admin Panel (includes `/reset-password` web page)
- `student-app/` — React Native (Expo) + TypeScript Student Mobile App
- `deploy/` — Nginx, PM2, and nightly backup scripts for Hostinger KVM 2

## Local Setup

1. **PostgreSQL Database (`backend/.env`):**
   Update `DATABASE_URL` in `backend/.env` with your PostgreSQL username & password, then run:
   ```bash
   cd backend
   npx prisma migrate dev --name init
   npx prisma db seed
   npm run dev
   ```

2. **Admin Web Panel (`admin-web/`):**
   ```bash
   cd admin-web
   npm run dev
   ```
   Default seeded logins:
   - Super Admin: `admin@newindiancolleges.edu.in` / `Admin@123`
   - Polytechnic Staff: `nipc.staff@newindiancolleges.edu.in` / `Staff@123`

3. **Student Mobile App (`student-app/`):**
   ```bash
   cd student-app
   EXPO_PUBLIC_API_URL="http://localhost:5000/api" npm start
   ```
