import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient, Role, RelationshipStatus, DoseStatus } from "@prisma/client";

const prisma = new PrismaClient();

await prisma.passwordResetToken.deleteMany();
await prisma.notification.deleteMany();
await prisma.doseConfirmation.deleteMany();
await prisma.scheduledDose.deleteMany();
await prisma.medicationSchedule.deleteMany();
await prisma.medicine.deleteMany();
await prisma.caregiverRelationship.deleteMany();
await prisma.patientProfile.deleteMany();
await prisma.user.deleteMany();

const password = await bcrypt.hash("Password123!", 12);
const patient = await prisma.user.create({
  data: {
    name: "Margaret Wilson",
    email: "patient@medicare.demo",
    passwordHash: password,
    role: Role.PATIENT,
    timezone: "America/New_York",
    patientProfile: { create: { phone: "+1 555 0101", gracePeriodMinutes: 30 } }
  }
});
const caregiver = await prisma.user.create({
  data: { name: "Daniel Wilson", email: "caregiver@medicare.demo", passwordHash: password, role: Role.CAREGIVER }
});
await prisma.caregiverRelationship.create({
  data: { patientId: patient.id, caregiverId: caregiver.id, invitedById: caregiver.id, status: RelationshipStatus.ACCEPTED }
});

const medicine = await prisma.medicine.create({
  data: {
    patientId: patient.id,
    name: "Metformin",
    dosageAmount: "500",
    dosageUnit: "mg",
    instructions: "Take with food",
    prescribingDoctor: "Dr. Emily Carter",
    startDate: new Date()
  }
});
const schedule = await prisma.medicationSchedule.create({
  data: { medicineId: medicine.id, timesJson: JSON.stringify(["08:00", "20:00"]), frequency: "Twice daily" }
});

for (let dayOffset = -6; dayOffset <= 1; dayOffset++) {
  for (const time of ["08:00", "20:00"]) {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() + dayOffset);
    const [hour, minute] = time.split(":").map(Number);
    date.setHours(hour, minute, 0, 0);
    if (date > new Date()) continue;
    const status = dayOffset === 0 ? DoseStatus.UPCOMING : (dayOffset % 3 === 0 ? DoseStatus.MISSED : DoseStatus.TAKEN);
    await prisma.scheduledDose.create({ data: { scheduleId: schedule.id, scheduledAt: date, status } });
  }
}

console.log("Demo database seeded");
await prisma.$disconnect();
