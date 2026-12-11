# MediCare

A full-stack medicine reminder and caregiver management platform.

## Stack

- React + Vite
- Express REST API
- Prisma ORM
- SQLite for local development (portable and requires no database server)
- bcrypt password hashing and HTTP-only JWT cookies

## Setup

```powershell
npm install --prefix backend
npm install --prefix frontend
npm install
$env:Path = "C:\Program Files\nodejs;" + $env:Path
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

- Set a strong `JWT_SECRET` and production `CORS_ORIGIN`.
- Set `NODE_ENV=production` and serve HTTPS.
- Replace the SQLite datasource with PostgreSQL and update `DATABASE_URL` before production use.
- Add a production email provider and persistent push notification delivery service.
- Password reset links are logged server-side in development because no email provider is configured.
