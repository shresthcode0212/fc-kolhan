import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, Download, Eye, X } from "lucide-react";
import { apiRequest, downloadApiFile } from "./api";
import type { CoachApplication, CoachApplicationData, CoachApplicationDocument, CoachApplicationReceipt } from "./api";
import { ApplicationPreview, createApplicationPreviewSection, downloadApplicationPreviewImage } from "./application-preview";
import type { ApplicationPreviewSection } from "./application-preview";
import { DateOfBirthPicker, FormSelect, getAgeCategory, isValidAadhaarNumber, SearchableCountrySelect } from "./academy-applications";
import { applicationDocumentAccept, getApplicationDocumentError } from "./application-documents";
import { getPinCodeLookupMessage, usePinCodeLookup } from "./pincode-lookup";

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
];

const courseFees: Record<string, string> = {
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

const documentOptions = [
  { field: "passportPhoto", label: "Passport-size photograph", required: true },
  { field: "educationCertificate", label: "Educational qualification certificate", required: true },
  { field: "playingCertificate", label: "Football playing certificate", required: false },
  { field: "coachingCertificate", label: "Previous coaching certificate", required: false },
  { field: "identityProof", label: "Identity proof", required: false }
] as const;
type CoachDocumentField = (typeof documentOptions)[number]["field"];
const weekDays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const playingLevels = [
  "Beginner / Recreational",
  "School level",
  "District level",
  "State level",
  "National level",
  "Professional level"
];
const qualificationOptions = [
  "Primary",
  "Secondary",
  "Higher Secondary",
  "Diploma",
  "Bachelor's degree",
  "Master's degree",
  "Doctoral degree",
  "Other"
];

function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function calculateAge(dateOfBirth: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return undefined;
  const date = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== dateOfBirth) return undefined;
  const today = new Date();
  let age = today.getFullYear() - date.getUTCFullYear();
  if (today.getMonth() + 1 < date.getUTCMonth() + 1 ||
    (today.getMonth() + 1 === date.getUTCMonth() + 1 && today.getDate() < date.getUTCDate())) {
    age -= 1;
  }
  return age >= 0 ? age : undefined;
}

function createEmptyCoachForm(): CoachApplicationData {
  return {
    firstName: "",
    middleName: "",
    lastName: "",
    dateOfBirth: "",
    ageCategory: "",
    gender: "",
    nationality: "",
    aadhaarNumber: "",
    mobileNumber: "",
    alternateMobileNumber: "",
    emailAddress: "",
    residentialAddress: "",
    cityVillage: "",
    district: "",
    state: "",
    pinCode: "",
    highestEducationalQualification: "",
    schoolCollegeUniversity: "",
    yearOfPassing: "",
    computerLiteracy: "",
    playedFootballBefore: "",
    previousPlayingClub: "",
    highestLevelPlayed: "",
    coachedFootballBefore: "",
    previousCoachingClub: "",
    ageGroupsCoached: "",
    yearsOfCoachingExperience: "",
    course: "",
    preferredLearningFormat: "",
    preferredTrainingLocation: "",
    preferredBatch: "",
    reasonForJoining: "",
    careerObjective: "",
    preferredDays: [],
    preferredTrainingTime: "",
    earliestJoiningDate: "",
    emergencyContactName: "",
    emergencyRelationship: "",
    emergencyMobileNumber: "",
    emergencyAlternateNumber: "",
    documentsSubmitted: [],
    agreementsRead: false,
    declarationAccurate: false,
    academyRules: false,
    privacyConsent: false,
    photoConsent: false,
    applicantSignature: "",
    signatureDate: getLocalDateString(),
    courseFee: "",
    paymentMode: "",
    transactionId: "",
    receiptNumber: ""
  };
}

function CoachInput({
  label,
  value,
  onChange,
  type = "text",
  required = false,
  readOnly = false,
  placeholder,
  hint,
  maxLength,
  pattern,
  min,
  max,
  inputMode,
  error,
  disabled = false
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  type?: string;
  required?: boolean;
  readOnly?: boolean;
  placeholder?: string;
  hint?: string;
  maxLength?: number;
  pattern?: string;
  min?: string;
  max?: string;
  inputMode?: "text" | "numeric" | "decimal" | "email" | "tel";
  error?: string;
  disabled?: boolean;
}) {
  return (
    <label className="academy-form-field">
      <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
      <input
        type={type}
        value={value}
        onChange={onChange ? (event) => onChange(event.currentTarget.value) : undefined}
        required={required}
        readOnly={readOnly}
        aria-readonly={readOnly}
        placeholder={placeholder}
        maxLength={maxLength}
        pattern={pattern}
        min={min}
        max={max}
        inputMode={inputMode}
        disabled={disabled}
        aria-invalid={Boolean(error)}
      />
      {error ? <small className="field-error" role="alert">{error}</small> : hint && <small>{hint}</small>}
    </label>
  );
}

function CoachTextArea({
  label,
  value,
  onChange,
  required = false,
  hint,
  maxLength = 1000
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  hint?: string;
  maxLength?: number;
}) {
  return (
    <label className="academy-form-field academy-form-field-wide">
      <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
      <textarea value={value} onChange={(event) => onChange(event.currentTarget.value)} required={required} maxLength={maxLength} rows={3} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

function CoachCheck({ label, checked, onChange, required = false }: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  required?: boolean;
}) {
  return (
    <label className="academy-check">
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.currentTarget.checked)} required={required} />
      <span>{label}</span>
    </label>
  );
}

function CoachRadioGroup({ label, value, onChange, required = true }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <div className="academy-form-field academy-form-field-wide">
      <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
      <div className="academy-radio-row">
        {["Yes", "No"].map((answer) => (
          <label key={answer}>
            <input type="radio" name={label} value={answer} checked={value === answer} onChange={() => onChange(answer)} required={required} />
            {answer}
          </label>
        ))}
      </div>
    </div>
  );
}

function createCoachApplicationPreview(data: CoachApplicationData): ApplicationPreviewSection[] {
  const personalInformation = {
    ...data,
    age: String(calculateAge(data.dateOfBirth))
  };
  return [
    createApplicationPreviewSection("Personal information", personalInformation, [
      { key: "firstName", label: "First name" },
      { key: "middleName", label: "Middle name" },
      { key: "lastName", label: "Last name" },
      { key: "dateOfBirth", label: "Date of birth" },
      { key: "age", label: "Age" },
      { key: "gender", label: "Gender" },
      { key: "nationality", label: "Nationality" },
      { key: "aadhaarNumber", label: "Aadhaar number" },
      { key: "mobileNumber", label: "Mobile number" },
      { key: "alternateMobileNumber", label: "Alternate mobile number" },
      { key: "emailAddress", label: "Email address" }
    ]),
    createApplicationPreviewSection("Address", data, [
      { key: "residentialAddress", label: "Residential address" },
      { key: "cityVillage", label: "City / village" },
      { key: "district", label: "District" },
      { key: "state", label: "State" },
      { key: "pinCode", label: "PIN code" }
    ]),
    createApplicationPreviewSection("Education", data, [
      { key: "highestEducationalQualification", label: "Highest educational qualification" },
      { key: "schoolCollegeUniversity", label: "School / college / university" },
      { key: "yearOfPassing", label: "Year of passing" },
      { key: "computerLiteracy", label: "Computer literacy" }
    ]),
    createApplicationPreviewSection("Football experience", data, [
      { key: "playedFootballBefore", label: "Played football before" },
      { key: "previousPlayingClub", label: "Previous playing club" },
      { key: "highestLevelPlayed", label: "Highest level played" },
      { key: "coachedFootballBefore", label: "Coached football before" },
      { key: "previousCoachingClub", label: "Previous coaching club" },
      { key: "ageGroupsCoached", label: "Age groups coached" },
      { key: "yearsOfCoachingExperience", label: "Years of coaching experience" }
    ]),
    createApplicationPreviewSection("Course selection", data, [
      { key: "course", label: "Course" },
      { key: "preferredLearningFormat", label: "Preferred learning format" },
      { key: "preferredTrainingLocation", label: "Preferred training location" },
      { key: "preferredBatch", label: "Preferred batch" },
      { key: "reasonForJoining", label: "Reason for joining" },
      { key: "careerObjective", label: "Career objective" }
    ]),
    createApplicationPreviewSection("Availability and emergency contact", data, [
      { key: "preferredDays", label: "Preferred days" },
      { key: "preferredTrainingTime", label: "Preferred training time" },
      { key: "earliestJoiningDate", label: "Earliest joining date" },
      { key: "emergencyContactName", label: "Emergency contact name" },
      { key: "emergencyRelationship", label: "Relationship" },
      { key: "emergencyMobileNumber", label: "Emergency mobile number" },
      { key: "emergencyAlternateNumber", label: "Emergency alternate number" }
    ]),
    createApplicationPreviewSection("Documents and declaration", data, [
      { key: "documentsSubmitted", label: "Documents submitted" },
      { key: "agreementsRead", label: "Agreements and declaration read" },
      { key: "declarationAccurate", label: "Information declared accurate" },
      { key: "academyRules", label: "Academy rules accepted" },
      { key: "privacyConsent", label: "Privacy consent" },
      { key: "photoConsent", label: "Photo and video consent" },
      { key: "applicantSignature", label: "Applicant signature" },
      { key: "signatureDate", label: "Date signed" }
    ]),
    createApplicationPreviewSection("Payment details", data, [
      { key: "courseFee", label: "Course fee" },
      { key: "paymentMode", label: "Payment mode" },
      { key: "transactionId", label: "Transaction ID" },
      { key: "receiptNumber", label: "Receipt number" }
    ])
  ];
}

export function PublicCoachApplicationPage() {
  const [form, setForm] = useState(createEmptyCoachForm);
  const [documentFiles, setDocumentFiles] = useState<Partial<Record<CoachDocumentField, File>>>({});
  const [documentErrors, setDocumentErrors] = useState<Partial<Record<CoachDocumentField, string>>>({});
  const [submission, setSubmission] = useState<{ receipt: CoachApplicationReceipt; preview: ApplicationPreviewSection[] }>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [isDownloadingPreview, setIsDownloadingPreview] = useState(false);
  const [previewDownloadError, setPreviewDownloadError] = useState("");
  const pinCodeLookup = usePinCodeLookup(form.pinCode);
  const autoFilledAddressFields = useRef({ cityVillage: false, district: false, state: false });
  const aadhaarError = form.aadhaarNumber.length === 12 && !isValidAadhaarNumber(form.aadhaarNumber)
    ? "This number fails the Aadhaar checksum. Check the number."
    : undefined;

  useEffect(() => {
    if (pinCodeLookup.status !== "found") return;

    setForm((current) => {
      const next = { ...current };
      if (autoFilledAddressFields.current.cityVillage || !current.cityVillage.trim()) {
        next.cityVillage = pinCodeLookup.location.city;
        autoFilledAddressFields.current.cityVillage = Boolean(pinCodeLookup.location.city);
      }
      if (autoFilledAddressFields.current.district || !current.district.trim()) {
        next.district = pinCodeLookup.location.district;
        autoFilledAddressFields.current.district = Boolean(pinCodeLookup.location.district);
      }
      if (autoFilledAddressFields.current.state || !current.state.trim()) {
        next.state = pinCodeLookup.location.state;
        autoFilledAddressFields.current.state = Boolean(pinCodeLookup.location.state);
      }
      return next;
    });
  }, [pinCodeLookup]);

  function setField<K extends keyof CoachApplicationData>(field: K, value: CoachApplicationData[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function setAgreementsRead(checked: boolean) {
    setForm((current) => ({
      ...current,
      agreementsRead: checked,
      declarationAccurate: checked,
      academyRules: checked,
      privacyConsent: checked,
      photoConsent: checked
    }));
  }

  function setPlayedFootballBefore(value: string) {
    setForm((current) => ({
      ...current,
      playedFootballBefore: value,
      previousPlayingClub: value === "Yes" ? current.previousPlayingClub : "",
      highestLevelPlayed: value === "Yes" ? current.highestLevelPlayed : ""
    }));
  }

  function setCoachedFootballBefore(value: string) {
    setForm((current) => ({
      ...current,
      coachedFootballBefore: value,
      previousCoachingClub: value === "Yes" ? current.previousCoachingClub : "",
      ageGroupsCoached: value === "Yes" ? current.ageGroupsCoached : "",
      yearsOfCoachingExperience: value === "Yes" ? current.yearsOfCoachingExperience : ""
    }));
  }

  function setLearningFormat(value: string) {
    setForm((current) => ({
      ...current,
      preferredLearningFormat: value,
      preferredTrainingLocation: value === "Online" ? "" : current.preferredTrainingLocation
    }));
  }

  function setAddressField(field: "cityVillage" | "district" | "state", value: string) {
    autoFilledAddressFields.current[field] = false;
    setField(field, value);
  }

  function setPinCode(value: string) {
    setForm((current) => current.pinCode === value ? current : {
      ...current,
      pinCode: value,
      cityVillage: autoFilledAddressFields.current.cityVillage ? "" : current.cityVillage,
      district: autoFilledAddressFields.current.district ? "" : current.district,
      state: autoFilledAddressFields.current.state ? "" : current.state
    });
  }

  function toggleListValue(field: "preferredDays" | "documentsSubmitted", value: string, checked: boolean) {
    setForm((current) => ({
      ...current,
      [field]: checked
        ? [...current[field], value]
        : current[field].filter((item) => item !== value)
    }));
  }

  function toggleDocument(document: (typeof documentOptions)[number], checked: boolean) {
    toggleListValue("documentsSubmitted", document.label, checked);
    if (!checked) {
      setDocumentFiles((current) => {
        const next = { ...current };
        delete next[document.field];
        return next;
      });
      setDocumentErrors((current) => ({ ...current, [document.field]: undefined }));
    }
  }

  function setDocumentFile(field: CoachDocumentField, label: string, file?: File) {
    if (!file) return;
    const fileError = getApplicationDocumentError(file);
    if (fileError) {
      setDocumentErrors((current) => ({
        ...current,
        [field]: fileError
      }));
      return;
    }

    setDocumentFiles((current) => ({ ...current, [field]: file }));
    setDocumentErrors((current) => ({ ...current, [field]: undefined }));
    setForm((current) => ({
      ...current,
      documentsSubmitted: current.documentsSubmitted.includes(label)
        ? current.documentsSubmitted
        : [...current.documentsSubmitted, label]
    }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!form.dateOfBirth) {
      setError("Select your date of birth.");
      return;
    }
    if (form.aadhaarNumber && !isValidAadhaarNumber(form.aadhaarNumber)) {
      setError("Enter a valid 12-digit Aadhaar number, or leave it blank if it is not required.");
      return;
    }
    if (form.preferredDays.length === 0) {
      setError("Select at least one preferred training day.");
      return;
    }
    if (form.course === "AIFF D Certificate" && (calculateAge(form.dateOfBirth) ?? 0) < 18) {
      setError("Applicants for the AIFF D Certificate must be at least 18 years old.");
      return;
    }
    setIsSubmitting(true);
    try {
      const formData = new FormData();
      const submittedApplication: CoachApplicationData = {
        ...form,
        courseFee: courseFees[form.course] ?? ""
      };
      formData.append("application", JSON.stringify(submittedApplication));
      for (const [field, file] of Object.entries(documentFiles)) {
        if (file) formData.append(field, file, file.name);
      }
      const application = await apiRequest<CoachApplicationReceipt>("/coach-applications", {
        method: "POST",
        body: formData
      });
      setSubmission({ receipt: application, preview: createCoachApplicationPreview(submittedApplication) });
      setForm(createEmptyCoachForm());
      setDocumentFiles({});
      setDocumentErrors({});
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "The application could not be submitted.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function downloadPreview() {
    if (!submission) return;
    setPreviewDownloadError("");
    setIsDownloadingPreview(true);
    try {
      await downloadApplicationPreviewImage("Coach application", submission.receipt.registrationNumber, submission.preview);
    } catch (downloadError) {
      setPreviewDownloadError(downloadError instanceof Error ? downloadError.message : "The preview image could not be downloaded.");
    } finally {
      setIsDownloadingPreview(false);
    }
  }

  if (submission) {
    return (
      <section className="academy-application-page">
        <div className="academy-application-confirmation" role="status">
          <span className="academy-section-number">APPLICATION RECEIVED</span>
          <h1>Thank you for applying.</h1>
          <p>Your coach application has been received by FC Kolhan. Keep this reference for your records.</p>
          <strong>{submission.receipt.registrationNumber}</strong>
          <h2 className="academy-preview-heading">Submitted form preview</h2>
          <ApplicationPreview sections={submission.preview} />
          {previewDownloadError && <p className="field-error" role="alert">{previewDownloadError}</p>}
          <div className="academy-preview-actions">
            <button type="button" className="button button-green" disabled={isDownloadingPreview} onClick={() => void downloadPreview()}>
              <Download size={15} />{isDownloadingPreview ? "Preparing image..." : "DOWNLOAD IMAGE"}
            </button>
            <Link className="button button-outline-dark" to="/academy"><ArrowLeft size={15} /> BACK TO THE ACADEMY</Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="academy-application-page">
      <header className="academy-application-heading">
        <div className="academy-application-breadcrumb">
          <Link className="academy-back-link" to="/academy"><ArrowLeft size={15} /> Academy</Link>
          <span className="eyebrow">FC KOLHAN · COACH EDUCATION</span>
        </div>
        <h1>COACH APPLICATION</h1>
        <p>Complete each section to apply for a coach education course. Fields marked with * are required.</p>
      </header>

      <form className="academy-application-form" onSubmit={submit}>
        <p className="academy-privacy-note">
          Your application details are encrypted in storage and visible only to authorized management staff.
          Uploaded documents are encrypted in storage and available only to authorized management staff. This form does not process payments.
        </p>

        <fieldset className="academy-form-section">
          <legend>1. Personal Information</legend>
          <div className="academy-form-grid">
            <div className="academy-name-fields">
              <CoachInput label="First name" value={form.firstName} onChange={(value) => setField("firstName", value)} required maxLength={80} />
              <CoachInput label="Middle name" value={form.middleName} onChange={(value) => setField("middleName", value)} maxLength={80} />
              <CoachInput label="Last name" value={form.lastName} onChange={(value) => setField("lastName", value)} required maxLength={80} />
            </div>
            <DateOfBirthPicker
              value={form.dateOfBirth}
              onChange={(value) => setForm((current) => ({
                ...current,
                dateOfBirth: value,
                ageCategory: getAgeCategory(value)
              }))}
            />
            <CoachInput
              label="Age"
              value={form.dateOfBirth ? String(calculateAge(form.dateOfBirth)) : ""}
              readOnly
              required
              hint="Automatically calculated from date of birth."
            />
            <FormSelect label="Gender (optional)" value={form.gender} options={["Male", "Female", "Other", "Prefer not to say"]} onChange={(value) => setField("gender", value)} placeholder="Select (optional)" />
            <SearchableCountrySelect value={form.nationality} onChange={(value) => setField("nationality", value)} />
            <CoachInput
              label="Aadhaar number (optional)"
              value={form.aadhaarNumber}
              onChange={(value) => setField("aadhaarNumber", value)}
              placeholder="12 digits, no spaces"
              inputMode="numeric"
              pattern="[2-9][0-9]{11}"
              maxLength={12}
              hint="Provide only if required for verified admission. This checks format and checksum only, not identity."
              error={aadhaarError}
            />
            <p className="academy-form-help academy-form-field-wide">Upload your passport-size photograph in section 9.</p>
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>2. Contact Information</legend>
          <div className="academy-form-grid">
            <CoachInput label="Mobile number" value={form.mobileNumber} onChange={(value) => setField("mobileNumber", value)} required type="tel" inputMode="tel" pattern="\+?[0-9 ()-]{7,20}" maxLength={20} />
            <CoachInput label="Alternate mobile number" value={form.alternateMobileNumber} onChange={(value) => setField("alternateMobileNumber", value)} type="tel" inputMode="tel" pattern="\+?[0-9 ()-]{7,20}" maxLength={20} />
            <CoachInput label="Email address" value={form.emailAddress} onChange={(value) => setField("emailAddress", value)} required type="email" maxLength={254} />
            <CoachInput label="Current residential address" value={form.residentialAddress} onChange={(value) => setField("residentialAddress", value)} required maxLength={400} />
            <CoachInput label="City / Village" value={form.cityVillage} onChange={(value) => setAddressField("cityVillage", value)} required maxLength={100} />
            <CoachInput label="District" value={form.district} onChange={(value) => setAddressField("district", value)} required maxLength={100} />
            <CoachInput label="State" value={form.state} onChange={(value) => setAddressField("state", value)} required maxLength={100} />
            <CoachInput label="PIN code" value={form.pinCode} onChange={setPinCode} required inputMode="numeric" pattern="\d{6}" maxLength={6} />
            <p className="academy-form-help academy-form-field-wide" role="status" aria-live="polite">{getPinCodeLookupMessage(pinCodeLookup)}</p>
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>3. Educational Qualifications</legend>
          <div className="academy-form-grid">
            <FormSelect label="Highest educational qualification" value={form.highestEducationalQualification} options={qualificationOptions} onChange={(value) => setField("highestEducationalQualification", value)} required />
            <CoachInput label="School / College / University name" value={form.schoolCollegeUniversity} onChange={(value) => setField("schoolCollegeUniversity", value)} required maxLength={160} />
            <CoachInput label="Year of passing" value={form.yearOfPassing} onChange={(value) => setField("yearOfPassing", value)} required inputMode="numeric" pattern="\d{4}" maxLength={4} />
            <FormSelect
              label="Computer literacy (optional)"
              value={form.computerLiteracy}
              options={["Yes", "No"]}
              placeholder="Select (optional)"
              onChange={(value) => setField("computerLiteracy", value === "Yes" || value === "No" ? value : "")}
            />
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>4. Football Background</legend>
          <div className="academy-form-grid">
            <CoachRadioGroup label="Have you played football before?" value={form.playedFootballBefore} onChange={setPlayedFootballBefore} />
            <fieldset className="academy-form-dependent" disabled={form.playedFootballBefore !== "Yes"}>
              <legend>Playing details</legend>
              <div className="academy-form-dependent-grid">
                <CoachInput label="Previous club / academy" value={form.previousPlayingClub} onChange={(value) => setField("previousPlayingClub", value)} maxLength={160} />
                <FormSelect label="Highest level played" value={form.highestLevelPlayed} options={playingLevels} onChange={(value) => setField("highestLevelPlayed", value)} />
              </div>
            </fieldset>
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>5. Coaching Experience</legend>
          <div className="academy-form-grid">
            <CoachRadioGroup label="Have you coached football before?" value={form.coachedFootballBefore} onChange={setCoachedFootballBefore} />
            <fieldset className="academy-form-dependent" disabled={form.coachedFootballBefore !== "Yes"}>
              <legend>Coaching details</legend>
              <div className="academy-form-dependent-grid">
                <CoachInput label="Previous club / academy" value={form.previousCoachingClub} onChange={(value) => setField("previousCoachingClub", value)} maxLength={160} />
                <CoachInput label="Age groups coached" value={form.ageGroupsCoached} onChange={(value) => setField("ageGroupsCoached", value)} maxLength={240} />
                <CoachInput label="Years of coaching experience" value={form.yearsOfCoachingExperience} onChange={(value) => setField("yearsOfCoachingExperience", value)} inputMode="decimal" pattern="\d{1,2}(\.\d{1,2})?" maxLength={5} />
              </div>
            </fieldset>
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>6. Course Selection</legend>
          <p className="academy-form-help">Listed course fees are the course fees supplied by the academy. Host / organisation charges may apply separately where specified. Fitness &amp; Conditioning fees are to be confirmed. Applicants for the AIFF D Certificate must be at least 18 years old.</p>
          <div className="academy-form-grid">
            <FormSelect label="Course applying for" value={form.course} options={coachCourses} onChange={(value) => {
              setField("course", value);
              setField("courseFee", courseFees[value] ?? "");
            }} required />
            <FormSelect label="Preferred learning format" value={form.preferredLearningFormat} options={["Online", "Offline", "Hybrid"]} onChange={setLearningFormat} required />
            <CoachInput
              label="Preferred training location"
              value={form.preferredTrainingLocation}
              onChange={(value) => setField("preferredTrainingLocation", value)}
              maxLength={160}
              disabled={form.preferredLearningFormat === "Online"}
              hint={form.preferredLearningFormat === "Online" ? "Not needed for online learning." : undefined}
            />
            <FormSelect label="Preferred batch" value={form.preferredBatch} options={["Morning Batch", "Afternoon Batch", "Evening Batch", "Weekend Batch"]} onChange={(value) => setField("preferredBatch", value)} placeholder="Select a batch (optional)" />
            <CoachTextArea label="Reason for joining the course" value={form.reasonForJoining} onChange={(value) => setField("reasonForJoining", value)} required maxLength={2000} />
            <CoachTextArea label="Career objective after completing the course" value={form.careerObjective} onChange={(value) => setField("careerObjective", value)} required maxLength={2000} />
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>7. Availability</legend>
          <div className="academy-form-grid">
            <div className="academy-form-field academy-form-field-wide">
              <span>Preferred days <b aria-hidden="true"> *</b></span>
              <div className="academy-radio-row academy-day-options">
                {weekDays.map((day) => (
                  <label key={day}>
                    <input type="checkbox" checked={form.preferredDays.includes(day)} onChange={(event) => toggleListValue("preferredDays", day, event.currentTarget.checked)} />
                    {day}
                  </label>
                ))}
              </div>
            </div>
            <CoachInput label="Preferred training time" value={form.preferredTrainingTime} onChange={(value) => setField("preferredTrainingTime", value)} required maxLength={120} placeholder="For example, weekday evenings" />
            <CoachInput label="Earliest joining date" value={form.earliestJoiningDate} onChange={(value) => setField("earliestJoiningDate", value)} required type="date" min={getLocalDateString()} />
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>8. Emergency Contact</legend>
          <div className="academy-form-grid">
            <CoachInput label="Emergency contact name" value={form.emergencyContactName} onChange={(value) => setField("emergencyContactName", value)} required maxLength={120} />
            <CoachInput label="Relationship" value={form.emergencyRelationship} onChange={(value) => setField("emergencyRelationship", value)} required maxLength={80} />
            <CoachInput label="Mobile number" value={form.emergencyMobileNumber} onChange={(value) => setField("emergencyMobileNumber", value)} required type="tel" inputMode="tel" pattern="\+?[0-9 ()-]{7,20}" maxLength={20} />
            <CoachInput label="Alternate number (optional)" value={form.emergencyAlternateNumber} onChange={(value) => setField("emergencyAlternateNumber", value)} type="tel" inputMode="tel" pattern="\+?[0-9 ()-]{7,20}" maxLength={20} />
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>9. Documents Submitted</legend>
          <p className="academy-form-help">Upload PDF, JPG, JPEG, or PNG files up to 2 MB each. Files are encrypted and only authorized management staff can download them. Identity proof is only needed when the academy requests it for verified admission.</p>
          <div className="academy-document-grid">
            {documentOptions.map((document) => {
              const file = documentFiles[document.field];
              return (
                <div className="academy-document-item" key={document.field}>
                  <CoachCheck
                    label={document.required ? `${document.label} *` : document.label}
                    checked={form.documentsSubmitted.includes(document.label)}
                    onChange={(checked) => toggleDocument(document, checked)}
                    required={document.required}
                  />
                  <div className="academy-document-control">
                    <label className="academy-document-upload">
                      <input
                        type="file"
                        accept={applicationDocumentAccept}
                        disabled={isSubmitting}
                        onChange={(event) => {
                          setDocumentFile(document.field, document.label, event.currentTarget.files?.[0]);
                          event.currentTarget.value = "";
                        }}
                      />
                      Upload
                    </label>
                    {file && <small className="academy-document-filename" title={file.name}>{file.name}</small>}
                    {documentErrors[document.field] && <small className="field-error" role="alert">{documentErrors[document.field]}</small>}
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>10. Agreements and Declaration</legend>
          <div className="academy-declaration-list">
            <div className="academy-agreement-group">
              <CoachCheck label="I have read all agreements and declarations in this section." checked={form.agreementsRead} onChange={setAgreementsRead} required />
              <div className="academy-agreement-items" role="region" aria-label="Required agreements and declarations" tabIndex={0}>
                <CoachCheck label="I declare that the information provided is true and complete to the best of my knowledge." checked={form.declarationAccurate} onChange={(checked) => setField("declarationAccurate", checked)} required />
                <CoachCheck label="I agree to follow FC Kolhan Academy rules, safety procedures, and code of conduct." checked={form.academyRules} onChange={(checked) => setField("academyRules", checked)} required />
                <CoachCheck label="I consent to FC Kolhan using my personal information for admission administration and related contact." checked={form.privacyConsent} onChange={(checked) => setField("privacyConsent", checked)} required />
                <div className="academy-agreement-optional">
                  <CoachCheck label="I give separate optional consent for photography / video use." checked={form.photoConsent} onChange={(checked) => setField("photoConsent", checked)} />
                </div>
              </div>
            </div>
          </div>
          <div className="academy-form-grid academy-signature-fields">
            <CoachInput label="Applicant signature (type full name)" value={form.applicantSignature} onChange={(value) => setField("applicantSignature", value)} required maxLength={120} />
            <CoachInput label="Date signed" type="date" value={form.signatureDate} readOnly required hint="Automatically set to today's date." />
          </div>
        </fieldset>

        <fieldset className="academy-form-section academy-payment-section">
          <legend>11. Payment Details</legend>
          <p className="academy-form-help">Payment is not processed here. Enter payment details only if payment has already been arranged with the academy.</p>
          <div className="academy-form-grid">
            <CoachInput
              label="Admission fee"
              value={form.course ? (form.courseFee ? `₹${Number(form.courseFee).toLocaleString("en-IN")}` : "Fee to be confirmed") : ""}
              readOnly
              hint="Automatically set from the selected course. Host / organisation charges may be additional."
            />
            <FormSelect label="Payment mode" value={form.paymentMode} options={["UPI", "Bank Transfer", "Card"]} onChange={(value) => setField("paymentMode", value)} />
            <CoachInput label="Transaction ID" value={form.transactionId} onChange={(value) => setField("transactionId", value)} maxLength={120} />
            <CoachInput label="Receipt number" value={form.receiptNumber} onChange={(value) => setField("receiptNumber", value)} maxLength={80} />
          </div>
        </fieldset>
        {error && <p className="field-error" role="alert">{error}</p>}
        <div className="academy-submit-row">
          <Link className="button button-outline-dark" to="/academy"><ArrowLeft size={15} /> CANCEL</Link>
          <button className="button button-green" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "SUBMITTING..." : "SUBMIT APPLICATION"} <ArrowRight size={15} />
          </button>
        </div>
      </form>
    </div>
  );
}

function displayCoachValue(value: string | string[] | boolean | null | undefined): string {
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "None selected";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value?.trim() || "Not provided";
}

function formatCourseFee(value: string): string {
  return value ? `₹${Number(value).toLocaleString("en-IN")}` : "Fee to be confirmed";
}

function CoachInfoGroup({ title, rows }: { title: string; rows: Array<[string, string | string[] | boolean | null | undefined]> }) {
  return (
    <section className="academy-application-info">
      <h3>{title}</h3>
      <dl>
        {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{displayCoachValue(value)}</dd></div>)}
      </dl>
    </section>
  );
}

function CoachApplicationDetail({ application, onClose, canReview, canDownload }: {
  application: CoachApplication;
  onClose: () => void;
  canReview: boolean;
  canDownload: boolean;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(application.status);
  const [remarks, setRemarks] = useState(application.remarks ?? "");
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string>();
  const [documentDownloadError, setDocumentDownloadError] = useState("");
  const updateMutation = useMutation({
    mutationFn: () => apiRequest<CoachApplication>(`/coach-applications/${application.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, remarks })
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["coach-applications"] });
      onClose();
    }
  });
  const fullName = [application.firstName, application.middleName, application.lastName].filter(Boolean).join(" ");
  const educationRows: Array<[string, string | undefined]> = [
    ["Highest qualification", application.highestEducationalQualification],
    ["Institution", application.schoolCollegeUniversity],
    ...(application.streamSpecialization ? [["Stream / Specialization", application.streamSpecialization] as [string, string]] : []),
    ["Year of passing", application.yearOfPassing],
    ...(application.additionalQualifications ? [["Additional qualifications", application.additionalQualifications] as [string, string]] : []),
    ["Computer literacy", application.computerLiteracy]
  ];
  const footballRows: Array<[string, string | undefined]> = [
    ["Played football before", application.playedFootballBefore],
    ...(application.playingExperience ? [["Playing experience", application.playingExperience] as [string, string]] : []),
    ["Previous club / academy", application.previousPlayingClub],
    ["Highest level played", application.highestLevelPlayed],
    ["Preferred position", application.preferredPlayingPosition],
    ...(application.footballAchievements ? [["Achievements", application.footballAchievements] as [string, string]] : [])
  ];

  async function downloadDocument(document: CoachApplicationDocument) {
    setDownloadingDocumentId(document.id);
    setDocumentDownloadError("");
    try {
      await downloadApiFile(
        `/coach-applications/${application.id}/documents/${document.id}`,
        document.fileName
      );
    } catch (downloadError) {
      setDocumentDownloadError(downloadError instanceof Error ? downloadError.message : "The file could not be downloaded.");
    } finally {
      setDownloadingDocumentId(undefined);
    }
  }

  return (
    <div className="academy-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="academy-application-dialog" role="dialog" aria-modal="true" aria-labelledby="coach-application-title">
        <header className="academy-application-dialog-heading">
          <div>
            <span className="academy-section-number">{application.registrationNumber}</span>
            <h2 id="coach-application-title">{fullName}</h2>
            <p>Submitted {new Date(application.createdAt).toLocaleString()}</p>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close application"><X /></button>
        </header>
        <div className="academy-application-detail-grid">
          <CoachInfoGroup title="Personal information" rows={[
            ["Date of birth", application.dateOfBirth],
            ["Age category", application.ageCategory],
            ["Gender", application.gender],
            ["Nationality", application.nationality],
            ["Aadhaar number", application.aadhaarNumber]
          ]} />
          <CoachInfoGroup title="Contact information" rows={[
            ["Mobile", application.mobileNumber],
            ["Alternate mobile", application.alternateMobileNumber],
            ["Email", application.emailAddress],
            ["Residential address", application.residentialAddress],
            ["City / Village", application.cityVillage],
            ["District", application.district],
            ["State", application.state],
            ["PIN code", application.pinCode]
          ]} />
          <CoachInfoGroup title="Educational qualifications" rows={educationRows} />
          <CoachInfoGroup title="Football background" rows={footballRows} />
          <CoachInfoGroup title="Coaching experience" rows={[
            ["Coached before", application.coachedFootballBefore],
            ["Previous coaching experience", application.previousCoachingExperience],
            ["Previous club / academy", application.previousCoachingClub],
            ["Age groups coached", application.ageGroupsCoached],
            ["Years of experience", application.yearsOfCoachingExperience],
            ["Qualifications / certificates", application.coachingQualifications],
            ["Achievements", application.coachingAchievements]
          ]} />
          <CoachInfoGroup title="Course selection" rows={[
            ["Course", application.course],
            ["Learning format", application.preferredLearningFormat],
            ["Training location", application.preferredTrainingLocation],
            ["Preferred batch", application.preferredBatch],
            ["Reason for joining", application.reasonForJoining],
            ["Career objective", application.careerObjective]
          ]} />
          <CoachInfoGroup title="Availability" rows={[
            ["Preferred days", application.preferredDays],
            ["Preferred training time", application.preferredTrainingTime],
            ["Hours per week", application.availableHoursPerWeek],
            ["Earliest joining date", application.earliestJoiningDate]
          ]} />
          <CoachInfoGroup title="Emergency contact" rows={[
            ["Name", application.emergencyContactName],
            ["Relationship", application.emergencyRelationship],
            ["Mobile", application.emergencyMobileNumber],
            ["Alternate number", application.emergencyAlternateNumber]
          ]} />
          <CoachInfoGroup title="Documents submitted" rows={[
            ["Checklist", application.documentsSubmitted]
          ]} />
          <section className="academy-application-info">
            <h3>Uploaded documents</h3>
            {application.documents?.length ? (
              <ul className="academy-uploaded-document-list">
                {application.documents.map((document) => (
                  <li key={document.id}>
                    <span>
                      <strong>{document.documentType}</strong>
                      <small>{document.fileName} · {(document.fileSize / 1024).toFixed(1)} KB</small>
                    </span>
                    {canDownload && <button
                      type="button"
                      className="academy-document-download"
                      disabled={downloadingDocumentId === document.id}
                      onClick={() => void downloadDocument(document)}
                    >
                      {downloadingDocumentId === document.id ? "Downloading..." : "Download"}
                    </button>}
                  </li>
                ))}
              </ul>
            ) : <p>No files uploaded.</p>}
            {documentDownloadError && <p className="field-error" role="alert">{documentDownloadError}</p>}
          </section>
          <CoachInfoGroup title="Agreements and declaration" rows={[
            ["Read all agreements and declarations", application.agreementsRead],
            ["Applicant declaration", application.declarationAccurate],
            ["Academy rules agreement", application.academyRules],
            ["Personal information consent", application.privacyConsent],
            ["Photography / video consent", application.photoConsent],
            ["Applicant signature", application.applicantSignature],
            ["Date signed", application.signatureDate]
          ]} />
          <CoachInfoGroup title="Payment details" rows={[
            ["Admission fee", formatCourseFee(application.courseFee)],
            ["Payment mode", application.paymentMode],
            ["Transaction ID", application.transactionId],
            ["Receipt number", application.receiptNumber]
          ]} />
        </div>
        {canReview && <form className="academy-office-form" onSubmit={(event) => {
          event.preventDefault();
          updateMutation.mutate();
        }}>
          <h3>Office use only</h3>
          <div className="academy-office-grid">
            <label className="academy-form-field">
              <span>Registration status</span>
              <select value={status} onChange={(event) => setStatus(event.currentTarget.value as CoachApplication["status"])}>
                <option value="PENDING">Pending</option>
                <option value="APPROVED">Approved</option>
                <option value="REJECTED">Rejected</option>
              </select>
            </label>
            <label className="academy-form-field academy-form-field-wide">
              <span>Remarks</span>
              <textarea value={remarks} onChange={(event) => setRemarks(event.currentTarget.value)} rows={3} maxLength={4000} />
            </label>
          </div>
          {application.verifiedBy && <p className="academy-verified-by">Last reviewed by {application.verifiedBy}</p>}
          {updateMutation.error && <p className="field-error" role="alert">{updateMutation.error.message}</p>}
          <div className="academy-submit-row">
            <button className="button button-outline-dark" type="button" onClick={onClose}>CLOSE</button>
            <button className="button button-green" type="submit" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "SAVING..." : "SAVE REVIEW"}
            </button>
          </div>
        </form>}
      </section>
    </div>
  );
}

export function AdminCoachApplicationsPage({ canReview, canDownload }: { canReview: boolean; canDownload: boolean }) {
  const [selectedApplication, setSelectedApplication] = useState<CoachApplication>();
  const { data: applications = [], isLoading, isError, error } = useQuery<CoachApplication[]>({
    queryKey: ["coach-applications"],
    queryFn: () => apiRequest<CoachApplication[]>("/coach-applications")
  });

  return (
    <div className="content-page">
      <div className="page-title-row">
        <div><h1>Coach Applications</h1><p>Review and manage coach course applications.</p></div>
        <span className="count-pill">{applications.length} applications</span>
      </div>
      <div className="table-card">
        <div className="table-top"><strong>All Coach Applications</strong><span className="sample-note">Encrypted applicant information</span></div>
        <div className="responsive-table">
          <table>
            <thead><tr><th>APPLICANT</th><th>REFERENCE</th><th>COURSE</th><th>SUBMITTED</th><th>STATUS</th><th /></tr></thead>
            <tbody>
              {isLoading ? <tr><td colSpan={6}>Loading coach applications...</td></tr>
                : isError ? <tr><td colSpan={6} role="alert">{error.message || "Could not load coach applications."}</td></tr>
                  : applications.length === 0 ? <tr><td colSpan={6}>No coach applications have been submitted.</td></tr>
                    : applications.map((application) => (
                      <tr key={application.id}>
                        <td><strong>{[application.firstName, application.middleName, application.lastName].filter(Boolean).join(" ")}</strong></td>
                        <td>{application.registrationNumber}</td>
                        <td>{application.course}</td>
                        <td>{new Date(application.createdAt).toLocaleDateString()}</td>
                        <td><span className={`status ${application.status.toLowerCase()}`}>{application.status}</span></td>
                        <td><button className="more-button" aria-label={`Review ${application.firstName} ${application.lastName}`} onClick={() => setSelectedApplication(application)}><Eye size={16} /></button></td>
                      </tr>
                    ))}
            </tbody>
          </table>
        </div>
      </div>
      {selectedApplication && <CoachApplicationDetail application={selectedApplication} onClose={() => setSelectedApplication(undefined)} canReview={canReview} canDownload={canDownload} />}
    </div>
  );
}
