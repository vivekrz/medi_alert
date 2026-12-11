# MediCare

A full-stack medicine reminder and caregiver management platform.

## Stack

- React + Vite
- Express REST API
- Prisma ORM
- PostgreSQL database
- bcrypt password hashing and HTTP-only JWT cookies

## Setup

Create a PostgreSQL database, copy `backend/.env.example` to `backend/.env`, and set `DATABASE_URL` and a long random `JWT_SECRET`. Then run:

```powershell
npm install
npm install --prefix frontend
npm install --prefix backend
npm run db:generate --prefix backend
npm run db:migrate --prefix backend
npm run db:seed --prefix backend
npm run dev
```

Open `http://localhost:5173`.

Demo credentials are created only by the seed command:

- Patient: `patient@medicare.demo`
- Caregiver: `caregiver@medicare.demo`
- Password: `Password123!`

## Security and deployment

- The Render service builds and serves both the frontend and Express API from one URL, with the existing Render PostgreSQL database. Deploy from the `main` branch using the included Blueprint in `render.yaml`.
- The Render service applies production Prisma migrations on startup. Set a strong `JWT_SECRET` and keep `DATABASE_URL` private.
- Free Render web services sleep after 15 minutes without traffic, and free PostgreSQL databases expire after 30 days. The missed-dose job runs only while the web service is awake. This setup is for demos only; do not store real patient data or rely on it for medical reminders.
- Add a production email provider and persistent push notification delivery service.
- Password reset links are logged server-side in development because no email provider is configured.
