import assert from "node:assert/strict";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import dotenv from "dotenv";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, UserRole } from "@prisma/client";
import { hashPassword } from "../dist/src/auth/password.js";
import { academyApplicationSchema } from "../dist/src/academy-applications/academy-applications.schema.js";
import { coachApplicationSchema } from "../dist/src/coach-applications/coach-applications.schema.js";
import { ApplicationDataCipher } from "../dist/src/academy-applications/application-data-cipher.service.js";

dotenv.config();

const notificationCipher = new ApplicationDataCipher();
notificationCipher.onModuleInit();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL must be configured.");

const apiUrl = process.env.SMOKE_API_URL || "http://localhost:4000";
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
const userEmail = `smoke-${randomUUID()}@example.test`;
const publicEmail = `public-${randomUUID()}@example.test`;
const staffEmail = `staff-${randomUUID()}@example.test`;
const playerName = `Smoke ${randomUUID()}`;
const pendingPlayerName = `Smoke pending ${randomUUID()}`;
const applicantName = `Smoke applicant ${randomUUID()}`;
const coachApplicantFirstName = `Coach${randomUUID().slice(0, 8)}`;
let coachApplicationRegistrationNumber = "";
const aadhaarSchema = academyApplicationSchema.shape.aadhaarNumber;
assert.equal(aadhaarSchema.safeParse("").success, false, "Aadhaar is required.");
assert.equal(aadhaarSchema.safeParse("123456789012").success, false, "Invalid Aadhaar numbers must be rejected.");
const testAadhaarPrefix = `${randomInt(2, 10)}${String(randomInt(0, 10_000_000_000)).padStart(10, "0")}`;
const testAadhaarNumber = Array.from({ length: 10 }, (_, digit) => `${testAadhaarPrefix}${digit}`)
  .find((number) => aadhaarSchema.safeParse(number).success);
if (!testAadhaarNumber) throw new Error("Could not generate a checksum-valid Aadhaar smoke-test value.");
const invalidChecksumNumber = `${testAadhaarNumber.slice(0, -1)}${(Number(testAadhaarNumber.at(-1)) + 1) % 10}`;
assert.equal(aadhaarSchema.safeParse(invalidChecksumNumber).success, false, "Invalid Aadhaar checksums must be rejected.");
let applicationRegistrationNumber = "";
let coachDocumentApplicationRegistrationNumber = "";
let publicUserId = "";
let publicPassword = "";
let staffUserId = "";
let cookie = "";
let csrfToken = "";

function cookieFrom(response) {
  const setCookie = response.headers.get("set-cookie");
  assert.ok(setCookie, "Expected the API to set a session cookie.");
  return setCookie.split(";", 1)[0];
}

async function postPlayer(teamId, csrf = csrfToken, number = 87) {
  return fetch(`${apiUrl}/api/players`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: process.env.FRONTEND_ORIGIN,
      ...(csrf ? { "X-CSRF-Token": csrf } : {})
    },
    body: JSON.stringify({
      name: playerName,
      number,
      position: "Forward",
      teamId,
      status: "Active"
    })
  });
}

try {
  const teams = await prisma.team.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  const seniorTeam = teams.find((team) => team.name === "Senior Team");
  assert.ok(seniorTeam, "Seed the Senior Team record before running the smoke test.");
  const existingNumbers = await prisma.player.findMany({
    where: { teamId: seniorTeam.id },
    select: { number: true }
  });
  const usedNumbers = new Set(existingNumbers.map(({ number }) => number));
  const availableNumbers = Array.from({ length: 99 }, (_, index) => index + 1)
    .filter((number) => !usedNumbers.has(number));
  assert.ok(availableNumbers.length >= 2, "The Senior Team must have two available shirt numbers for the smoke test.");
  const [testNumber, pendingTestNumber] = availableNumbers;
  await prisma.user.create({
    data: {
      email: userEmail,
      passwordHash: await hashPassword(randomBytes(24).toString("base64url")),
      role: UserRole.ADMIN
    }
  });

  const unauthenticated = await fetch(`${apiUrl}/api/players`);
  assert.equal(unauthenticated.status, 401, "Unauthenticated player access must be denied.");
  const privateApplications = await fetch(`${apiUrl}/api/academy-applications`);
  assert.equal(privateApplications.status, 401, "Application records must not be public.");
  const privateCoachApplications = await fetch(`${apiUrl}/api/coach-applications`);
  assert.equal(privateCoachApplications.status, 401, "Coach application records must not be public.");

  const csrfResponse = await fetch(`${apiUrl}/api/auth/csrf`);
  assert.equal(csrfResponse.status, 200);
  cookie = cookieFrom(csrfResponse);
  csrfToken = (await csrfResponse.json()).csrfToken;
  assert.ok(csrfToken);

  const loginResponse = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": csrfToken
    },
    body: JSON.stringify({ email: userEmail, password: "not-used-again", portal: "management" })
  });
  assert.equal(loginResponse.status, 401, "Unknown credentials must not create an authenticated session.");

  const validPassword = randomBytes(24).toString("base64url");
  await prisma.user.update({
    where: { email: userEmail },
    data: { passwordHash: await hashPassword(validPassword) }
  });
  const validLogin = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": csrfToken
    },
    body: JSON.stringify({ email: userEmail, password: validPassword, portal: "management" })
  });
  assert.equal(validLogin.status, 200, `Expected valid smoke-test credentials to sign in: ${await validLogin.clone().text()}`);
  const priorCookie = cookie;
  cookie = cookieFrom(validLogin);
  assert.notEqual(cookie, priorCookie, "Signing in must rotate the session identifier.");

  const currentUser = await fetch(`${apiUrl}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(currentUser.status, 200);
  assert.equal((await currentUser.json()).email, userEmail);
  const dashboardResponse = await fetch(`${apiUrl}/api/dashboard`, { headers: { Cookie: cookie } });
  assert.equal(dashboardResponse.status, 200, "Users with dashboard permission should load live dashboard data.");
  const dashboard = await dashboardResponse.json();
  assert.equal(typeof dashboard.players.total, "number");
  assert.equal(typeof dashboard.academyApplications.pending, "number");
  assert.ok(Array.isArray(dashboard.recentActivity));

  const publicCsrfResponse = await fetch(`${apiUrl}/api/auth/csrf`);
  const publicCsrf = (await publicCsrfResponse.json()).csrfToken;
  const publicSignupResponse = await fetch(`${apiUrl}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieFrom(publicCsrfResponse),
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": publicCsrf
    },
    body: JSON.stringify({
      displayName: "Smoke Public User",
      email: publicEmail,
      password: (publicPassword = randomBytes(24).toString("base64url"))
    })
  });
  assert.equal(publicSignupResponse.status, 201, `Public signup should succeed: ${await publicSignupResponse.clone().text()}`);
  const publicUser = await publicSignupResponse.json();
  publicUserId = publicUser.id;
  assert.equal(publicUser.role, UserRole.PUBLIC);
  assert.deepEqual(publicUser.permissions, []);

  const publicPortalCheckCsrfResponse = await fetch(`${apiUrl}/api/auth/csrf`);
  const publicPortalCheckCsrf = (await publicPortalCheckCsrfResponse.json()).csrfToken;
  const publicPortalCheck = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieFrom(publicPortalCheckCsrfResponse),
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": publicPortalCheckCsrf
    },
    body: JSON.stringify({
      email: publicEmail,
      password: publicPassword,
      portal: "management"
    })
  });
  assert.equal(publicPortalCheck.status, 401,
    "Public accounts must be rejected by the management login portal.");

  const publicCookie = cookieFrom(publicSignupResponse);
  for (const path of ["/dashboard", "/players", "/teams", "/academy-applications", "/coach-applications"]) {
    const denied = await fetch(`${apiUrl}/api${path}`, { headers: { Cookie: publicCookie } });
    assert.equal(denied.status, 403, `Public accounts must not access ${path}.`);
  }
  const duplicateSignup = await fetch(`${apiUrl}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: publicCookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": publicCsrf
    },
    body: JSON.stringify({
      displayName: "Smoke Public User",
      email: publicEmail,
      password: randomBytes(24).toString("base64url")
    })
  });
  assert.equal(duplicateSignup.status, 409, "Public signup must reject duplicate email addresses.");

  const createStaffResponse = await fetch(`${apiUrl}/api/staff`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": csrfToken
    },
    body: JSON.stringify({
      displayName: "Smoke Staff User",
      designation: "Smoke Tester",
      email: staffEmail,
      role: "MANAGER",
      permissions: ["players:read"]
    })
  });
  assert.equal(createStaffResponse.status, 201, `Admin should provision staff accounts: ${await createStaffResponse.clone().text()}`);
  const createdStaff = await createStaffResponse.json();
  staffUserId = createdStaff.id;
  assert.equal(createdStaff.mustChangePassword, true);
  assert.deepEqual(createdStaff.permissions, ["players:read"]);
  assert.ok(createdStaff.temporaryPassword);
  const staffManagementResponse = await fetch(`${apiUrl}/api/staff`, { headers: { Cookie: publicCookie } });
  assert.equal(staffManagementResponse.status, 403, "Public users must not provision staff accounts.");

  const staffPortalCheckCsrfResponse = await fetch(`${apiUrl}/api/auth/csrf`);
  const staffPortalCheckCsrf = (await staffPortalCheckCsrfResponse.json()).csrfToken;
  const staffPortalCheck = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookieFrom(staffPortalCheckCsrfResponse),
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": staffPortalCheckCsrf
    },
    body: JSON.stringify({
      email: staffEmail,
      password: createdStaff.temporaryPassword,
      portal: "public"
    })
  });
  assert.equal(staffPortalCheck.status, 401,
    "Staff accounts must be rejected by the public login portal.");

  const staffCsrfResponse = await fetch(`${apiUrl}/api/auth/csrf`);
  const staffCsrf = (await staffCsrfResponse.json()).csrfToken;
  const staffInitialCookie = cookieFrom(staffCsrfResponse);
  const staffLogin = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: staffInitialCookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": staffCsrf
    },
    body: JSON.stringify({ email: staffEmail, password: createdStaff.temporaryPassword, portal: "management" })
  });
  assert.equal(staffLogin.status, 200, "The temporary staff password should allow initial sign in.");
  const staffCookie = cookieFrom(staffLogin);
  assert.equal((await staffLogin.json()).mustChangePassword, true);
  const blockedUntilPasswordChanged = await fetch(`${apiUrl}/api/players`, { headers: { Cookie: staffCookie } });
  assert.equal(blockedUntilPasswordChanged.status, 403, "Management access must remain blocked until the temporary password changes.");
  const replacementPassword = randomBytes(24).toString("base64url");
  const changePasswordResponse = await fetch(`${apiUrl}/api/auth/password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: staffCookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": staffCsrf
    },
    body: JSON.stringify({ currentPassword: createdStaff.temporaryPassword, newPassword: replacementPassword })
  });
  assert.equal(changePasswordResponse.status, 201, "Staff should be able to replace their temporary password.");
  assert.equal((await changePasswordResponse.json()).mustChangePassword, false);
  const staffPlayerAccess = await fetch(`${apiUrl}/api/players`, { headers: { Cookie: staffCookie } });
  assert.equal(staffPlayerAccess.status, 200, "Explicit player read permission should grant access.");
  const staffTeamAccess = await fetch(`${apiUrl}/api/teams`, { headers: { Cookie: staffCookie } });
  assert.equal(staffTeamAccess.status, 403, "Unassigned management permissions must be denied.");
  const staffProvisioningAccess = await fetch(`${apiUrl}/api/staff`, { headers: { Cookie: staffCookie } });
  assert.equal(staffProvisioningAccess.status, 403, "Non-admin staff must not provision staff accounts.");
  const staffDashboardAccess = await fetch(`${apiUrl}/api/dashboard`, { headers: { Cookie: staffCookie } });
  assert.equal(staffDashboardAccess.status, 403, "Dashboard access must require its explicit permission.");

  const resetPasswordResponse = await fetch(`${apiUrl}/api/staff/${staffUserId}/reset-password`, {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": csrfToken
    }
  });
  assert.equal(resetPasswordResponse.status, 201, "Admins should be able to reset staff passwords.");
  const resetPasswordData = await resetPasswordResponse.json();
  assert.ok(resetPasswordData.temporaryPassword);

  const blockedAfterReset = await fetch(`${apiUrl}/api/players`, { headers: { Cookie: staffCookie } });
  assert.equal(blockedAfterReset.status, 401, "A password reset must invalidate the staff member's existing session.");

  const resetStaffCsrfResponse = await fetch(`${apiUrl}/api/auth/csrf`);
  assert.equal(resetStaffCsrfResponse.status, 200);
  const resetStaffCsrf = (await resetStaffCsrfResponse.json()).csrfToken;
  const resetStaffInitialCookie = cookieFrom(resetStaffCsrfResponse);

  const resetStaffLogin = await fetch(`${apiUrl}/api/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: resetStaffInitialCookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": resetStaffCsrf
    },
    body: JSON.stringify({
      email: staffEmail,
      password: resetPasswordData.temporaryPassword,
      portal: "management"
    })
  });

  assert.equal(resetStaffLogin.status, 200, "The new temporary password must allow staff to sign in.");
  const resetStaffCookie = cookieFrom(resetStaffLogin);
  assert.equal((await resetStaffLogin.json()).mustChangePassword, true,
    "The new session must require a password change.");

  const resetStaffBlockedAccess = await fetch(`${apiUrl}/api/players`, {
    headers: { Cookie: resetStaffCookie }
  });
  assert.equal(resetStaffBlockedAccess.status, 403,
    "Management access must remain blocked after a password reset until the temporary password changes.");

  const finalStaffPassword = randomBytes(24).toString("base64url");
  const resetStaffChangePassword = await fetch(`${apiUrl}/api/auth/password`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: resetStaffCookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": resetStaffCsrf
    },
    body: JSON.stringify({
      currentPassword: resetPasswordData.temporaryPassword,
      newPassword: finalStaffPassword
    })
  });

  assert.equal(resetStaffChangePassword.status, 201,
    "Staff must be able to replace the administrator-issued temporary password.");
  assert.equal((await resetStaffChangePassword.json()).mustChangePassword, false);

  const resetStaffAllowedAccess = await fetch(`${apiUrl}/api/players`, {
    headers: { Cookie: resetStaffCookie }
  });
  assert.equal(resetStaffAllowedAccess.status, 200,
    "The staff member must regain access to explicitly permitted resources after changing the password.");

  const activityResponse = await fetch(`${apiUrl}/api/staff/activity`, { headers: { Cookie: cookie } });
  assert.equal(activityResponse.status, 200, "Admins should be able to read activity logs.");

  const missingCsrf = await postPlayer(seniorTeam.id, "", testNumber);
  assert.equal(missingCsrf.status, 403, "State-changing requests must require a CSRF token.");

  const createResponse = await postPlayer(seniorTeam.id, csrfToken, testNumber);
  assert.equal(createResponse.status, 201);
  assert.equal((await createResponse.json()).name, playerName);

  await prisma.player.create({
    data: {
      name: pendingPlayerName,
      number: pendingTestNumber,
      position: "Forward",
      status: "Pending",
      teamId: seniorTeam.id
    }
  });

  const duplicateNumber = await postPlayer(seniorTeam.id, csrfToken, testNumber);
  assert.equal(duplicateNumber.status, 409, "A team cannot assign a shirt number twice.");

  const playersResponse = await fetch(`${apiUrl}/api/players`, { headers: { Cookie: cookie } });
  assert.equal(playersResponse.status, 200);
  assert.ok((await playersResponse.json()).some((player) => player.name === playerName));

  const publicTeamResponse = await fetch(`${apiUrl}/api/public/teams/senior`);
  assert.equal(publicTeamResponse.status, 200, "The senior roster must be publicly readable.");
  const publicTeam = await publicTeamResponse.json();
  assert.equal(publicTeam.name, "Senior Team");
  assert.ok(publicTeam.players.some((player) => player.name === playerName));
  assert.ok(!publicTeam.players.some((player) => player.name === pendingPlayerName));

  const applicationData = {
    fullName: applicantName,
    dateOfBirth: "2015-06-15",
    gender: "Other",
    bloodGroup: "",
    nationality: "",
    aadhaarNumber: testAadhaarNumber,
    ageCategory: "U-12",
    houseNumber: "",
    streetArea: "",
    city: "",
    district: "",
    state: "",
    pinCode: "",
    playerMobile: "",
    playerEmail: `smoke-player-${randomUUID()}@example.test`,
    guardianName: "Smoke Test Guardian",
    relationship: "Parent",
    guardianMobile: "9876543210",
    alternateNumber: "",
    email: userEmail,
    emergencyContact: "9876543210",
    educationDetails: [
      { schoolName: "Smoke Test School", classStandard: "Class 10", schoolBoard: "State Board" },
      { schoolName: "Smoke Test College", classStandard: "Year 1", schoolBoard: "University" }
    ],
    preferredPosition: "Forward",
    preferredFoot: "Right",
    heightCm: "",
    weightKg: "",
    experience: "Beginner",
    previousClub: "",
    achievements: "",
    hasMedicalCondition: false,
    medicalConditionDetails: "",
    allergies: "",
    doctorName: "",
    doctorContact: "",
    documentsSubmitted: ["Birth Certificate", "Aadhaar Card", "Passport Size Photos (2)", "School ID"],
    jerseySize: "",
    shortsSize: "",
    socksSize: "",
    bootsSizeUk: "",
    admissionFee: "800",
    transactionId: "",
    paymentMode: "",
    receiptNumber: "",
    agreementsRead: true,
    declarationAccurate: true,
    declarationRisks: true,
    declarationTreatment: true,
    declarationRules: true,
    photoConsent: false,
    privacyConsent: true,
    guardianSignature: "Smoke Test Guardian",
    signatureDate: new Date().toISOString().slice(0, 10)
  };
  const applicationHeaders = {
    "Content-Type": "application/json",
    Cookie: cookie,
    Origin: process.env.FRONTEND_ORIGIN,
    "X-CSRF-Token": csrfToken
  };
  const academyMultipartHeaders = {
    Cookie: cookie,
    Origin: process.env.FRONTEND_ORIGIN,
    "X-CSRF-Token": csrfToken
  };
  const missingRequiredDocumentsResponse = await fetch(`${apiUrl}/api/academy-applications`, {
    method: "POST",
    headers: applicationHeaders,
    body: JSON.stringify({ ...applicationData, documentsSubmitted: [] })
  });
  assert.equal(missingRequiredDocumentsResponse.status, 400, "Applications must include all required documents.");

  const unreadAgreementsResponse = await fetch(`${apiUrl}/api/academy-applications`, {
    method: "POST",
    headers: applicationHeaders,
    body: JSON.stringify({ ...applicationData, agreementsRead: false })
  });
  assert.equal(unreadAgreementsResponse.status, 400, "Applications must acknowledge reading the agreements and declarations.");

  const cashPaymentResponse = await fetch(`${apiUrl}/api/academy-applications`, {
    method: "POST",
    headers: applicationHeaders,
    body: JSON.stringify({ ...applicationData, paymentMode: "Cash" })
  });
  assert.equal(cashPaymentResponse.status, 400, "Cash must not be accepted as a payment mode.");

  const mismatchedAdmissionFeeResponse = await fetch(`${apiUrl}/api/academy-applications`, {
    method: "POST",
    headers: applicationHeaders,
    body: JSON.stringify({ ...applicationData, admissionFee: "500" })
  });
  assert.equal(mismatchedAdmissionFeeResponse.status, 400, "Admission fee must match the player's age category.");

  const academySchoolIdBytes = Buffer.from("%PDF-1.7\nacademy-school-id-smoke-marker\n%%EOF\n", "ascii");
  const academyApplicationForm = new FormData();
  academyApplicationForm.append("application", JSON.stringify(applicationData));
  academyApplicationForm.append("schoolId", new Blob([academySchoolIdBytes], { type: "application/pdf" }), "smoke-school-id.pdf");
  const applicationResponse = await fetch(`${apiUrl}/api/academy-applications`, {
    method: "POST",
    headers: academyMultipartHeaders,
    body: academyApplicationForm
  });
  assert.equal(applicationResponse.status, 201);
  const applicationReceipt = await applicationResponse.json();
  applicationRegistrationNumber = applicationReceipt.registrationNumber;
  assert.equal(applicationReceipt.status, "PENDING");
  assert.match(applicationRegistrationNumber, /^FCK-A-\d{4}-[A-F0-9]{8}$/);

  const storedApplication = await prisma.academyApplication.findUnique({
    where: { registrationNumber: applicationRegistrationNumber },
    include: { documents: true }
  });
  assert.ok(storedApplication);
  assert.ok(!storedApplication.encryptedData.includes(applicantName), "Applicant details must be encrypted at rest.");
  assert.equal(storedApplication.documents.length, 1, "The uploaded player document must be stored.");
  const storedAcademyDocument = storedApplication.documents[0];
  assert.equal(storedAcademyDocument.documentType, "School ID");
  assert.ok(!Buffer.from(storedAcademyDocument.encryptedContent).includes("academy-school-id-smoke-marker"), "Player document contents must be encrypted at rest.");

  const applicationListResponse = await fetch(`${apiUrl}/api/academy-applications`, { headers: { Cookie: cookie } });
  assert.equal(applicationListResponse.status, 200);
  const applicationList = await applicationListResponse.json();
  const listedApplication = applicationList.find((application) =>
    application.registrationNumber === applicationRegistrationNumber && application.fullName === applicantName
  );
  assert.ok(listedApplication);
  assert.equal(listedApplication.educationDetails.length, 2);
  assert.equal(listedApplication.educationDetails[1].schoolName, "Smoke Test College");
  assert.equal(listedApplication.documents.length, 1, "Staff lists must expose uploaded player document metadata.");

  const unauthorizedAcademyDocumentDownload = await fetch(
    `${apiUrl}/api/academy-applications/${storedApplication.id}/documents/${storedAcademyDocument.id}`
  );
  assert.equal(unauthorizedAcademyDocumentDownload.status, 401, "Player document downloads must require staff authentication.");
  const academyDocumentDownload = await fetch(
    `${apiUrl}/api/academy-applications/${storedApplication.id}/documents/${storedAcademyDocument.id}`,
    { headers: { Cookie: cookie } }
  );
  assert.equal(academyDocumentDownload.status, 200);
  assert.deepEqual(Buffer.from(await academyDocumentDownload.arrayBuffer()), academySchoolIdBytes);

  const reviewResponse = await fetch(`${apiUrl}/api/academy-applications/${storedApplication.id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": csrfToken
    },
    body: JSON.stringify({ status: "APPROVED", playerId: "test-player-id", coachAssigned: "Smoke Coach" })
  });
  assert.equal(reviewResponse.status, 200);
  const reviewedApplication = await reviewResponse.json();
  assert.equal(reviewedApplication.status, "APPROVED");
  assert.equal(reviewedApplication.coachAssigned, "Smoke Coach");

  const academyNotifications = await prisma.notificationOutbox.findMany({
    where: {
      applicationType: "ACADEMY",
      applicationId: storedApplication.id
    }
  });
  assert.equal(academyNotifications.length, 3, "Academy approval must create exactly three notification records.");

  const academyByChannel = Object.fromEntries(
    academyNotifications.map((notification) => [notification.channel, notification])
  );

  assert.equal(academyByChannel.EMAIL.status, "PENDING");
  assert.ok(academyByChannel.EMAIL.recipientEncrypted);
  assert.deepEqual(
    notificationCipher.decrypt(academyByChannel.EMAIL.recipientEncrypted),
    {
      recipient: applicationData.email,
      registrationNumber: applicationRegistrationNumber
    },
    "Academy email notification must use the application's email field."
  );

  assert.equal(academyByChannel.SMS.status, "SKIPPED");
  assert.equal(academyByChannel.WHATSAPP.status, "SKIPPED");
  assert.equal(academyByChannel.SMS.recipientEncrypted, null);
  assert.equal(academyByChannel.WHATSAPP.recipientEncrypted, null);
  assert.ok(
    !academyNotifications.some((notification) =>
      notification.recipientEncrypted?.includes(applicationData.guardianMobile)
    ),
    "Academy notifications must never fall back to guardianMobile."
  );

  const repeatedAcademyApproval = await fetch(
    `${apiUrl}/api/academy-applications/${storedApplication.id}`,
    {
      method: "PATCH",
      headers: applicationHeaders,
      body: JSON.stringify({
        status: "APPROVED",
        playerId: "test-player-id",
        coachAssigned: "Smoke Coach"
      })
    }
  );
  assert.equal(repeatedAcademyApproval.status, 200);
  const academyNotificationCountAfterRepeat = await prisma.notificationOutbox.count({
    where: {
      applicationType: "ACADEMY",
      applicationId: storedApplication.id
    }
  });
  assert.equal(academyNotificationCountAfterRepeat, 3, "Repeated academy approval must not create duplicate notifications.");

  const coachApplicationData = {
    firstName: coachApplicantFirstName,
    middleName: "",
    lastName: "Applicant",
    dateOfBirth: "1990-06-15",
    ageCategory: "Senior (18+)",
    gender: "",
    nationality: "Indian",
    aadhaarNumber: testAadhaarNumber,
    mobileNumber: "9876543210",
    alternateMobileNumber: "",
    emailAddress: `coach-${randomUUID()}@example.test`,
    residentialAddress: "1 Smoke Test Road",
    cityVillage: "Jamshedpur",
    district: "East Singhbhum",
    state: "Jharkhand",
    pinCode: "831001",
    highestEducationalQualification: "Bachelor's degree",
    schoolCollegeUniversity: "Smoke Test University",
    yearOfPassing: "2012",
    computerLiteracy: "Yes",
    playedFootballBefore: "Yes",
    previousPlayingClub: "Smoke FC",
    highestLevelPlayed: "District level",
    coachedFootballBefore: "No",
    previousCoachingClub: "",
    ageGroupsCoached: "",
    yearsOfCoachingExperience: "",
    course: "AFC C Diploma",
    preferredLearningFormat: "Offline",
    preferredTrainingLocation: "Jamshedpur",
    preferredBatch: "Weekend Batch",
    reasonForJoining: "I want to strengthen my coaching knowledge and practical skills.",
    careerObjective: "I plan to coach youth players in my local community.",
    preferredDays: ["Saturday", "Sunday"],
    preferredTrainingTime: "Weekend mornings",
    earliestJoiningDate: new Date().toISOString().slice(0, 10),
    emergencyContactName: "Smoke Emergency Contact",
    emergencyRelationship: "Sibling",
    emergencyMobileNumber: "9876543211",
    emergencyAlternateNumber: "",
    documentsSubmitted: ["Passport-size photograph", "Educational qualification certificate"],
    agreementsRead: true,
    declarationAccurate: true,
    academyRules: true,
    privacyConsent: true,
    photoConsent: false,
    applicantSignature: `${coachApplicantFirstName} Applicant`,
    signatureDate: new Date().toISOString().slice(0, 10),
    courseFee: "23895",
    paymentMode: "",
    transactionId: "",
    receiptNumber: ""
  };
  assert.equal(coachApplicationSchema.safeParse({ ...coachApplicationData, courseFee: "999" }).success, false, "Course fees must match the selected course.");
  assert.equal(coachApplicationSchema.safeParse({ ...coachApplicationData, documentsSubmitted: [] }).success, false, "Coach applications must include required documents.");
  assert.equal(coachApplicationSchema.safeParse({ ...coachApplicationData, computerLiteracy: "No" }).success, true, "Computer literacy must accept a No answer.");
  assert.equal(coachApplicationSchema.safeParse({ ...coachApplicationData, computerLiteracy: "Some experience" }).success, false, "Computer literacy must use a Yes/No answer.");
  assert.equal(coachApplicationSchema.safeParse({ ...coachApplicationData, ageCategory: "U-19" }).success, false, "Coach age category must use the academy categories.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    playedFootballBefore: "No",
    previousPlayingClub: "Smoke FC"
  }).success, false, "Playing details must be empty when the applicant has not played football.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    coachedFootballBefore: "No",
    previousCoachingClub: "Smoke FC"
  }).success, false, "Coaching details must be empty when the applicant has not coached football.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    preferredLearningFormat: "Online",
    preferredTrainingLocation: ""
  }).success, true, "Online learning must allow an empty training location.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    preferredLearningFormat: "Online",
    preferredTrainingLocation: "Jamshedpur"
  }).success, false, "Online learning must not accept a training location.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    preferredBatch: "Night Batch"
  }).success, false, "Preferred batch must use one of the listed options.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    agreementsRead: false
  }).success, false, "Applicants must confirm they have read the agreements.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    course: "AIFF D Certificate",
    courseFee: "6195",
    dateOfBirth: "2010-06-15"
  }).success, false, "AIFF D Certificate applicants must be at least 18 years old.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    course: "AFC Fitness & Conditioning Level 1A",
    courseFee: ""
  }).success, true, "Unpriced fitness courses must remain available without inventing a fee.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    earliestJoiningDate: "2000-01-01"
  }).success, false, "Earliest joining date cannot be in the past.");
  assert.equal(coachApplicationSchema.safeParse({
    ...coachApplicationData,
    emergencyMobileNumber: "---------"
  }).success, false, "Phone fields must contain valid digits.");
  assert.equal(coachApplicationSchema.safeParse({ ...coachApplicationData, aadhaarNumber: "" }).success, true, "Coach Aadhaar is optional.");
  const coachApplicationWithoutAadhaar = { ...coachApplicationData };
  delete coachApplicationWithoutAadhaar.aadhaarNumber;
  assert.equal(coachApplicationSchema.safeParse(coachApplicationWithoutAadhaar).success, true, "Coach Aadhaar may be omitted.");
  assert.equal(coachApplicationSchema.safeParse({ ...coachApplicationData, aadhaarNumber: "123456789012" }).success, false, "Invalid Aadhaar numbers must be rejected.");

  const mismatchedCourseFeeResponse = await fetch(`${apiUrl}/api/coach-applications`, {
    method: "POST",
    headers: applicationHeaders,
    body: JSON.stringify({ ...coachApplicationData, courseFee: "999" })
  });
  assert.equal(mismatchedCourseFeeResponse.status, 400, "The API must reject a mismatched coach course fee.");

  const coachApplicationResponse = await fetch(`${apiUrl}/api/coach-applications`, {
    method: "POST",
    headers: applicationHeaders,
    body: JSON.stringify(coachApplicationData)
  });
  assert.equal(coachApplicationResponse.status, 201);
  const coachApplicationReceipt = await coachApplicationResponse.json();
  coachApplicationRegistrationNumber = coachApplicationReceipt.registrationNumber;
  assert.equal(coachApplicationReceipt.status, "PENDING");
  assert.match(coachApplicationRegistrationNumber, /^FCK-C-\d{4}-[A-F0-9]{8}$/);

  const storedCoachApplication = await prisma.coachApplication.findUnique({
    where: { registrationNumber: coachApplicationRegistrationNumber }
  });
  assert.ok(storedCoachApplication);
  assert.ok(!storedCoachApplication.encryptedData.includes(coachApplicantFirstName), "Coach applicant details must be encrypted at rest.");
  assert.ok(!storedCoachApplication.encryptedData.includes(testAadhaarNumber), "Coach Aadhaar must be encrypted at rest.");

  const coachDocumentApplicationData = {
    ...coachApplicationData,
    emailAddress: `coach-documents-${randomUUID()}@example.test`
  };
  const photoBytes = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/rZsAAAAASUVORK5CYII=",
    "base64"
  );
  const certificateBytes = Buffer.from("%PDF-1.7\ncoach-smoke-certificate-marker\n%%EOF\n", "ascii");
  const multipartHeaders = {
    Cookie: cookie,
    Origin: process.env.FRONTEND_ORIGIN,
    "X-CSRF-Token": csrfToken
  };
  const coachDocumentForm = new FormData();
  coachDocumentForm.append("application", JSON.stringify(coachDocumentApplicationData));
  coachDocumentForm.append("passportPhoto", new Blob([photoBytes], { type: "image/png" }), "smoke-photo.png");
  coachDocumentForm.append("educationCertificate", new Blob([certificateBytes], { type: "application/pdf" }), "smoke-certificate.pdf");
  const coachDocumentResponse = await fetch(`${apiUrl}/api/coach-applications`, {
    method: "POST",
    headers: multipartHeaders,
    body: coachDocumentForm
  });
  assert.equal(coachDocumentResponse.status, 201);
  const coachDocumentReceipt = await coachDocumentResponse.json();
  coachDocumentApplicationRegistrationNumber = coachDocumentReceipt.registrationNumber;

  const storedCoachDocumentApplication = await prisma.coachApplication.findUnique({
    where: { registrationNumber: coachDocumentApplicationRegistrationNumber },
    include: { documents: true }
  });
  assert.ok(storedCoachDocumentApplication);
  assert.equal(storedCoachDocumentApplication.documents.length, 2, "Both selected files must be stored.");
  const storedPhoto = storedCoachDocumentApplication.documents.find((document) => document.documentType === "Passport-size photograph");
  const storedCertificate = storedCoachDocumentApplication.documents.find((document) => document.documentType === "Educational qualification certificate");
  assert.ok(storedPhoto && storedCertificate);
  assert.ok(!Buffer.from(storedPhoto.encryptedContent).equals(photoBytes), "Uploaded document bytes must be encrypted at rest.");
  assert.ok(!Buffer.from(storedCertificate.encryptedContent).includes("coach-smoke-certificate-marker"), "Document contents must not be stored in plaintext.");

  const invalidDocumentForm = new FormData();
  invalidDocumentForm.append("application", JSON.stringify(coachDocumentApplicationData));
  invalidDocumentForm.append("passportPhoto", new Blob(["<script>"], { type: "image/png" }), "invalid.png");
  const invalidDocumentResponse = await fetch(`${apiUrl}/api/coach-applications`, {
    method: "POST",
    headers: multipartHeaders,
    body: invalidDocumentForm
  });
  assert.equal(invalidDocumentResponse.status, 400, "The API must reject file extensions and MIME types that do not match file contents.");

  const oversizedDocumentForm = new FormData();
  oversizedDocumentForm.append("application", JSON.stringify(coachDocumentApplicationData));
  const oversizedPhoto = Buffer.alloc(2 * 1024 * 1024 + 1);
  photoBytes.copy(oversizedPhoto, 0);
  oversizedDocumentForm.append("passportPhoto", new Blob([oversizedPhoto], { type: "image/png" }), "oversized.png");
  const oversizedDocumentResponse = await fetch(`${apiUrl}/api/coach-applications`, {
    method: "POST",
    headers: multipartHeaders,
    body: oversizedDocumentForm
  });
  assert.equal(oversizedDocumentResponse.status, 413, "Each document must be limited to 2 MB.");

  const coachApplicationListResponse = await fetch(`${apiUrl}/api/coach-applications`, { headers: { Cookie: cookie } });
  assert.equal(coachApplicationListResponse.status, 200);
  const coachApplicationList = await coachApplicationListResponse.json();
  const listedCoachApplication = coachApplicationList.find((application) =>
    application.registrationNumber === coachApplicationRegistrationNumber && application.firstName === coachApplicantFirstName
  );
  assert.ok(listedCoachApplication);
  const listedDocumentApplication = coachApplicationList.find((application) =>
    application.registrationNumber === coachDocumentApplicationRegistrationNumber
  );
  assert.equal(listedDocumentApplication.documents.length, 2, "Staff application lists must expose file metadata.");

  const unauthorizedDocumentDownload = await fetch(
    `${apiUrl}/api/coach-applications/${storedCoachDocumentApplication.id}/documents/${storedPhoto.id}`
  );
  assert.equal(unauthorizedDocumentDownload.status, 401, "Document downloads must require staff authentication.");
  const documentDownload = await fetch(
    `${apiUrl}/api/coach-applications/${storedCoachDocumentApplication.id}/documents/${storedPhoto.id}`,
    { headers: { Cookie: cookie } }
  );
  assert.equal(documentDownload.status, 200);
  assert.equal(documentDownload.headers.get("content-type"), "image/png");
  assert.match(documentDownload.headers.get("content-disposition"), /attachment; filename="smoke-photo\.png"/);
  assert.equal(documentDownload.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await documentDownload.arrayBuffer()), photoBytes, "Staff downloads must return decrypted file bytes.");

  const coachReviewResponse = await fetch(`${apiUrl}/api/coach-applications/${storedCoachApplication.id}`, {
    method: "PATCH",
    headers: applicationHeaders,
    body: JSON.stringify({ status: "APPROVED", remarks: "Smoke test review" })
  });
  assert.equal(coachReviewResponse.status, 200);
  const reviewedCoachApplication = await coachReviewResponse.json();
  assert.equal(reviewedCoachApplication.status, "APPROVED");
  assert.equal(reviewedCoachApplication.remarks, "Smoke test review");

  const coachNotifications = await prisma.notificationOutbox.findMany({
    where: {
      applicationType: "COACH",
      applicationId: storedCoachApplication.id
    }
  });
  assert.equal(coachNotifications.length, 3, "Coach approval must create exactly three notification records.");

  const coachByChannel = Object.fromEntries(
    coachNotifications.map((notification) => [notification.channel, notification])
  );

  for (const channel of ["EMAIL", "SMS", "WHATSAPP"]) {
    assert.equal(coachByChannel[channel].status, "PENDING");
    assert.ok(coachByChannel[channel].recipientEncrypted);
  }

  assert.deepEqual(
    notificationCipher.decrypt(coachByChannel.EMAIL.recipientEncrypted),
    {
      recipient: coachApplicationData.emailAddress,
      registrationNumber: coachApplicationRegistrationNumber
    },
    "Coach email notification must use emailAddress."
  );

  for (const channel of ["SMS", "WHATSAPP"]) {
    assert.deepEqual(
      notificationCipher.decrypt(coachByChannel[channel].recipientEncrypted),
      {
        recipient: coachApplicationData.mobileNumber,
        registrationNumber: coachApplicationRegistrationNumber
      },
      `Coach ${channel} notification must use mobileNumber.`
    );
  }

  assert.ok(
    coachNotifications.every((notification) =>
      !notification.recipientEncrypted.includes(coachApplicationData.emailAddress) &&
      !notification.recipientEncrypted.includes(coachApplicationData.mobileNumber)
    ),
    "Coach notification recipient details must be encrypted at rest."
  );

  const repeatedCoachApproval = await fetch(
    `${apiUrl}/api/coach-applications/${storedCoachApplication.id}`,
    {
      method: "PATCH",
      headers: applicationHeaders,
      body: JSON.stringify({ status: "APPROVED", remarks: "Smoke test review" })
    }
  );
  assert.equal(repeatedCoachApproval.status, 200);

  const coachNotificationCountAfterRepeat = await prisma.notificationOutbox.count({
    where: {
      applicationType: "COACH",
      applicationId: storedCoachApplication.id
    }
  });
  assert.equal(coachNotificationCountAfterRepeat, 3, "Repeated coach approval must not create duplicate notifications.");

  const logoutResponse = await fetch(`${apiUrl}/api/auth/logout`, {
    method: "POST",
    headers: {
      Cookie: cookie,
      Origin: process.env.FRONTEND_ORIGIN,
      "X-CSRF-Token": csrfToken
    }
  });
  assert.equal(logoutResponse.status, 201);
  const afterLogout = await fetch(`${apiUrl}/api/auth/me`, { headers: { Cookie: cookie } });
  assert.equal(afterLogout.status, 401);

  console.info("API smoke tests passed: authentication, applications, encrypted documents, approval notification routing, encrypted recipients and duplicate prevention.");
} finally {
  try {
    const testUsers = await prisma.user.findMany({
    where: { email: { in: [userEmail, publicEmail, staffEmail] } },
    select: { id: true }
  });
  const testPlayer = await prisma.player.findFirst({ where: { name: playerName }, select: { id: true } });
  const academyApplication = applicationRegistrationNumber
    ? await prisma.academyApplication.findUnique({ where: { registrationNumber: applicationRegistrationNumber }, select: { id: true } })
    : null;
  const coachApplications = await prisma.coachApplication.findMany({
    where: { registrationNumber: { in: [coachApplicationRegistrationNumber, coachDocumentApplicationRegistrationNumber].filter(Boolean) } },
    select: { id: true }
  });
  const notificationApplicationIds = [
    academyApplication?.id,
    ...coachApplications.map(({ id }) => id)
  ].filter((id) => typeof id === "string");

  if (notificationApplicationIds.length) {
    await prisma.notificationOutbox.deleteMany({
      where: { applicationId: { in: notificationApplicationIds } }
    });
  }

  const auditActorIds = testUsers.map(({ id }) => id);
  const auditEntityIds = [
    ...auditActorIds,
    testPlayer?.id,
    academyApplication?.id,
    ...coachApplications.map(({ id }) => id)
  ].filter(Boolean);
  if (auditActorIds.length || auditEntityIds.length) {
    await prisma.auditLog.deleteMany({
      where: {
        OR: [
          ...(auditActorIds.length ? [{ actorUserId: { in: auditActorIds } }] : []),
          ...(auditEntityIds.length ? [{ entityId: { in: auditEntityIds } }] : [])
        ]
      }
    });
  }
  await prisma.player.deleteMany({ where: { name: { in: [playerName, pendingPlayerName] } } });
  if (applicationRegistrationNumber) {
    await prisma.academyApplication.deleteMany({ where: { registrationNumber: applicationRegistrationNumber } });
  }
  if (coachApplicationRegistrationNumber) {
    await prisma.coachApplication.deleteMany({ where: { registrationNumber: coachApplicationRegistrationNumber } });
  }
  if (coachDocumentApplicationRegistrationNumber) {
    await prisma.coachApplication.deleteMany({ where: { registrationNumber: coachDocumentApplicationRegistrationNumber } });
  }
  await prisma.user.deleteMany({ where: { email: { in: [userEmail, publicEmail, staffEmail] } } });
    } finally {
    await prisma.$disconnect();
  }
}
