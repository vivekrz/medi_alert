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

- To deploy the backend, open the Render Blueprint flow for `vivekrz/medi_alert` and create the services from `render.yaml`. This provisions the API and PostgreSQL database.
- In the Vercel frontend project, add `BACKEND_URL` with the deployed Render API URL (for example, `https://your-api-service.onrender.com`) and redeploy. The Vercel API proxy keeps authentication cookies same-origin with the frontend.
- Set a strong `JWT_SECRET`, production `CORS_ORIGIN`, and serve HTTPS.
- Add a production email provider and persistent push notification delivery service.
- Password reset links are logged server-side in development because no email provider is configured.
- The included free-tier blueprint is for demos only: free services can sleep and database availability/retention is limited. Do not store real patient data or rely on its reminders for medical care; choose persistent paid hosting and review applicable privacy/security obligations before real use.
