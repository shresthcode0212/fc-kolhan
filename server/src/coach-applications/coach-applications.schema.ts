import { z } from "zod";
import { isValidAadhaarNumber } from "../academy-applications/academy-applications.schema.js";

const coachCourses = [
  "AIFF D Certificate",
  "AFC C Diploma",
  "AFC B Diploma",
  "AFC A Diploma",
  "AFC Pro Diploma",
  "AIFF Goalkeeping Certificate",
  "AFC Goalkeeping B Diploma",
  "AFC Goalkeeping A Diploma",
  "AFC Fitness & Conditioning Level 1A",
  "AFC Fitness & Conditioning Level 1B",
  "AFC Fitness & Conditioning Level 2A",
  "AFC Fitness & Conditioning Level 2B"
] as const;

const courseFees: Record<(typeof coachCourses)[number], string> = {
  "AIFF D Certificate": "6195",
  "AFC C Diploma": "23895",
  "AFC B Diploma": "35400",
  "AFC A Diploma": "53100",
  "AFC Pro Diploma": "500000",
  "AIFF Goalkeeping Certificate": "12500",
  "AFC Goalkeeping B Diploma": "15000",
  "AFC Goalkeeping A Diploma": "25000",
  "AFC Fitness & Conditioning Level 1A": "",
  "AFC Fitness & Conditioning Level 1B": "",
  "AFC Fitness & Conditioning Level 2A": "",
  "AFC Fitness & Conditioning Level 2B": ""
};

const optionalText = (max: number) => z.string().trim().max(max).default("");
const optionalAadhaarNumber = z.string().trim().refine(
  (value) => value === "" || isValidAadhaarNumber(value),
  "Enter a valid 12-digit Aadhaar number."
).default("");
const phonePattern = /^\+?[0-9 ()-]{7,20}$/;
const isValidPhone = (value: string) => {
  const digitCount = value.match(/\d/g)?.length ?? 0;
  return phonePattern.test(value) && digitCount >= 7 && digitCount <= 15;
};
const phone = z.string().trim().refine(isValidPhone, "Enter a valid phone number.");
const optionalPhone = z.string().trim().refine((value) => value === "" || isValidPhone(value));
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
});
const requiredDocuments = ["Passport-size photograph", "Educational qualification certificate"] as const;
const ageCategories = ["U-6", "U-8", "U-10", "U-12", "U-14", "U-16", "U-18", "Senior (18+)"] as const;
const preferredDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
const highestPlayingLevels = [
  "Beginner / Recreational",
  "School level",
  "District level",
  "State level",
  "National level",
  "Professional level"
] as const;

function calculateAge(dateOfBirth: string, today = new Date()): number {
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  let age = today.getUTCFullYear() - year;
  if (today.getUTCMonth() + 1 < month || (today.getUTCMonth() + 1 === month && today.getUTCDate() < day)) {
    age -= 1;
  }
  return age;
}

export const coachApplicationSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  middleName: optionalText(80),
  lastName: z.string().trim().min(1).max(80),
  dateOfBirth: date.refine((value) => value <= new Date().toISOString().slice(0, 10), "Date of birth cannot be in the future."),
  ageCategory: z.enum(ageCategories),
  gender: z.enum(["", "Male", "Female", "Other", "Prefer not to say"]),
  nationality: z.string().trim().min(2).max(80),
  aadhaarNumber: optionalAadhaarNumber,
  mobileNumber: phone,
  alternateMobileNumber: optionalPhone,
  emailAddress: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  residentialAddress: z.string().trim().min(5).max(400),
  cityVillage: z.string().trim().min(2).max(100),
  district: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pinCode: z.string().trim().regex(/^\d{6}$/),
  highestEducationalQualification: z.enum([
    "Primary",
    "Secondary",
    "Higher Secondary",
    "Diploma",
    "Bachelor's degree",
    "Master's degree",
    "Doctoral degree",
    "Other"
  ]),
  schoolCollegeUniversity: z.string().trim().min(2).max(160),
  yearOfPassing: z.string().regex(/^\d{4}$/),
  computerLiteracy: z.enum(["", "Yes", "No"]).default(""),
  playedFootballBefore: z.enum(["Yes", "No"]),
  previousPlayingClub: optionalText(160),
  highestLevelPlayed: z.enum(["", ...highestPlayingLevels]),
  coachedFootballBefore: z.enum(["Yes", "No"]),
  previousCoachingClub: optionalText(160),
  ageGroupsCoached: optionalText(240),
  yearsOfCoachingExperience: z.string().trim().refine((value) => value === "" || /^(?:\d{1,2})(?:\.\d{1,2})?$/.test(value)),
  course: z.enum(coachCourses),
  preferredLearningFormat: z.enum(["Online", "Offline", "Hybrid"]),
  preferredTrainingLocation: optionalText(160),
  preferredBatch: z.enum(["", "Morning Batch", "Afternoon Batch", "Evening Batch", "Weekend Batch"]).default(""),
  reasonForJoining: z.string().trim().min(10).max(2000),
  careerObjective: z.string().trim().min(10).max(2000),
  preferredDays: z.array(z.enum(preferredDays)).min(1).max(7).refine(
    (days) => new Set(days).size === days.length,
    "Preferred days cannot be selected more than once."
  ),
  preferredTrainingTime: z.string().trim().min(2).max(120),
  earliestJoiningDate: date.refine(
    (value) => value >= new Date().toISOString().slice(0, 10),
    "Earliest joining date cannot be in the past."
  ),
  emergencyContactName: z.string().trim().min(2).max(120),
  emergencyRelationship: z.string().trim().min(2).max(80),
  emergencyMobileNumber: phone,
  emergencyAlternateNumber: optionalPhone,
  documentsSubmitted: z.array(z.enum([
    "Passport-size photograph",
    "Educational qualification certificate",
    "Football playing certificate",
    "Previous coaching certificate",
    "Identity proof"
  ])).max(5).refine(
    (documents) => new Set(documents).size === documents.length,
    "Documents cannot be selected more than once."
  ).refine(
    (documents) => requiredDocuments.every((document) => documents.includes(document)),
    "A passport-size photograph and educational qualification certificate are required."
  ),
  agreementsRead: z.literal(true),
  declarationAccurate: z.literal(true),
  academyRules: z.literal(true),
  privacyConsent: z.literal(true),
  photoConsent: z.boolean(),
  applicantSignature: z.string().trim().min(2).max(120),
  signatureDate: date,
  courseFee: z.string().regex(/^(?:\d{1,7})?$/),
  paymentMode: z.enum(["", "UPI", "Bank Transfer", "Card"]),
  transactionId: optionalText(120),
  receiptNumber: optionalText(80)
}).strict().superRefine((application, context) => {
  if (application.courseFee !== courseFees[application.course]) {
    context.addIssue({
      code: "custom",
      path: ["courseFee"],
      message: "Course fee must match the selected course."
    });
  }
  if (
    application.playedFootballBefore === "No" &&
    (application.previousPlayingClub || application.highestLevelPlayed)
  ) {
    context.addIssue({
      code: "custom",
      path: ["playedFootballBefore"],
      message: "Playing details can only be provided when the applicant has played football."
    });
  }
  if (
    application.coachedFootballBefore === "No" &&
    (application.previousCoachingClub || application.ageGroupsCoached || application.yearsOfCoachingExperience)
  ) {
    context.addIssue({
      code: "custom",
      path: ["coachedFootballBefore"],
      message: "Coaching details can only be provided when the applicant has coached football."
    });
  }
  if (application.preferredLearningFormat === "Online" && application.preferredTrainingLocation) {
    context.addIssue({
      code: "custom",
      path: ["preferredTrainingLocation"],
      message: "A training location is not required for online learning."
    });
  }
  if (application.course === "AIFF D Certificate" && calculateAge(application.dateOfBirth) < 18) {
    context.addIssue({
      code: "custom",
      path: ["course"],
      message: "Applicants for the AIFF D Certificate must be at least 18 years old."
    });
  }
});

export const coachApplicationUpdateSchema = z.object({
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  remarks: z.string().trim().max(4000).optional()
}).strict().refine((value) => Object.keys(value).length > 0);

export type CoachApplicationData = z.infer<typeof coachApplicationSchema>;
export type CoachApplicationUpdate = z.infer<typeof coachApplicationUpdateSchema>;
export type CoachCourse = (typeof coachCourses)[number];
export { coachCourses, courseFees };
