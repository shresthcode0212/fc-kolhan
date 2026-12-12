import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, UserRole } from "@prisma/client";
import { z } from "zod";
import { hashPassword } from "../src/auth/password.js";

dotenv.config();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must be configured.");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
const adminSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(12).max(128)
});

async function seed(): Promise<void> {
  const teams = [
    { name: "Senior Team", ageGroup: "Senior" },
    { name: "U18", ageGroup: "U18" },
    { name: "U16", ageGroup: "U16" },
    { name: "U14", ageGroup: "U14" }
  ];

  for (const team of teams) {
    await prisma.team.upsert({
      where: { name: team.name },
      update: { ageGroup: team.ageGroup },
      create: team
    });
  }

  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!email && !password) return;
  const credentials = adminSchema.safeParse({ email, password });
  if (!credentials.success) {
    throw new Error("Set a valid ADMIN_EMAIL and an ADMIN_PASSWORD of 12–128 characters in server/.env.");
  }

  const existing = await prisma.user.findUnique({ where: { email: credentials.data.email } });
  if (existing) {
    if (existing.role !== UserRole.ADMIN) {
      throw new Error("The requested admin email already belongs to a non-admin account.");
    }
    return;
  }

  await prisma.user.create({
    data: {
      email: credentials.data.email,
      passwordHash: await hashPassword(credentials.data.password),
      role: UserRole.ADMIN
    }
  });
}

seed()
  .then(() => console.info("Database seed complete."))
  .catch((error: unknown) => {
    console.error("Database seed failed.", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
