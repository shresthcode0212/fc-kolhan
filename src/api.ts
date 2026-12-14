const apiBaseUrl = import.meta.env.VITE_API_URL ?? "";
let csrfToken: string | undefined;

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export interface AuthUser {
  id: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "VIEWER" | "PUBLIC";
  displayName: string | null;
  designation: string | null;
  profileImageUrl: string | null;
  permissions: string[];
  mustChangePassword: boolean;
}

export interface Team {
  id: string;
  name: string;
  ageGroup: string;
}

export interface Player {
  id: string;
  name: string;
  number: number;
  position: "Goalkeeper" | "Defender" | "Midfielder" | "Forward";
  status: "Active" | "Pending";
  teamId: string;
  team: string;
}

export interface SeniorTeam {
  name: string;
  ageGroup: string;
  players: Array<Pick<Player, "id" | "name" | "number" | "position">>;
}

export interface AcademyEducationDetail {
  schoolName: string;
  classStandard: string;
  schoolBoard: string;
}

export interface AcademyApplicationData {
  fullName: string;
  dateOfBirth: string;
  gender: string;
  bloodGroup: string;
  nationality: string;
  aadhaarNumber: string;
  ageCategory: string;
  houseNumber: string;
  streetArea: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  playerMobile: string;
  playerEmail: string;
  guardianName: string;
  relationship: string;
  guardianMobile: string;
  alternateNumber: string;
  email: string;
  emergencyContact: string;
  educationDetails: AcademyEducationDetail[];
  preferredPosition: string;
  preferredFoot: string;
  heightCm: string;
  weightKg: string;
  experience: string;
  previousClub: string;
  achievements: string;
  hasMedicalCondition: boolean;
  medicalConditionDetails: string;
  allergies: string;
  doctorName: string;
  doctorContact: string;
  documentsSubmitted: string[];
  jerseySize: string;
  shortsSize: string;
  socksSize: string;
  bootsSizeUk: string;
  admissionFee: string;
  transactionId: string;
  paymentMode: string;
  receiptNumber: string;
  agreementsRead: boolean;
  declarationAccurate: boolean;
  declarationRisks: boolean;
  declarationTreatment: boolean;
  declarationRules: boolean;
  photoConsent: boolean;
  privacyConsent: boolean;
  guardianSignature: string;
  signatureDate: string;
}

export interface AcademyApplicationDocument {
  id: string;
  documentType: string;
  fileName: string;
  contentType: string;
  fileSize: number;
}

export interface AcademyApplication extends Omit<AcademyApplicationData, "playerEmail" | "educationDetails" | "agreementsRead"> {
  playerEmail?: string;
  educationDetails?: AcademyEducationDetail[];
  agreementsRead?: boolean;
  tuitionFee?: string;
  schoolName?: string;
  classStandard?: string;
  schoolBoard?: string;
  id: string;
  registrationNumber: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  playerId: string | null;
  coachAssigned: string | null;
  batch: string | null;
  verifiedBy: string | null;
  remarks: string | null;
  documents?: AcademyApplicationDocument[];
  createdAt: string;
  updatedAt: string;
}

export type AcademyApplicationReceipt = Pick<AcademyApplication, "registrationNumber" | "status">;

export interface CoachApplicationData {
  firstName: string;
  middleName: string;
  lastName: string;
  dateOfBirth: string;
  ageCategory: string;
  gender: string;
  nationality: string;
  aadhaarNumber: string;
  mobileNumber: string;
  alternateMobileNumber: string;
  emailAddress: string;
  residentialAddress: string;
  cityVillage: string;
  district: string;
  state: string;
  pinCode: string;
  highestEducationalQualification: string;
  schoolCollegeUniversity: string;
  yearOfPassing: string;
  computerLiteracy: "" | "Yes" | "No";
  playedFootballBefore: string;
  previousPlayingClub: string;
  highestLevelPlayed: string;
  coachedFootballBefore: string;
  previousCoachingClub: string;
  ageGroupsCoached: string;
  yearsOfCoachingExperience: string;
  course: string;
  preferredLearningFormat: string;
  preferredTrainingLocation: string;
  preferredBatch: string;
  reasonForJoining: string;
  careerObjective: string;
  preferredDays: string[];
  preferredTrainingTime: string;
  earliestJoiningDate: string;
  emergencyContactName: string;
  emergencyRelationship: string;
  emergencyMobileNumber: string;
  emergencyAlternateNumber: string;
  documentsSubmitted: string[];
  agreementsRead: boolean;
  declarationAccurate: boolean;
  academyRules: boolean;
  privacyConsent: boolean;
  photoConsent: boolean;
  applicantSignature: string;
  signatureDate: string;
  courseFee: string;
  paymentMode: string;
  transactionId: string;
  receiptNumber: string;
}

export interface CoachApplication extends Omit<CoachApplicationData, "computerLiteracy" | "ageCategory"> {
  ageCategory?: string;
  streamSpecialization?: string;
  additionalQualifications?: string;
  playingExperience?: string;
  footballAchievements?: string;
  preferredPlayingPosition?: string;
  previousCoachingExperience?: string;
  coachingQualifications?: string;
  coachingAchievements?: string;
  availableHoursPerWeek?: string;
  computerLiteracy: string;
  id: string;
  registrationNumber: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  verifiedBy: string | null;
  remarks: string | null;
  createdAt: string;
  updatedAt: string;
  documents?: CoachApplicationDocument[];
}

export interface CoachApplicationDocument {
  id: string;
  documentType: string;
  fileName: string;
  contentType: string;
  fileSize: number;
}

export type CoachApplicationReceipt = Pick<CoachApplication, "registrationNumber" | "status">;

async function loadCsrfToken(): Promise<string> {
  const response = await fetch(`${apiBaseUrl}/api/auth/csrf`, { credentials: "include" });
  const payload = await response.json() as { csrfToken?: string; message?: string };
  if (!response.ok || !payload.csrfToken) {
    throw new ApiError(payload.message || "Could not start a secure session.", response.status);
  }
  csrfToken = payload.csrfToken;
  return csrfToken;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method || "GET").toUpperCase();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type") && !(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    headers.set("X-CSRF-Token", csrfToken ?? await loadCsrfToken());
  }

  const response = await fetch(`${apiBaseUrl}/api${path}`, {
    ...init,
    method,
    headers,
    credentials: "include"
  });
  if (response.status === 204) {
    if (path === "/auth/logout") csrfToken = undefined;
    return undefined as T;
  }

  const payload: unknown = await response.json();
  if (!response.ok) {
    const body = payload as { message?: string | Array<string | { path?: string; message?: string }> };
    const message = Array.isArray(body.message)
      ? body.message.map((item) => typeof item === "string"
        ? item
        : [item.path, item.message].filter(Boolean).join(": "))
        .filter(Boolean)
        .join(", ")
      : body.message;
    throw new ApiError(message || "The API request failed.", response.status);
  }

  if (path === "/auth/logout") csrfToken = undefined;
  return payload as T;
}

export async function downloadApiFile(path: string, fileName: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api${path}`, { credentials: "include" });
  if (!response.ok) {
    const payload = await response.json() as { message?: string | string[] };
    const message = Array.isArray(payload.message) ? payload.message.join(", ") : payload.message;
    throw new ApiError(message || "The file could not be downloaded.", response.status);
  }

  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
