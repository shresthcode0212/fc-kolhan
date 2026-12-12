import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).default("");
const educationDetailSchema = z.object({
  schoolName: optionalText(160),
  classStandard: optionalText(80),
  schoolBoard: optionalText(100)
}).strict();
const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/);
const optionalPhone = z.string().trim().refine((value) => value === "" || /^\+?[0-9 ()-]{7,20}$/.test(value));
const optionalEmail = z.string().trim()
  .pipe(z.union([z.literal(""), z.string().email().max(254)]))
  .transform((value) => value.toLowerCase());
const date = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  });
const optionalDecimal = z.string().trim()
  .refine((value) => value === "" || /^\d{1,4}(\.\d{1,2})?$/.test(value));
const requiredDocuments = ["Birth Certificate", "Aadhaar Card", "Passport Size Photos (2)"] as const;
const admissionFeesByAgeCategory = {
  "U-6": "500",
  "U-8": "600",
  "U-10": "700",
  "U-12": "800",
  "U-14": "900",
  "U-16": "1000",
  "U-18": "1200",
  "Senior (18+)": "1500"
};
const verhoeffMultiplication = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
];
const verhoeffPermutation = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]
];

export function isValidAadhaarNumber(value: string): boolean {
  if (!/^[2-9]\d{11}$/.test(value)) return false;

  let checksum = 0;
  for (let index = 0; index < value.length; index += 1) {
    const digit = Number(value[value.length - 1 - index]);
    checksum = verhoeffMultiplication[checksum][verhoeffPermutation[index % 8][digit]];
  }
  return checksum === 0;
}

export const academyApplicationSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  dateOfBirth: date.refine((value) => value <= new Date().toISOString().slice(0, 10)),
  gender: z.enum(["Male", "Female", "Other", "Prefer not to say"]),
  bloodGroup: z.enum(["", "A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]),
  nationality: optionalText(80),
  aadhaarNumber: z.string().trim().refine(
    isValidAadhaarNumber,
    "Enter a valid 12-digit Aadhaar number."
  ),
  ageCategory: z.enum(["U-6", "U-8", "U-10", "U-12", "U-14", "U-16", "U-18", "Senior (18+)"]),
  houseNumber: optionalText(80),
  streetArea: optionalText(160),
  city: optionalText(100),
  district: optionalText(100),
  state: optionalText(100),
  pinCode: z.string().trim().refine((value) => value === "" || /^\d{6}$/.test(value)),
  playerMobile: optionalPhone,
  playerEmail: optionalEmail,
  guardianName: z.string().trim().min(2).max(120),
  relationship: z.string().trim().min(2).max(80),
  guardianMobile: phone,
  alternateNumber: optionalPhone,
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  emergencyContact: phone,
  educationDetails: z.array(educationDetailSchema).min(1).max(3),
  preferredPosition: z.enum(["Goalkeeper", "Defender", "Midfielder", "Forward"]),
  preferredFoot: z.enum(["Right", "Left", "Both"]),
  heightCm: optionalDecimal,
  weightKg: optionalDecimal,
  experience: z.enum(["Beginner", "Intermediate", "Advanced"]),
  previousClub: optionalText(160),
  achievements: optionalText(1000),
  hasMedicalCondition: z.boolean(),
  medicalConditionDetails: optionalText(1000),
  allergies: optionalText(1000),
  doctorName: optionalText(120),
  doctorContact: optionalPhone,
  documentsSubmitted: z.array(z.enum([
    "Birth Certificate",
    "Aadhaar Card",
    "School ID",
    "Passport Size Photos (2)",
    "Parent ID Proof",
    "Address Proof",
    "Previous Club NOC",
    "Medical Certificate",
    "Other"
  ])).max(9).refine(
    (documents) => requiredDocuments.every((document) => documents.includes(document)),
    "Birth Certificate, Aadhaar Card, and Passport Size Photos (2) are required."
  ).default([]),
  jerseySize: z.enum(["", "XXS", "XS", "S", "M", "L", "XL"]),
  shortsSize: z.enum(["", "XXS", "XS", "S", "M", "L", "XL"]),
  socksSize: z.enum(["", "XXS", "XS", "S", "M", "L", "XL"]),
  bootsSizeUk: optionalDecimal,
  admissionFee: z.enum(["500", "600", "700", "800", "900", "1000", "1200", "1500"]),
  transactionId: optionalText(120),
  paymentMode: z.enum(["", "UPI", "Bank Transfer", "Card"]),
  receiptNumber: optionalText(80),
  agreementsRead: z.literal(true),
  declarationAccurate: z.literal(true),
  declarationRisks: z.literal(true),
  declarationTreatment: z.literal(true),
  declarationRules: z.literal(true),
  photoConsent: z.boolean(),
  privacyConsent: z.literal(true),
  guardianSignature: z.string().trim().min(2).max(120),
  signatureDate: date
}).strict().superRefine((application, context) => {
  if (application.admissionFee !== admissionFeesByAgeCategory[application.ageCategory]) {
    context.addIssue({
      code: "custom",
      path: ["admissionFee"],
      message: "Admission fee must match the player's age category."
    });
  }
});

export const academyApplicationUpdateSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  playerId: z.string().trim().max(120).optional(),
  coachAssigned: z.string().trim().max(120).optional(),
  batch: z.string().trim().max(80).optional(),
  remarks: z.string().trim().max(4000).optional()
}).strict().refine((value) => Object.keys(value).length > 0);

export type AcademyApplicationData = z.infer<typeof academyApplicationSchema>;
export type AcademyApplicationUpdate = z.infer<typeof academyApplicationUpdateSchema>;
