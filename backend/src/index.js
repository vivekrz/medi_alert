import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import cron from "node-cron";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { PrismaClient, Role, RelationshipStatus, DoseStatus } from "@prisma/client";

const app = express();
const prisma = new PrismaClient();
const PORT = process.env.PORT || 4000;
const frontendDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../frontend/dist");
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET && process.env.NODE_ENV === "production") {
  throw new Error("JWT_SECRET must be configured in production");
}
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

app.use(helmet());
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173", credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(express.static(frontendDist));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true });
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 7 * 24 * 60 * 60 * 1000 };

function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, JWT_SECRET, { expiresIn: "7d" });
}

async function auth(req, res, next) {
  try {
    const token = req.cookies.medcare_token;
    if (!token) return res.status(401).json({ message: "Authentication required" });
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) return res.status(401).json({ message: "User no longer exists" });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired session" });
  }
}

async function authorizedPatientIds(user) {
  if (user.role === Role.PATIENT) return [user.id];
  const links = await prisma.caregiverRelationship.findMany({
    where: { caregiverId: user.id, status: RelationshipStatus.ACCEPTED },
    select: { patientId: true }
  });
  return links.map((link) => link.patientId);
}

async function canManagePatient(user, patientId) {
  if (user.role === Role.PATIENT) return user.id === patientId;
  if (user.role !== Role.CAREGIVER) return false;
  return Boolean(await prisma.caregiverRelationship.findFirst({
    where: { patientId, caregiverId: user.id, status: RelationshipStatus.ACCEPTED }
  }));
}

function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, timezone: user.timezone, avatarUrl: user.avatarUrl };
}

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) return res.status(400).json({ message: "Validation failed", errors: result.error.flatten() });
    req.body = result.data;
    next();
  };
}

app.post("/api/auth/register", authLimiter, validate(z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(8).max(128),
  role: z.enum(["PATIENT", "CAREGIVER"])
})), async (req, res, next) => {
  try {
    const existing = await prisma.user.findUnique({ where: { email: req.body.email } });
    if (existing) return res.status(409).json({ message: "An account with this email already exists" });
    const user = await prisma.user.create({
      data: {
        name: req.body.name,
        email: req.body.email,
        role: req.body.role,
        passwordHash: await bcrypt.hash(req.body.password, 12),
        ...(req.body.role === "PATIENT" ? { patientProfile: { create: {} } } : {})
      }
    });
    res.cookie("medcare_token", signToken(user), cookieOptions);
    res.status(201).json({ user: publicUser(user) });
  } catch (error) { next(error); }
});

app.post("/api/auth/login", authLimiter, validate(z.object({
  email: z.string().email().transform((value) => value.toLowerCase()),
  password: z.string().min(1)
})), async (req, res) => {
  const user = await prisma.user.findUnique({ where: { email: req.body.email } });
  if (!user || !(await bcrypt.compare(req.body.password, user.passwordHash))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
  res.cookie("medcare_token", signToken(user), cookieOptions);
  res.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("medcare_token", { ...cookieOptions, maxAge: undefined });
  res.json({ message: "Logged out" });
});

app.get("/api/auth/me", auth, (req, res) => res.json({ user: publicUser(req.user) }));

app.post("/api/auth/forgot-password", authLimiter, validate(z.object({ email: z.string().email() })), async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { email: req.body.email.toLowerCase() } });
    if (user) {
      const rawToken = crypto.randomBytes(32).toString("hex");
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: crypto.createHash("sha256").update(rawToken).digest("hex"), expiresAt: new Date(Date.now() + 30 * 60 * 1000) }
      });
      console.log(`Password reset token for ${user.email}: ${rawToken}`);
    }
    res.json({ message: "If an account exists, password reset instructions have been sent" });
  } catch (error) { next(error); }
});

app.post("/api/auth/reset-password", authLimiter, validate(z.object({
  token: z.string().min(32),
  password: z.string().min(8).max(128)
})), async (req, res, next) => {
  try {
    const tokenHash = crypto.createHash("sha256").update(req.body.token).digest("hex");
    const record = await prisma.passwordResetToken.findFirst({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } }
    });
    if (!record) return res.status(400).json({ message: "Reset link is invalid or expired" });
    await prisma.$transaction([
      prisma.user.update({ where: { id: record.userId }, data: { passwordHash: await bcrypt.hash(req.body.password, 12) } }),
      prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } })
    ]);
    res.json({ message: "Password has been reset" });
  } catch (error) { next(error); }
});

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.use("/api", auth);

app.get("/api/medicines", async (req, res, next) => {
  try {
    const patientIds = await authorizedPatientIds(req.user);
    const includeArchived = req.query.status === "inactive";
    const search = typeof req.query.search === "string" ? req.query.search : "";
    const medicines = await prisma.medicine.findMany({
      where: {
        patientId: { in: patientIds },
        ...(search ? { name: { contains: search } } : {}),
        ...(req.query.status ? { archived: includeArchived } : {})
      },
      include: { schedules: true },
      orderBy: { updatedAt: "desc" }
    });
    res.json({ medicines });
  } catch (error) { next(error); }
});

app.post("/api/medicines", validate(z.object({
  patientId: z.string().optional(),
  name: z.string().trim().min(1).max(120),
  dosageAmount: z.string().trim().min(1).max(50),
  dosageUnit: z.string().trim().min(1).max(30),
  instructions: z.string().max(500).optional(),
  prescribingDoctor: z.string().max(120).optional(),
  notes: z.string().max(1000).optional(),
  startDate: z.string().datetime(),
  endDate: z.string().datetime().optional()
})), async (req, res, next) => {
  try {
    const patientId = req.body.patientId || (req.user.role === "PATIENT" ? req.user.id : null);
    if (!patientId || !(await canManagePatient(req.user, patientId))) return res.status(403).json({ message: "Not authorized for this patient" });
    const medicine = await prisma.medicine.create({
      data: {
        patientId, name: req.body.name, dosageAmount: req.body.dosageAmount, dosageUnit: req.body.dosageUnit,
        instructions: req.body.instructions, prescribingDoctor: req.body.prescribingDoctor,
        notes: req.body.notes, startDate: new Date(req.body.startDate),
        endDate: req.body.endDate ? new Date(req.body.endDate) : null
      }
    });
    res.status(201).json({ medicine });
  } catch (error) { next(error); }
});

app.put("/api/medicines/:id", validate(z.object({
  name: z.string().trim().min(1).max(120).optional(),
  dosageAmount: z.string().trim().min(1).max(50).optional(),
  dosageUnit: z.string().trim().min(1).max(30).optional(),
  instructions: z.string().max(500).optional(),
  prescribingDoctor: z.string().max(120).optional(),
  notes: z.string().max(1000).optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().nullable().optional(),
  archived: z.boolean().optional()
}).refine((value) => Object.keys(value).length > 0, "At least one field is required")), async (req, res, next) => {
  try {
    const medicine = await prisma.medicine.findUnique({ where: { id: req.params.id } });
    if (!medicine || !(await canManagePatient(req.user, medicine.patientId))) return res.status(403).json({ message: "Medicine not found or not authorized" });
    const updated = await prisma.medicine.update({
      where: { id: medicine.id },
      data: {
        ...req.body,
        ...(req.body.startDate ? { startDate: new Date(req.body.startDate) } : {}),
        ...(req.body.endDate ? { endDate: new Date(req.body.endDate) } : {}),
        ...(req.body.endDate === null ? { endDate: null } : {})
      }
    });
    res.json({ medicine: updated });
  } catch (error) { next(error); }
});

app.delete("/api/medicines/:id", async (req, res, next) => {
  try {
    const medicine = await prisma.medicine.findUnique({ where: { id: req.params.id } });
    if (!medicine || !(await canManagePatient(req.user, medicine.patientId))) return res.status(403).json({ message: "Medicine not found or not authorized" });
    await prisma.medicine.update({ where: { id: medicine.id }, data: { archived: true } });
    res.status(204).send();
  } catch (error) { next(error); }
});

app.post("/api/schedules", validate(z.object({
  medicineId: z.string(),
  times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1).max(12),
  frequency: z.string().min(1).max(100),
  active: z.boolean().optional()
})), async (req, res, next) => {
  try {
    const medicine = await prisma.medicine.findUnique({ where: { id: req.body.medicineId } });
    if (!medicine || !(await canManagePatient(req.user, medicine.patientId))) return res.status(403).json({ message: "Not authorized for this medicine" });
    const schedule = await prisma.medicationSchedule.create({
      data: { medicineId: medicine.id, timesJson: JSON.stringify(req.body.times), frequency: req.body.frequency, active: req.body.active ?? true }
    });
    await generateDosesForSchedule(schedule);
    res.status(201).json({ schedule: serializeSchedule(schedule) });
  } catch (error) { next(error); }
});

app.get("/api/schedules", async (req, res, next) => {
  try {
    const patientIds = await authorizedPatientIds(req.user);
    const schedules = await prisma.medicationSchedule.findMany({
      where: { medicine: { patientId: { in: patientIds } } },
      include: { medicine: true }
    });
    res.json({ schedules: schedules.map(serializeSchedule) });
  } catch (error) { next(error); }
});

app.put("/api/schedules/:id", validate(z.object({
  times: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1).max(12).optional(),
  frequency: z.string().min(1).max(100).optional(),
  active: z.boolean().optional()
})), async (req, res, next) => {
  try {
    const schedule = await prisma.medicationSchedule.findUnique({ where: { id: req.params.id }, include: { medicine: true } });
    if (!schedule || !(await canManagePatient(req.user, schedule.medicine.patientId))) return res.status(403).json({ message: "Schedule not found or not authorized" });
    const updated = await prisma.medicationSchedule.update({
      where: { id: schedule.id },
      data: { ...req.body, ...(req.body.times ? { timesJson: JSON.stringify(req.body.times) } : {}) }
    });
    res.json({ schedule: serializeSchedule(updated) });
  } catch (error) { next(error); }
});

app.delete("/api/schedules/:id", async (req, res, next) => {
  try {
    const schedule = await prisma.medicationSchedule.findUnique({ where: { id: req.params.id }, include: { medicine: true } });
    if (!schedule || !(await canManagePatient(req.user, schedule.medicine.patientId))) return res.status(403).json({ message: "Schedule not found or not authorized" });
    await prisma.medicationSchedule.delete({ where: { id: schedule.id } });
    res.status(204).send();
  } catch (error) { next(error); }
});

function serializeSchedule(schedule) {
  return { ...schedule, times: JSON.parse(schedule.timesJson), timesJson: undefined };
}

async function generateDosesForSchedule(schedule) {
  const times = JSON.parse(schedule.timesJson);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let day = 0; day < 14; day++) {
    const date = new Date(today);
    date.setDate(today.getDate() + day);
    for (const time of times) {
      const [hour, minute] = time.split(":").map(Number);
      date.setHours(hour, minute, 0, 0);
      await prisma.scheduledDose.upsert({
        where: { scheduleId_scheduledAt: { scheduleId: schedule.id, scheduledAt: date } },
        update: {},
        create: { scheduleId: schedule.id, scheduledAt: date, status: date <= new Date() ? DoseStatus.DUE : DoseStatus.UPCOMING }
      });
    }
  }
}

app.get("/api/doses/today", async (req, res, next) => {
  try {
    const patientIds = await authorizedPatientIds(req.user);
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    const doses = await prisma.scheduledDose.findMany({
      where: { schedule: { medicine: { patientId: { in: patientIds } } }, scheduledAt: { gte: start, lt: end } },
      include: { schedule: { include: { medicine: true } }, confirmations: true },
      orderBy: { scheduledAt: "asc" }
    });
    res.json({ doses });
  } catch (error) { next(error); }
});

app.get("/api/doses/history", async (req, res, next) => {
  try {
    const patientIds = await authorizedPatientIds(req.user);
    const doses = await prisma.scheduledDose.findMany({
      where: { schedule: { medicine: { patientId: { in: patientIds } } } },
      include: { schedule: { include: { medicine: true } }, confirmations: true },
      orderBy: { scheduledAt: "desc" },
      take: 500
    });
    res.json({ doses });
  } catch (error) { next(error); }
});

app.post("/api/doses/:id/confirm", validate(z.object({ note: z.string().max(500).optional() })), async (req, res, next) => {
  try {
    const dose = await prisma.scheduledDose.findUnique({ where: { id: req.params.id }, include: { schedule: { include: { medicine: true } } } });
    if (!dose || !(await canManagePatient(req.user, dose.schedule.medicine.patientId))) return res.status(403).json({ message: "Dose not found or not authorized" });
    await prisma.$transaction([
      prisma.scheduledDose.update({ where: { id: dose.id }, data: { status: DoseStatus.TAKEN } }),
      prisma.doseConfirmation.create({ data: { doseId: dose.id, userId: req.user.id, note: req.body.note } })
    ]);
    res.json({ message: "Dose marked as taken" });
  } catch (error) { next(error); }
});

app.post("/api/doses/:id/skip", validate(z.object({ reason: z.string().max(500).optional() })), async (req, res, next) => {
  try {
    const dose = await prisma.scheduledDose.findUnique({ where: { id: req.params.id }, include: { schedule: { include: { medicine: true } } } });
    if (!dose || !(await canManagePatient(req.user, dose.schedule.medicine.patientId))) return res.status(403).json({ message: "Dose not found or not authorized" });
    await prisma.scheduledDose.update({ where: { id: dose.id }, data: { status: DoseStatus.SKIPPED, skipReason: req.body.reason } });
    res.json({ message: "Dose marked as skipped" });
  } catch (error) { next(error); }
});

app.get("/api/caregiver/patients", async (req, res, next) => {
  try {
    if (req.user.role !== Role.CAREGIVER) return res.status(403).json({ message: "Caregiver role required" });
    const links = await prisma.caregiverRelationship.findMany({
      where: { caregiverId: req.user.id },
      include: { patient: true },
      orderBy: { createdAt: "desc" }
    });
    res.json({ links: links.map((link) => ({ id: link.id, status: link.status, patient: publicUser(link.patient) })) });
  } catch (error) { next(error); }
});

app.post("/api/caregiver/invitations", validate(z.object({ patientEmail: z.string().email() })), async (req, res, next) => {
  try {
    if (req.user.role !== Role.CAREGIVER) return res.status(403).json({ message: "Caregiver role required" });
    const patient = await prisma.user.findUnique({ where: { email: req.body.patientEmail.toLowerCase() } });
    if (!patient || patient.role !== Role.PATIENT) return res.status(404).json({ message: "Patient not found" });
    const link = await prisma.caregiverRelationship.upsert({
      where: { patientId_caregiverId: { patientId: patient.id, caregiverId: req.user.id } },
      update: { status: RelationshipStatus.PENDING, invitedById: req.user.id },
      create: { patientId: patient.id, caregiverId: req.user.id, invitedById: req.user.id, status: RelationshipStatus.PENDING }
    });
    res.status(201).json({ invitation: link });
  } catch (error) { next(error); }
});

app.post("/api/caregiver/invitations/:id/accept", async (req, res, next) => {
  try {
    const link = await prisma.caregiverRelationship.findUnique({ where: { id: req.params.id } });
    if (!link || link.patientId !== req.user.id || req.user.role !== Role.PATIENT) return res.status(403).json({ message: "Invitation not found or not authorized" });
    await prisma.caregiverRelationship.update({ where: { id: link.id }, data: { status: RelationshipStatus.ACCEPTED } });
    res.json({ message: "Caregiver invitation accepted" });
  } catch (error) { next(error); }
});

app.get("/api/caregiver/patients/:id/dashboard", async (req, res, next) => {
  try {
    if (!(await canManagePatient(req.user, req.params.id))) return res.status(403).json({ message: "Patient access not authorized" });
    const patient = await prisma.user.findUnique({ where: { id: req.params.id }, include: { patientProfile: true } });
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    const today = await prisma.scheduledDose.findMany({
      where: { scheduledAt: { gte: start, lt: end }, schedule: { medicine: { patientId: req.params.id } } },
      include: { schedule: { include: { medicine: true } }, confirmations: true },
      orderBy: { scheduledAt: "asc" }
    });
    res.json({
      patient: publicUser(patient),
      summary: {
        total: today.length,
        taken: today.filter((dose) => dose.status === DoseStatus.TAKEN).length,
        missed: today.filter((dose) => dose.status === DoseStatus.MISSED).length,
        upcoming: today.filter((dose) => dose.status === DoseStatus.UPCOMING || dose.status === DoseStatus.DUE).length
      },
      doses: today
    });
  } catch (error) { next(error); }
});

app.get("/api/notifications", async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: "desc" }, take: 100 });
    res.json({ notifications });
  } catch (error) { next(error); }
});

app.put("/api/notifications/:id/read", async (req, res, next) => {
  try {
    const notification = await prisma.notification.findUnique({ where: { id: req.params.id } });
    if (!notification || notification.userId !== req.user.id) return res.status(404).json({ message: "Notification not found" });
    await prisma.notification.update({ where: { id: notification.id }, data: { read: true } });
    res.json({ message: "Notification marked as read" });
  } catch (error) { next(error); }
});

async function detectMissedDoses() {
  const due = await prisma.scheduledDose.findMany({
    where: { status: { in: [DoseStatus.UPCOMING, DoseStatus.DUE] }, scheduledAt: { lt: new Date(Date.now() - 30 * 60 * 1000) } },
    include: { schedule: { include: { medicine: true } } }
  });
  for (const dose of due) {
    await prisma.scheduledDose.update({ where: { id: dose.id }, data: { status: DoseStatus.MISSED } });
    const links = await prisma.caregiverRelationship.findMany({
      where: { patientId: dose.schedule.medicine.patientId, status: RelationshipStatus.ACCEPTED }
    });
    for (const link of links) {
      await prisma.notification.upsert({
        where: { userId_doseId_type: { userId: link.caregiverId, doseId: dose.id, type: "MISSED_DOSE" } },
        update: {},
        create: {
          userId: link.caregiverId, doseId: dose.id, type: "MISSED_DOSE",
          title: "Missed medication dose",
          message: `${dose.schedule.medicine.name} was scheduled at ${dose.scheduledAt.toLocaleTimeString()}`
        }
      });
    }
  }
}

if (process.env.VERCEL !== "1") cron.schedule("*/5 * * * *", detectMissedDoses);

app.get("/api/cron/missed-doses", async (req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(503).json({ message: "Cron job is not configured" });
  if (req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    await detectMissedDoses();
    res.json({ status: "ok" });
  } catch (error) {
    next(error);
  }
});

app.use((req, res, next) => {
  if (req.method !== "GET" || req.path === "/api" || req.path.startsWith("/api/") || path.extname(req.path)) {
    return next();
  }
  res.sendFile("index.html", { root: frontendDist }, (error) => {
    if (error) next(error);
  });
});

app.use((error, req, res, next) => {
  console.error(error);
  if (error.code === "P2002") return res.status(409).json({ message: "A matching record already exists" });
  res.status(500).json({ message: "An unexpected server error occurred" });
});

if (process.env.VERCEL !== "1") {
  app.listen(PORT, () => console.log(`MediCare API listening on http://localhost:${PORT}`));
}

export default app;
