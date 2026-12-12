import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Download, Eye, Plus, X } from "lucide-react";
import { apiRequest, downloadApiFile } from "./api";
import type { AcademyApplication, AcademyApplicationData, AcademyApplicationDocument, AcademyApplicationReceipt, AcademyEducationDetail } from "./api";
import { ApplicationPreview, createApplicationPreviewSection, downloadApplicationPreviewImage } from "./application-preview";
import type { ApplicationPreviewSection } from "./application-preview";
import { applicationDocumentAccept, getApplicationDocumentError } from "./application-documents";
import { getPinCodeLookupMessage, usePinCodeLookup } from "./pincode-lookup";

const positions = ["Goalkeeper", "Defender", "Midfielder", "Forward"];
const maxEducationDetails = 3;
const admissionFeesByAgeCategory: Record<string, string> = {
  "U-6": "500",
  "U-8": "600",
  "U-10": "700",
  "U-12": "800",
  "U-14": "900",
  "U-16": "1000",
  "U-18": "1200",
  "Senior (18+)": "1500"
};

function createEmptyEducationDetail(): AcademyEducationDetail {
  return { schoolName: "", classStandard: "", schoolBoard: "" };
}

function getLocalDateString(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function calculateAge(dateOfBirth: string, today = new Date()): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return undefined;

  const parsedDate = new Date(`${dateOfBirth}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.valueOf()) || parsedDate.toISOString().slice(0, 10) !== dateOfBirth) return undefined;

  const [birthYear, birthMonth, birthDay] = dateOfBirth.split("-").map(Number);
  let age = today.getFullYear() - birthYear;
  if (today.getMonth() + 1 < birthMonth || (today.getMonth() + 1 === birthMonth && today.getDate() < birthDay)) {
    age -= 1;
  }
  return age >= 0 ? age : undefined;
}

export function getAgeCategory(dateOfBirth: string): string {
  const age = calculateAge(dateOfBirth);
  if (age === undefined) return "";
  if (age < 6) return "U-6";
  if (age < 8) return "U-8";
  if (age < 10) return "U-10";
  if (age < 12) return "U-12";
  if (age < 14) return "U-14";
  if (age < 16) return "U-16";
  if (age < 18) return "U-18";
  return "Senior (18+)";
}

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
const documentOptions = [
  { field: "birthCertificate", label: "Birth Certificate" },
  { field: "aadhaarCard", label: "Aadhaar Card" },
  { field: "schoolId", label: "School ID" },
  { field: "passportPhotos", label: "Passport Size Photos (2)" },
  { field: "parentIdProof", label: "Parent ID Proof" },
  { field: "addressProof", label: "Address Proof" },
  { field: "previousClubNoc", label: "Previous Club NOC" },
  { field: "medicalCertificate", label: "Medical Certificate" },
  { field: "otherDocument", label: "Other" }
] as const;
type AcademyDocumentField = (typeof documentOptions)[number]["field"];
const requiredDocuments = ["Birth Certificate", "Aadhaar Card", "Passport Size Photos (2)"];
const sizes = ["XXS", "XS", "S", "M", "L", "XL"];
const countryCodes = "AF AX AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW".split(" ");
const countryDisplayNames = new Intl.DisplayNames(["en"], { type: "region" });
const countries = countryCodes
  .map((code) => countryDisplayNames.of(code) ?? code)
  .sort((left, right) => left.localeCompare(right));

export function isValidAadhaarNumber(value: string): boolean {
  if (!/^[2-9]\d{11}$/.test(value)) return false;

  let checksum = 0;
  for (let index = 0; index < value.length; index += 1) {
    const digit = Number(value[value.length - 1 - index]);
    checksum = verhoeffMultiplication[checksum][verhoeffPermutation[index % 8][digit]];
  }
  return checksum === 0;
}

function createEmptyForm(): AcademyApplicationData {
  return {
    fullName: "",
    dateOfBirth: "",
    gender: "",
    bloodGroup: "",
    nationality: "",
    aadhaarNumber: "",
    ageCategory: "",
    houseNumber: "",
    streetArea: "",
    city: "",
    district: "",
    state: "",
    pinCode: "",
    playerMobile: "",
    playerEmail: "",
    guardianName: "",
    relationship: "",
    guardianMobile: "",
    alternateNumber: "",
    email: "",
    emergencyContact: "",
    educationDetails: [createEmptyEducationDetail()],
    preferredPosition: "",
    preferredFoot: "",
    heightCm: "",
    weightKg: "",
    experience: "",
    previousClub: "",
    achievements: "",
    hasMedicalCondition: false,
    medicalConditionDetails: "",
    allergies: "",
    doctorName: "",
    doctorContact: "",
    documentsSubmitted: [],
    jerseySize: "",
    shortsSize: "",
    socksSize: "",
    bootsSizeUk: "",
    admissionFee: "",
    transactionId: "",
    paymentMode: "",
    receiptNumber: "",
    agreementsRead: false,
    declarationAccurate: false,
    declarationRisks: false,
    declarationTreatment: false,
    declarationRules: false,
    photoConsent: false,
    privacyConsent: false,
    guardianSignature: "",
    signatureDate: getLocalDateString()
  };
}

function FormInput({
  label,
  value,
  onChange,
  type = "text",
  readOnly = false,
  required = false,
  placeholder,
  maxLength,
  pattern,
  hint,
  error,
  inputMode
}: {
  label: string;
  value: string;
  onChange?: (value: string) => void;
  type?: string;
  readOnly?: boolean;
  required?: boolean;
  placeholder?: string;
  maxLength?: number;
  pattern?: string;
  hint?: string;
  error?: string;
  inputMode?: "text" | "numeric" | "decimal" | "email" | "tel";
}) {
  return (
    <label className="academy-form-field">
      <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
      <input
        type={type}
        value={value}
        onChange={onChange ? (event) => onChange(event.currentTarget.value) : undefined}
        readOnly={readOnly}
        aria-readonly={readOnly}
        required={required}
        placeholder={placeholder}
        maxLength={maxLength}
        pattern={pattern}
        inputMode={inputMode}
        aria-invalid={Boolean(error)}
      />
      {error ? <small className="field-error" role="alert">{error}</small> : hint && <small>{hint}</small>}
    </label>
  );
}

function FormNumberInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId();

  function adjustValue(amount: number) {
    const currentValue = value === "" ? 0 : Number(value);
    if (!Number.isFinite(currentValue)) return;
    const nextValue = Math.min(9999.99, Math.max(0, currentValue + amount));
    onChange(String(Number(nextValue.toFixed(2))));
  }

  return (
    <div className="academy-form-field">
      <label htmlFor={id}>{label}</label>
      <div className="academy-number-control">
        <input
          id={id}
          className="academy-number-entry"
          type="number"
          inputMode="decimal"
          min={0}
          max={9999.99}
          step="any"
          value={value}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
        <div className="academy-number-stepper" role="group" aria-label={`${label} controls`}>
          <button type="button" aria-label={`Increase ${label} by 1`} onClick={() => adjustValue(1)}>
            <ChevronUp size={14} aria-hidden="true" />
          </button>
          <button type="button" aria-label={`Decrease ${label} by 1`} onClick={() => adjustValue(-1)}>
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function FormSelect({
  label,
  value,
  onChange,
  options,
  required = false,
  disabled = false,
  hint,
  placeholder = "Select an option"
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: string[];
  required?: boolean;
  disabled?: boolean;
  hint?: string;
  placeholder?: string;
}) {
  return (
    <label className="academy-form-field">
      <span>{label}{required && <b aria-hidden="true"> *</b>}</span>
      <select value={value} onChange={(event) => onChange(event.currentTarget.value)} required={required} disabled={disabled}>
        <option value="">{placeholder}</option>
        {options.map((option) => <option value={option} key={option}>{option}</option>)}
      </select>
      {hint && <small>{hint}</small>}
    </label>
  );
}

function formatDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function DateOfBirthPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [selectionStep, setSelectionStep] = useState<"year" | "month" | "day">("year");
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const id = useId();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const year = visibleMonth.getFullYear();
  const month = visibleMonth.getMonth();
  const monthLabel = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(visibleMonth);
  const currentYear = today.getFullYear();
  const yearRangeStart = 1900 + Math.floor((year - 1900) / 12) * 12;
  const yearRangeEnd = yearRangeStart + 11;
  const years = Array.from({ length: 12 }, (_, index) => yearRangeStart + index);
  const months = Array.from({ length: 12 }, (_, index) =>
    new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(2020, index, 1))
  );
  const selectedYear = value ? Number(value.slice(0, 4)) : undefined;
  const selectedMonth = value ? Number(value.slice(5, 7)) - 1 : undefined;
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const day = index - firstWeekday + 1;
    return day > 0 && day <= daysInMonth ? day : null;
  });
  useEffect(() => {
    if (!isOpen) return;

    calendarRef.current?.focus();
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [isOpen]);

  function openCalendar() {
    if (value) {
      const selectedDate = new Date(`${value}T00:00:00`);
      setVisibleMonth(new Date(selectedDate.getFullYear(), selectedDate.getMonth(), 1));
    } else {
      const currentDate = new Date();
      setVisibleMonth(new Date(currentDate.getFullYear(), currentDate.getMonth(), 1));
    }
    setSelectionStep("year");
    setIsOpen((open) => !open);
  }

  function chooseYear(selected: number) {
    setVisibleMonth((current) => new Date(selected, current.getMonth(), 1));
    setSelectionStep("month");
  }

  function chooseMonth(selected: number) {
    setVisibleMonth((current) => new Date(current.getFullYear(), selected, 1));
    setSelectionStep("day");
  }

  function chooseDate(day: number) {
    const selectedDate = new Date(year, month, day);
    onChange(formatDateValue(selectedDate));
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="academy-form-field">
      <span id={`${id}-label`}>Date of birth <b aria-hidden="true">*</b></span>
      <div className="academy-date-picker" ref={containerRef}>
        <button
          ref={triggerRef}
          type="button"
          className="academy-date-trigger"
          aria-labelledby={`${id}-label ${id}-value`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={`${id}-calendar`}
          aria-required="true"
          onClick={openCalendar}
        >
          <span id={`${id}-value`}>
            {value
              ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" })
                .format(new Date(`${value}T00:00:00`))
              : "Select date"}
          </span>
          <CalendarDays size={16} aria-hidden="true" />
        </button>
        {isOpen && (
          <div
            ref={calendarRef}
            id={`${id}-calendar`}
            className="academy-date-calendar"
            role="dialog"
            aria-label="Choose date of birth"
            tabIndex={-1}
          >
            {selectionStep === "year" ? (
              <>
                <header className="academy-calendar-header">
                  <button
                    type="button"
                    aria-label="Previous years"
                    disabled={yearRangeStart <= 1900}
                    onClick={() => setVisibleMonth((current) => new Date(current.getFullYear() - 12, current.getMonth(), 1))}
                  >
                    <ChevronLeft size={17} aria-hidden="true" />
                  </button>
                  <strong>{yearRangeStart}–{Math.min(yearRangeEnd, currentYear)}</strong>
                  <button
                    type="button"
                    aria-label="Next years"
                    disabled={yearRangeEnd >= currentYear}
                    onClick={() => setVisibleMonth((current) => new Date(current.getFullYear() + 12, current.getMonth(), 1))}
                  >
                    <ChevronRight size={17} aria-hidden="true" />
                  </button>
                </header>
                <p className="academy-calendar-instruction">SELECT YEAR</p>
                <div className="academy-calendar-choice-grid">
                  {years.map((option) => (
                    <button
                      className="academy-calendar-choice"
                      type="button"
                      key={option}
                      aria-pressed={option === selectedYear}
                      aria-current={option === currentYear ? "true" : undefined}
                      disabled={option < 1900 || option > currentYear}
                      onClick={() => chooseYear(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </>
            ) : selectionStep === "month" ? (
              <>
                <header className="academy-calendar-header">
                  <button type="button" aria-label="Change year" onClick={() => setSelectionStep("year")}>
                    <ChevronLeft size={17} aria-hidden="true" />
                  </button>
                  <strong>Select month · {year}</strong>
                  <span />
                </header>
                <div className="academy-calendar-choice-grid">
                  {months.map((option, index) => {
                    const isFutureMonth = year === currentYear && index > today.getMonth();
                    return (
                      <button
                        className="academy-calendar-choice"
                        type="button"
                        key={option}
                        aria-pressed={index === selectedMonth}
                        disabled={isFutureMonth}
                        onClick={() => chooseMonth(index)}
                      >
                        {option}
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <header className="academy-calendar-header">
                  <button type="button" aria-label="Change month" onClick={() => setSelectionStep("month")}>
                    <ChevronLeft size={17} aria-hidden="true" />
                  </button>
                  <strong>{monthLabel}</strong>
                  <span />
                </header>
                <div className="academy-calendar-grid">
                  {["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"].map((weekday) => (
                    <span className="academy-calendar-weekday" aria-hidden="true" key={weekday}>{weekday}</span>
                  ))}
                  {calendarDays.map((day, index) => {
                    if (day === null) return <span className="academy-calendar-empty" aria-hidden="true" key={`empty-${index}`} />;
                    const date = new Date(year, month, day);
                    const dateValue = formatDateValue(date);
                    const isSelected = dateValue === value;
                    const isToday = dateValue === formatDateValue(today);
                    return (
                      <button
                        className="academy-calendar-day"
                        type="button"
                        key={dateValue}
                        aria-label={new Intl.DateTimeFormat("en-IN", { dateStyle: "full" }).format(date)}
                        aria-pressed={isSelected}
                        aria-current={isToday ? "date" : undefined}
                        disabled={date > today}
                        onClick={() => chooseDate(day)}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function SearchableCountrySelect({
  value,
  onChange
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionsId = "academy-nationality-options";
  const filteredCountries = countries.filter((country) =>
    country.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
  );

  useEffect(() => {
    if (!isOpen) {
      setSearch("");
      return;
    }

    searchRef.current?.focus();
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !containerRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => document.removeEventListener("pointerdown", closeOnOutsideClick);
  }, [isOpen]);

  function chooseCountry(country: string) {
    onChange(country);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  return (
    <div className="academy-form-field">
      <span id="academy-nationality-label">Nationality</span>
      <div className="academy-country-select" ref={containerRef}>
        <button
          ref={triggerRef}
          type="button"
          className="academy-country-trigger"
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={optionsId}
          aria-labelledby="academy-nationality-label academy-nationality-value"
          onClick={() => setIsOpen((open) => !open)}
        >
          <span id="academy-nationality-value">{value || "Select a country"}</span>
          <ChevronDown size={15} aria-hidden="true" />
        </button>
        {isOpen && (
          <div className="academy-country-dropdown">
            <input
              ref={searchRef}
              className="academy-country-search"
              type="search"
              value={search}
              onChange={(event) => setSearch(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setIsOpen(false);
                  triggerRef.current?.focus();
                } else if (event.key === "Enter" && filteredCountries[0]) {
                  event.preventDefault();
                  chooseCountry(filteredCountries[0]);
                }
              }}
              placeholder="Search countries..."
              aria-label="Search countries"
              autoComplete="off"
            />
            <div className="academy-country-options" id={optionsId} role="listbox" aria-label="Countries">
              {filteredCountries.map((country) => (
                <button
                  type="button"
                  className="academy-country-option"
                  role="option"
                  aria-selected={value === country}
                  key={country}
                  onClick={() => chooseCountry(country)}
                >
                  {country}
                </button>
              ))}
              {filteredCountries.length === 0 && <p className="academy-country-empty">No countries found.</p>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function FormTextarea({
  label,
  value,
  onChange,
  maxLength = 1000
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
}) {
  return (
    <label className="academy-form-field academy-form-field-wide">
      <span>{label}</span>
      <textarea value={value} onChange={(event) => onChange(event.currentTarget.value)} maxLength={maxLength} rows={3} />
    </label>
  );
}

function FormCheck({
  label,
  checked,
  onChange,
  required = false
}: {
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

function createPlayerApplicationPreview(data: AcademyApplicationData): ApplicationPreviewSection[] {
  return [
    createApplicationPreviewSection("Player information", data, [
      { key: "fullName", label: "Full name" },
      { key: "dateOfBirth", label: "Date of birth" },
      { key: "gender", label: "Gender" },
      { key: "bloodGroup", label: "Blood group" },
      { key: "nationality", label: "Nationality" },
      { key: "aadhaarNumber", label: "Aadhaar number" },
      { key: "ageCategory", label: "Age category" }
    ]),
    createApplicationPreviewSection("Address", data, [
      { key: "houseNumber", label: "House number" },
      { key: "streetArea", label: "Street / area" },
      { key: "city", label: "City" },
      { key: "district", label: "District" },
      { key: "state", label: "State" },
      { key: "pinCode", label: "PIN code" }
    ]),
    createApplicationPreviewSection("Contact and guardian", data, [
      { key: "playerMobile", label: "Player mobile" },
      { key: "playerEmail", label: "Player email" },
      { key: "guardianName", label: "Parent / guardian name" },
      { key: "relationship", label: "Relationship" },
      { key: "guardianMobile", label: "Guardian mobile" },
      { key: "alternateNumber", label: "Alternate number" },
      { key: "email", label: "Email" },
      { key: "emergencyContact", label: "Emergency contact" }
    ]),
    createApplicationPreviewSection("Education", data, [
      { key: "educationDetails", label: "Education details" }
    ]),
    createApplicationPreviewSection("Football background", data, [
      { key: "preferredPosition", label: "Preferred position" },
      { key: "preferredFoot", label: "Preferred foot" },
      { key: "heightCm", label: "Height (cm)" },
      { key: "weightKg", label: "Weight (kg)" },
      { key: "experience", label: "Playing experience" },
      { key: "previousClub", label: "Previous club" },
      { key: "achievements", label: "Achievements" }
    ]),
    createApplicationPreviewSection("Medical information", data, [
      { key: "hasMedicalCondition", label: "Medical condition" },
      { key: "medicalConditionDetails", label: "Condition details" },
      { key: "allergies", label: "Allergies" },
      { key: "doctorName", label: "Doctor name" },
      { key: "doctorContact", label: "Doctor contact" }
    ]),
    createApplicationPreviewSection("Documents and kit", data, [
      { key: "documentsSubmitted", label: "Documents submitted" },
      { key: "jerseySize", label: "Jersey size" },
      { key: "shortsSize", label: "Shorts size" },
      { key: "socksSize", label: "Socks size" },
      { key: "bootsSizeUk", label: "Boots size (UK)" }
    ]),
    createApplicationPreviewSection("Payment details", data, [
      { key: "admissionFee", label: "Admission fee" },
      { key: "transactionId", label: "Transaction ID" },
      { key: "paymentMode", label: "Payment mode" },
      { key: "receiptNumber", label: "Receipt number" }
    ]),
    createApplicationPreviewSection("Agreements and declaration", data, [
      { key: "agreementsRead", label: "Agreements and declaration read" },
      { key: "declarationAccurate", label: "Information declared accurate" },
      { key: "declarationRisks", label: "Risks acknowledged" },
      { key: "declarationTreatment", label: "Emergency treatment consent" },
      { key: "declarationRules", label: "Academy rules accepted" },
      { key: "photoConsent", label: "Photo and video consent" },
      { key: "privacyConsent", label: "Privacy consent" },
      { key: "guardianSignature", label: "Parent / guardian signature" },
      { key: "signatureDate", label: "Date signed" }
    ])
  ];
}

export function PublicAcademyApplicationPage() {
  const [form, setForm] = useState(createEmptyForm);
  const [documentFiles, setDocumentFiles] = useState<Partial<Record<AcademyDocumentField, File>>>({});
  const [documentErrors, setDocumentErrors] = useState<Partial<Record<AcademyDocumentField, string>>>({});
  const [playerName, setPlayerName] = useState({ first: "", middle: "", last: "" });
  const [medicalAnswer, setMedicalAnswer] = useState("");
  const [error, setError] = useState("");
  const [submission, setSubmission] = useState<{ receipt: AcademyApplicationReceipt; preview: ApplicationPreviewSection[] } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDownloadingPreview, setIsDownloadingPreview] = useState(false);
  const [previewDownloadError, setPreviewDownloadError] = useState("");
  const pinCodeLookup = usePinCodeLookup(form.pinCode);
  const autoFilledAddressFields = useRef({ city: false, district: false, state: false });
  const aadhaarError = form.aadhaarNumber.length === 12 && !isValidAadhaarNumber(form.aadhaarNumber)
    ? "This number fails the Aadhaar checksum. Check the number."
    : undefined;

  useEffect(() => {
    if (pinCodeLookup.status !== "found") return;

    setForm((current) => {
      const next = { ...current };
      for (const field of ["city", "district", "state"] as const) {
        if (autoFilledAddressFields.current[field] || !current[field].trim()) {
          next[field] = pinCodeLookup.location[field];
          autoFilledAddressFields.current[field] = Boolean(pinCodeLookup.location[field]);
        }
      }
      return next;
    });
  }, [pinCodeLookup]);

  function setField<K extends keyof AcademyApplicationData>(field: K, value: AcademyApplicationData[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function setAgreementsRead(checked: boolean) {
    setForm((current) => ({
      ...current,
      agreementsRead: checked,
      declarationAccurate: checked,
      declarationRisks: checked,
      declarationTreatment: checked,
      declarationRules: checked,
      privacyConsent: checked,
      photoConsent: checked
    }));
  }

  function setAddressField(field: "city" | "district" | "state", value: string) {
    autoFilledAddressFields.current[field] = false;
    setField(field, value);
  }

  function setPinCode(value: string) {
    setForm((current) => current.pinCode === value ? current : {
      ...current,
      pinCode: value,
      city: autoFilledAddressFields.current.city ? "" : current.city,
      district: autoFilledAddressFields.current.district ? "" : current.district,
      state: autoFilledAddressFields.current.state ? "" : current.state
    });
  }

  function setEducationField(index: number, field: keyof AcademyEducationDetail, value: string) {
    setForm((current) => ({
      ...current,
      educationDetails: current.educationDetails.map((detail, detailIndex) =>
        detailIndex === index ? { ...detail, [field]: value } : detail
      )
    }));
  }

  function addEducationDetail() {
    setForm((current) => current.educationDetails.length >= maxEducationDetails
      ? current
      : { ...current, educationDetails: [...current.educationDetails, createEmptyEducationDetail()] }
    );
  }

  function removeEducationDetail(index: number) {
    setForm((current) => current.educationDetails.length <= 1
      ? current
      : { ...current, educationDetails: current.educationDetails.filter((_, detailIndex) => detailIndex !== index) }
    );
  }

  function toggleDocument(document: string, checked: boolean) {
    setForm((current) => ({
      ...current,
      documentsSubmitted: checked
        ? [...current.documentsSubmitted, document]
        : current.documentsSubmitted.filter((item) => item !== document)
    }));
    const option = documentOptions.find((item) => item.label === document);
    if (!checked && option) {
      setDocumentFiles((current) => {
        const next = { ...current };
        delete next[option.field];
        return next;
      });
      setDocumentErrors((current) => ({ ...current, [option.field]: undefined }));
    }
  }

  function setDocumentFile(field: AcademyDocumentField, label: string, file?: File) {
    if (!file) return;
    const fileError = getApplicationDocumentError(file);
    if (fileError) {
      setDocumentErrors((current) => ({ ...current, [field]: fileError }));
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!form.dateOfBirth) {
      setError("Select the player's date of birth.");
      return;
    }
    if (!isValidAadhaarNumber(form.aadhaarNumber)) {
      setError("Enter a valid 12-digit Aadhaar number.");
      return;
    }
    const firstName = playerName.first.trim();
    const lastName = playerName.last.trim();
    const fullName = [firstName, playerName.middle.trim(), lastName].filter(Boolean).join(" ");
    if (!firstName || !lastName) {
      setError("Enter the player's first and last name.");
      return;
    }
    if (fullName.length > 120) {
      setError("The player's full name must be 120 characters or fewer.");
      return;
    }
    setIsSubmitting(true);
    try {
      const formData = new FormData();
      const submittedApplication: AcademyApplicationData = {
        ...form,
        fullName,
        hasMedicalCondition: medicalAnswer === "yes"
      };
      formData.append("application", JSON.stringify(submittedApplication));
      for (const [field, file] of Object.entries(documentFiles)) {
        if (file) formData.append(field, file, file.name);
      }
      const application = await apiRequest<AcademyApplicationReceipt>("/academy-applications", {
        method: "POST",
        body: formData
      });
      setSubmission({ receipt: application, preview: createPlayerApplicationPreview(submittedApplication) });
      setForm(createEmptyForm());
      setDocumentFiles({});
      setDocumentErrors({});
      setPlayerName({ first: "", middle: "", last: "" });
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
      await downloadApplicationPreviewImage("Player application", submission.receipt.registrationNumber, submission.preview);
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
          <p>Your application has been received by FC Kolhan Academy. Keep this reference for your records.</p>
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
          <span className="eyebrow">FC KOLHAN · ADMISSIONS</span>
        </div>
        <h1>JOIN THE ACADEMY</h1>
        <p>Complete the player registration form below. Fields marked with * are required.</p>
      </header>

      <form className="academy-application-form" onSubmit={submit}>
        <p className="academy-privacy-note">
          This form includes personal and health information, which will be encrypted in storage and visible only to authorized academy staff.
          An Aadhaar number is required. This form records which documents you have submitted; it does not upload documents or collect payments.
        </p>

        <fieldset className="academy-form-section">
          <legend>1. Player Information</legend>
          <div className="academy-form-grid">
            <div className="academy-name-fields">
              <FormInput label="First name" value={playerName.first} onChange={(value) => setPlayerName((current) => ({ ...current, first: value }))} required maxLength={120} />
              <FormInput label="Middle name" value={playerName.middle} onChange={(value) => setPlayerName((current) => ({ ...current, middle: value }))} maxLength={120} />
              <FormInput label="Last name" value={playerName.last} onChange={(value) => setPlayerName((current) => ({ ...current, last: value }))} required maxLength={120} />
            </div>
            <DateOfBirthPicker
              value={form.dateOfBirth}
              onChange={(value) => {
                const ageCategory = getAgeCategory(value);
                setForm((current) => ({
                  ...current,
                  dateOfBirth: value,
                  ageCategory,
                  admissionFee: admissionFeesByAgeCategory[ageCategory] ?? ""
                }));
              }}
            />
            <FormSelect label="Gender" value={form.gender} onChange={(value) => setField("gender", value)} options={["Male", "Female", "Other", "Prefer not to say"]} required />
            <FormSelect label="Blood group" value={form.bloodGroup} onChange={(value) => setField("bloodGroup", value)} options={["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"]} />
            <SearchableCountrySelect value={form.nationality} onChange={(value) => setField("nationality", value)} />
            <FormInput label="Aadhaar number" value={form.aadhaarNumber} onChange={(value) => setField("aadhaarNumber", value)} required inputMode="numeric" pattern="[2-9][0-9]{11}" maxLength={12} placeholder="12 digits, no spaces" hint="Enter 12 digits. This checks format only, not name, date of birth, or gender." error={aadhaarError} />
            <FormInput
              label="Age category"
              value={form.ageCategory}
              readOnly
              required
              hint="Automatically selected from date of birth."
            />
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>2. Address</legend>
          <div className="academy-form-grid">
            <FormInput label="House number" value={form.houseNumber} onChange={(value) => setField("houseNumber", value)} maxLength={80} />
            <FormInput label="Street / area" value={form.streetArea} onChange={(value) => setField("streetArea", value)} maxLength={160} />
            <FormInput label="Village / city" value={form.city} onChange={(value) => setAddressField("city", value)} maxLength={100} />
            <FormInput label="District" value={form.district} onChange={(value) => setAddressField("district", value)} maxLength={100} />
            <FormInput label="State" value={form.state} onChange={(value) => setAddressField("state", value)} maxLength={100} />
            <FormInput label="PIN code" value={form.pinCode} onChange={setPinCode} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} />
            <p className="academy-form-help academy-form-field-wide" role="status" aria-live="polite">{getPinCodeLookupMessage(pinCodeLookup)}</p>
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>3. Contact Details</legend>
          <div className="academy-form-grid">
            <div className="academy-contact-group">
              <h3>Player Contact</h3>
              <div className="academy-contact-fields">
                <FormInput label="Player mobile (if applicable)" value={form.playerMobile} onChange={(value) => setField("playerMobile", value)} type="tel" inputMode="tel" pattern="\+?[0-9 ()\x2D]{7,20}" maxLength={20} />
                <FormInput label="Player email (if applicable)" value={form.playerEmail} onChange={(value) => setField("playerEmail", value)} type="email" maxLength={254} />
              </div>
            </div>
            <div className="academy-contact-group">
              <h3>Parent / Guardian Contact</h3>
              <div className="academy-contact-fields">
                <FormInput label="Parent / guardian name" value={form.guardianName} onChange={(value) => setField("guardianName", value)} required maxLength={120} />
                <FormInput label="Relationship to player" value={form.relationship} onChange={(value) => setField("relationship", value)} required maxLength={80} />
                <FormInput label="Parent / guardian mobile" value={form.guardianMobile} onChange={(value) => setField("guardianMobile", value)} type="tel" inputMode="tel" pattern="\+?[0-9 ()\x2D]{7,20}" required maxLength={20} />
                <FormInput label="Alternate number" value={form.alternateNumber} onChange={(value) => setField("alternateNumber", value)} type="tel" inputMode="tel" pattern="\+?[0-9 ()\x2D]{7,20}" maxLength={20} />
                <FormInput label="Parent / guardian email" value={form.email} onChange={(value) => setField("email", value)} type="email" required maxLength={254} />
                <FormInput label="Emergency contact number" value={form.emergencyContact} onChange={(value) => setField("emergencyContact", value)} type="tel" inputMode="tel" pattern="\+?[0-9 ()\x2D]{7,20}" required maxLength={20} />
              </div>
            </div>
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>4. Education Details</legend>
          <div className="academy-form-grid">
            <div className="academy-education-list">
              {form.educationDetails.map((detail, index) => (
                <div className="academy-education-entry" key={index}>
                  <div className="academy-education-entry-heading">
                    <h3>Education {index + 1}</h3>
                    {form.educationDetails.length > 1 && (
                      <button
                        className="academy-remove-education"
                        type="button"
                        aria-label={`Remove education ${index + 1}`}
                        onClick={() => removeEducationDetail(index)}
                      >
                        <X size={14} aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>
                  <div className="academy-education-fields">
                    <FormInput label="School / college name" value={detail.schoolName} onChange={(value) => setEducationField(index, "schoolName", value)} maxLength={160} />
                    <FormInput label="Class / standard" value={detail.classStandard} onChange={(value) => setEducationField(index, "classStandard", value)} maxLength={80} />
                    <FormInput label="School board" value={detail.schoolBoard} onChange={(value) => setEducationField(index, "schoolBoard", value)} maxLength={100} />
                  </div>
                </div>
              ))}
              <button
                className="academy-add-education"
                type="button"
                onClick={addEducationDetail}
                disabled={form.educationDetails.length >= maxEducationDetails}
              >
                <Plus size={15} aria-hidden="true" />
                Add education details ({form.educationDetails.length}/{maxEducationDetails})
              </button>
            </div>
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>5. Football Details</legend>
          <div className="academy-form-grid">
            <FormSelect label="Preferred position" value={form.preferredPosition} onChange={(value) => setField("preferredPosition", value)} options={positions} required />
            <FormSelect label="Preferred foot" value={form.preferredFoot} onChange={(value) => setField("preferredFoot", value)} options={["Right", "Left", "Both"]} required />
            <FormNumberInput label="Height (cm)" value={form.heightCm} onChange={(value) => setField("heightCm", value)} />
            <FormNumberInput label="Weight (kg)" value={form.weightKg} onChange={(value) => setField("weightKg", value)} />
            <FormSelect label="Playing experience" value={form.experience} onChange={(value) => setField("experience", value)} options={["Beginner", "Intermediate", "Advanced"]} required />
            <FormInput label="Previous club / academy" value={form.previousClub} onChange={(value) => setField("previousClub", value)} maxLength={160} />
            <FormTextarea label="Achievements" value={form.achievements} onChange={(value) => setField("achievements", value)} />
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>6. Medical Condition</legend>
          <div className="academy-form-grid">
            <div className="academy-form-field academy-form-field-wide">
              <span>Any medical condition? <b aria-hidden="true">*</b></span>
              <div className="academy-radio-row">
                {["yes", "no"].map((answer) => (
                  <label key={answer}>
                    <input type="radio" name="medicalCondition" value={answer} checked={medicalAnswer === answer} onChange={() => setMedicalAnswer(answer)} required />
                    {answer === "yes" ? "Yes" : "No"}
                  </label>
                ))}
              </div>
            </div>
            <div className="academy-medical-inputs">
              <FormInput label="If yes, specify" value={form.medicalConditionDetails} onChange={(value) => setField("medicalConditionDetails", value)} maxLength={1000} />
              <FormInput label="Allergies" value={form.allergies} onChange={(value) => setField("allergies", value)} maxLength={1000} />
              <FormInput label="Doctor's name" value={form.doctorName} onChange={(value) => setField("doctorName", value)} maxLength={120} />
              <FormInput label="Doctor's contact" value={form.doctorContact} onChange={(value) => setField("doctorContact", value)} type="tel" inputMode="tel" pattern="\+?[0-9 ()\x2D]{7,20}" maxLength={20} />
            </div>
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>7. Documents Submitted</legend>
          <p className="academy-form-help">Upload PDF, JPG, JPEG, or PNG files up to 2 MB each. Files are encrypted and only authorized management staff can download them. Uploading a file selects its document automatically.</p>
          <div className="academy-document-grid">
            {documentOptions.map((document) => {
              const isRequired = requiredDocuments.includes(document.label);
              const file = documentFiles[document.field];
              return (
                <div className="academy-document-item" key={document.field}>
                  <FormCheck
                    label={isRequired ? `${document.label} *` : document.label}
                    checked={form.documentsSubmitted.includes(document.label)}
                    onChange={(checked) => toggleDocument(document.label, checked)}
                    required={isRequired}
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
                      {file ? "Replace" : "Upload"}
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
          <legend>8. Kit Requirement</legend>
          <div className="academy-form-grid">
            <FormSelect label="Jersey size" value={form.jerseySize} onChange={(value) => setField("jerseySize", value)} options={sizes} />
            <FormSelect label="Shorts size" value={form.shortsSize} onChange={(value) => setField("shortsSize", value)} options={sizes} />
            <FormSelect label="Socks size" value={form.socksSize} onChange={(value) => setField("socksSize", value)} options={sizes} />
            <FormInput label="Boots size (UK)" value={form.bootsSizeUk} onChange={(value) => setField("bootsSizeUk", value)} inputMode="decimal" pattern="[0-9]{1,4}(\.[0-9]{1,2})?" />
          </div>
        </fieldset>

        <fieldset className="academy-form-section">
          <legend>9. Parent / Guardian Declaration</legend>
          <div className="academy-declaration-list">
            <div className="academy-agreement-group">
              <FormCheck label="I have read all agreements and declarations in this section." checked={form.agreementsRead} onChange={setAgreementsRead} required />
              <div className="academy-agreement-items" role="region" aria-label="Required agreements and declarations" tabIndex={0}>
                <FormCheck label="I declare that the information provided is true and correct to the best of my knowledge." checked={form.declarationAccurate} onChange={(checked) => setField("declarationAccurate", checked)} required />
                <FormCheck label="I understand that football is a physical sport and carries inherent risks of injury." checked={form.declarationRisks} onChange={(checked) => setField("declarationRisks", checked)} required />
                <FormCheck label="I authorize academy coaches to provide first aid and obtain emergency treatment if required." checked={form.declarationTreatment} onChange={(checked) => setField("declarationTreatment", checked)} required />
                <FormCheck label="I agree to follow academy rules, discipline, code of conduct, and payment policies." checked={form.declarationRules} onChange={(checked) => setField("declarationRules", checked)} required />
                <FormCheck label="I agree that FC Kolhan Academy may use these details to review the application and contact me about it." checked={form.privacyConsent} onChange={(checked) => setField("privacyConsent", checked)} required />
                <div className="academy-agreement-optional">
                  <FormCheck label="Optional: I give permission for the academy to use the player's photos/videos for promotional and social media purposes." checked={form.photoConsent} onChange={(checked) => setField("photoConsent", checked)} />
                </div>
              </div>
            </div>
          </div>
          <div className="academy-form-grid academy-signature-fields">
            <FormInput label="Parent / guardian signature (type full name)" value={form.guardianSignature} onChange={(value) => setField("guardianSignature", value)} required maxLength={120} />
            <FormInput label="Date signed" type="date" value={form.signatureDate} readOnly required hint="Automatically set to today's date." />
          </div>
        </fieldset>

        <fieldset className="academy-form-section academy-payment-section">
          <legend>10. Payment Details</legend>
          <p className="academy-form-help">Payment is not processed here. The admission fee is set automatically from the player's age category. Other fields record payment details already arranged with the academy.</p>
          <div className="academy-form-grid">
            <FormInput label="Admission Fee (₹)" value={form.admissionFee} readOnly required hint="Automatically set from age category." />
            <FormInput label="Transaction ID" value={form.transactionId} onChange={(value) => setField("transactionId", value)} maxLength={120} />
            <FormSelect label="Mode of payment" value={form.paymentMode} onChange={(value) => setField("paymentMode", value)} options={["UPI", "Bank Transfer", "Card"]} />
            <FormInput label="Receipt number" value={form.receiptNumber} onChange={(value) => setField("receiptNumber", value)} maxLength={80} />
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

function displayValue(value: string | string[] | boolean | null | undefined): string {
  if (Array.isArray(value)) return value.length > 0 ? value.join(", ") : "None selected";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return value?.trim() || "Not provided";
}

function getEducationRows(application: AcademyApplication): Array<[string, string | undefined]> {
  const details = application.educationDetails?.length
    ? application.educationDetails
    : [{
        schoolName: application.schoolName ?? "",
        classStandard: application.classStandard ?? "",
        schoolBoard: application.schoolBoard ?? ""
      }];

  return details.flatMap((detail, index): Array<[string, string]> => [
    [`School / college ${index + 1}`, detail.schoolName],
    [`Class / standard ${index + 1}`, detail.classStandard],
    [`School board ${index + 1}`, detail.schoolBoard]
  ]);
}

function ApplicationInfoGroup({ title, rows }: { title: string; rows: Array<[string, string | string[] | boolean | null | undefined]> }) {
  return (
    <section className="academy-application-info">
      <h3>{title}</h3>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{displayValue(value)}</dd></div>
        ))}
      </dl>
    </section>
  );
}

function AcademyApplicationDetail({ application, onClose, canReview, canDownload }: {
  application: AcademyApplication;
  onClose: () => void;
  canReview: boolean;
  canDownload: boolean;
}) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState(application.status);
  const [playerId, setPlayerId] = useState(application.playerId ?? "");
  const [coachAssigned, setCoachAssigned] = useState(application.coachAssigned ?? "");
  const [batch, setBatch] = useState(application.batch ?? "");
  const [remarks, setRemarks] = useState(application.remarks ?? "");
  const [downloadingDocumentId, setDownloadingDocumentId] = useState<string>();
  const [documentDownloadError, setDocumentDownloadError] = useState("");
  const updateMutation = useMutation({
    mutationFn: () => apiRequest<AcademyApplication>(`/academy-applications/${application.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status, playerId, coachAssigned, batch, remarks })
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["academy-applications"] });
      onClose();
    }
  });

  const age = calculateAge(application.dateOfBirth);

  async function downloadDocument(document: AcademyApplicationDocument) {
    setDownloadingDocumentId(document.id);
    setDocumentDownloadError("");
    try {
      await downloadApiFile(
        `/academy-applications/${application.id}/documents/${document.id}`,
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
      <section className="academy-application-dialog" role="dialog" aria-modal="true" aria-labelledby="application-detail-heading">
        <header className="academy-application-dialog-heading">
          <div>
            <span className="academy-section-number">{application.registrationNumber}</span>
            <h2 id="application-detail-heading">{application.fullName}</h2>
            <p>{application.ageCategory}{age !== undefined ? ` · ${age} years old` : ""} · Submitted {new Date(application.createdAt).toLocaleDateString()}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Close application details" onClick={onClose}><X size={20} /></button>
        </header>

        <div className="academy-application-detail-grid">
          <ApplicationInfoGroup title="Player information" rows={[
            ["Date of birth", application.dateOfBirth],
            ["Gender", application.gender],
            ["Blood group", application.bloodGroup],
            ["Nationality", application.nationality],
            ["Aadhaar number", application.aadhaarNumber]
          ]} />
          <ApplicationInfoGroup title="Address and contacts" rows={[
            ["Address", [application.houseNumber, application.streetArea, application.city, application.district, application.state, application.pinCode].filter(Boolean).join(", ")],
            ["Player mobile", application.playerMobile],
            ["Player email", application.playerEmail],
            ["Guardian", application.guardianName],
            ["Relationship", application.relationship],
            ["Guardian mobile", application.guardianMobile],
            ["Alternate number", application.alternateNumber],
            ["Parent / guardian email", application.email],
            ["Emergency contact", application.emergencyContact]
          ]} />
          <ApplicationInfoGroup title="Education" rows={getEducationRows(application)} />
          <ApplicationInfoGroup title="Football details" rows={[
            ["Preferred position", application.preferredPosition],
            ["Preferred foot", application.preferredFoot],
            ["Height (cm)", application.heightCm],
            ["Weight (kg)", application.weightKg],
            ["Experience", application.experience],
            ["Previous club / academy", application.previousClub],
            ["Achievements", application.achievements]
          ]} />
          <ApplicationInfoGroup title="Medical information (private)" rows={[
            ["Any medical condition?", application.hasMedicalCondition],
            ["Condition details", application.medicalConditionDetails],
            ["Allergies", application.allergies],
            ["Doctor", application.doctorName],
            ["Doctor contact", application.doctorContact]
          ]} />
          <ApplicationInfoGroup title="Documents and kit" rows={[
            ["Documents submitted", application.documentsSubmitted],
            ["Jersey size", application.jerseySize],
            ["Shorts size", application.shortsSize],
            ["Socks size", application.socksSize],
            ["Boots size (UK)", application.bootsSizeUk]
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
          <ApplicationInfoGroup title="Payment and declaration" rows={[
            ["Admission fee (₹)", application.admissionFee],
            ["Transaction ID", application.transactionId],
            ...(application.tuitionFee ? [["Previous tuition fee (₹)", application.tuitionFee] as [string, string]] : []),
            ["Payment mode", application.paymentMode],
            ["Receipt number", application.receiptNumber],
            ["Read all agreements and declarations", application.agreementsRead],
            ["Information confirmed", application.declarationAccurate],
            ["Risks acknowledged", application.declarationRisks],
            ["Emergency care authorized", application.declarationTreatment],
            ["Academy rules accepted", application.declarationRules],
            ["Photo / video permission", application.photoConsent],
            ["Guardian signature", application.guardianSignature],
            ["Date signed", application.signatureDate]
          ]} />
        </div>

        {canReview && <form className="academy-office-form" onSubmit={(event) => {
          event.preventDefault();
          updateMutation.mutate();
        }}>
          <h3>Office use only</h3>
          <div className="academy-office-grid">
            <label className="academy-form-field"><span>Registration status</span><select value={status} onChange={(event) => setStatus(event.currentTarget.value as AcademyApplication["status"])}><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></label>
            <label className="academy-form-field"><span>Player ID</span><input value={playerId} onChange={(event) => setPlayerId(event.currentTarget.value)} maxLength={120} /></label>
            <label className="academy-form-field"><span>Coach assigned</span><input value={coachAssigned} onChange={(event) => setCoachAssigned(event.currentTarget.value)} maxLength={120} /></label>
            <label className="academy-form-field"><span>Batch</span><input value={batch} onChange={(event) => setBatch(event.currentTarget.value)} maxLength={80} /></label>
            <label className="academy-form-field academy-form-field-wide"><span>Remarks</span><textarea value={remarks} onChange={(event) => setRemarks(event.currentTarget.value)} rows={3} maxLength={4000} /></label>
          </div>
          {application.verifiedBy && <p className="academy-verified-by">Last reviewed by {application.verifiedBy}</p>}
          {updateMutation.isError && <p role="alert" className="field-error">{updateMutation.error.message}</p>}
          <div className="academy-submit-row">
            <button type="button" className="button button-outline-dark" onClick={onClose}>CLOSE</button>
            <button type="submit" className="button button-green" disabled={updateMutation.isPending}>
              {updateMutation.isPending ? "SAVING..." : "SAVE REVIEW"} <ArrowRight size={15} />
            </button>
          </div>
        </form>}
      </section>
    </div>
  );
}

export function AdminAcademyApplicationsPage({ canReview, canDownload }: { canReview: boolean; canDownload: boolean }) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { data: applications = [], isPending, isError, error } = useQuery<AcademyApplication[]>({
    queryKey: ["academy-applications"],
    queryFn: () => apiRequest<AcademyApplication[]>("/academy-applications")
  });
  const selectedApplication = applications.find((application) => application.id === selectedId);

  return (
    <div className="content-page">
      <div className="page-title-row">
        <div><h1>Academy Applications</h1><p>Review registrations and manage academy admissions.</p></div>
        <span className="academy-application-total">{applications.length} APPLICATIONS</span>
      </div>
      <div className="table-card">
        <div className="table-top"><strong>Applicant List</strong><span className="sample-note">Private information is available to authorized staff only.</span></div>
        <div className="responsive-table">
          <table>
            <thead><tr><th>APPLICANT</th><th>REFERENCE</th><th>AGE GROUP</th><th>SUBMITTED</th><th>STATUS</th><th /></tr></thead>
            <tbody>
              {isPending && <tr><td colSpan={6}>Loading applications...</td></tr>}
              {isError && <tr><td colSpan={6} role="alert">Could not load academy applications: {error.message}</td></tr>}
              {!isPending && !isError && applications.length === 0 && <tr><td colSpan={6}>No academy applications have been submitted yet.</td></tr>}
              {!isPending && !isError && applications.map((application) => (
                <tr key={application.id}>
                  <td><strong>{application.fullName}</strong></td>
                  <td>{application.registrationNumber}</td>
                  <td>{application.ageCategory}</td>
                  <td>{new Date(application.createdAt).toLocaleDateString()}</td>
                  <td><span className={`status ${application.status.toLowerCase()}`}>{application.status}</span></td>
                  <td><button className="more-button" aria-label={`View ${application.fullName}'s application`} onClick={() => setSelectedId(application.id)}><Eye size={16} /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-footer"><span>{applications.length} application{applications.length === 1 ? "" : "s"}</span></div>
      </div>
      {selectedApplication && <AcademyApplicationDetail application={selectedApplication} onClose={() => setSelectedId(null)} canReview={canReview} canDownload={canDownload} />}
    </div>
  );
}
