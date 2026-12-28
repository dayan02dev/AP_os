// What each sign-up track asks, step by step (sign-up design: artpark-signup.html).
//
// A step is { name, title, intro, fields }. A field is
//   { key, label, kind, req?, hint?, ph?, half?, opts?, multi?, show?, items?, intro?, accept?, check? }
// kind: text | email | tel | url | number | date | password | area | select | opts | file | check
// opts: [value, label] pairs; values are what the backends store.
// show(values): whether the field applies, given the answers so far.
// check(value, values): an error message, or nothing when the value is fine.
//
// Innovator and Startup accounts open only while their intake is open; their
// applications are filled in the application portal, so their sign-up is the
// login step alone.

import { checkPasswordRules } from "../../validators.jsx";

const SITE = "https://www.artpark.in";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[\d\s\-().]{7,24}$/;
const digits = (v) => (String(v || "").match(/\d/g) || []).length;

const email = (v) => (v && !EMAIL_RE.test(String(v).trim()) ? "Enter a valid email address." : null);
const phone = (v) =>
  v && (!PHONE_RE.test(String(v).trim()) || digits(v) < 7 || digits(v) > 15) ? "Enter a valid phone number." : null;
const upper = (v) => String(v || "").replace(/\s+/g, "").toUpperCase();

export const LOGIN_STEP = {
  name: "Your login",
  title: "Set up your sign-in.",
  intro: "Choose the email and password you will use to sign in to ARTPARK. One account works across every program.",
  fields: [
    { key: "login_email", label: "Login email ID", kind: "email", req: true, ph: "you@example.com", hint: "You will sign in with this email", check: email },
    {
      key: "password",
      label: "Password",
      kind: "password",
      req: true,
      ph: "At least 8 characters",
      half: true,
      // Supabase's password policy: every rule, lowercase included.
      check: (v) =>
        checkPasswordRules(v).every((r) => r.passed)
          ? null
          : "Use at least 8 characters, with an uppercase and a lowercase letter, a number and a symbol.",
    },
    {
      key: "password2",
      label: "Confirm password",
      kind: "password",
      req: true,
      half: true,
      check: (v, all) => (v && v !== all.password ? "The passwords don't match." : null),
    },
  ],
};

const CAREERS_STEPS = [
  {
    name: "Personal info",
    title: "Tell us who you are.",
    intro: "Basics first. Six minutes, seven steps — then founders and recruiters start finding you.",
    fields: [
      { key: "first_name", label: "First name", kind: "text", req: true, half: true },
      { key: "last_name", label: "Last name", kind: "text", req: true, half: true },
      { key: "email", label: "Email", kind: "email", req: true, check: email },
      { key: "linkedin", label: "LinkedIn profile URL", kind: "url", ph: "https://linkedin.com/in/", hint: "Recommended", half: true },
      { key: "phone", label: "Phone number", kind: "tel", ph: "+91", half: true, check: phone },
      {
        key: "affiliation",
        label: "Have you worked with the ARTPARK ecosystem before?",
        kind: "opts",
        req: true,
        opts: [
          ["none", "No prior affiliation"],
          ["startup", "Current or former employee at an ARTPARK-incubated startup"],
          ["tir", "Current or former TIR (Technology Innovator in Residence)"],
          ["artpark", "Current or former ARTPARK staff"],
          ["project", "Current or former Innovation Project team member"],
        ],
      },
    ],
  },
  {
    name: "Location & work",
    title: "Where, and how, do you want to work?",
    intro: "We filter roles by these answers — you'll only see relevant matches.",
    fields: [
      { key: "city", label: "Current city", kind: "text", req: true, ph: "e.g. Bengaluru" },
      {
        key: "relocate",
        row: true,
        label: "Willing to relocate?",
        kind: "opts",
        req: true,
        opts: [
          ["no", "Not willing to relocate"],
          ["india", "Open to relocating anywhere in India"],
        ],
      },
      {
        key: "remote",
        row: true,
        label: "Remote work preference",
        kind: "opts",
        req: true,
        opts: [
          ["onsite", "On-site only"],
          ["hybrid", "Hybrid"],
          ["remote", "Remote only"],
          ["flex", "Flexible / no preference"],
        ],
      },
      {
        key: "notice",
        row: true,
        label: "Notice period",
        kind: "opts",
        req: true,
        hint: "Most Indian deep-tech roles need 30–60 days notice. Founders use this to plan offers.",
        opts: [
          ["immediate", "Immediate (0–15 days)"],
          ["30", "30 days"],
          ["60", "60 days"],
          ["90", "90 days"],
          ["unemployed", "Currently not employed"],
          ["student", "Student — available after graduation"],
        ],
      },
    ],
  },
  {
    name: "Role preferences",
    title: "What kind of work draws you in?",
    intro: "A few quick preferences so we can route the right roles to you. You can change these later.",
    fields: [
      {
        key: "tracks",
        label: "Which tracks interest you?",
        kind: "opts",
        multi: true,
        req: true,
        hint: "Multi-select — pick all that fit.",
        opts: [
          ["artpark", "Work at ARTPARK — roles on the ARTPARK team"],
          ["startup", "Work at a Startup — portfolio company roles"],
        ],
      },
      {
        key: "categories",
        row: true,
        label: "Which areas interest you?",
        kind: "opts",
        multi: true,
        req: true,
        opts: ["Engineering", "Research", "Product & Design", "Operations & Business", "Leadership"].map((x) => [x, x]),
      },
      {
        key: "job_type",
        row: true,
        label: "Job type",
        kind: "opts",
        req: true,
        opts: [
          ["full_time", "Full-time"],
          ["internship", "Internship"],
        ],
      },
      {
        key: "experience",
        label: "Years of relevant experience",
        kind: "select",
        req: true,
        half: true,
        opts: [
          ["student", "Student"],
          ["0-1", "0–1 year"],
          ["2-3", "2–3 years"],
          ["4-6", "4–6 years"],
          ["7-10", "7–10 years"],
          ["10+", "10+ years"],
        ],
      },
      {
        key: "qualification",
        label: "Highest qualification",
        kind: "select",
        req: true,
        half: true,
        opts: [
          ["ug", "BTech / BE / BSc"],
          ["pg", "MTech / MS / MSc"],
          ["phd", "PhD"],
          ["mba", "MBA"],
          ["other", "Other"],
        ],
      },
    ],
  },
  {
    name: "Experience",
    title: "Where have you worked?",
    intro: "Upload your resume and we prefill experience, education and skills. You can edit everything before saving.",
    fields: [
      {
        key: "resume",
        label: "Resume",
        kind: "file",
        hint: "PDF or DOCX, up to 5MB",
        accept: ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        maxMb: 5,
      },
      { key: "linkedin_text", label: "Or paste your LinkedIn About and Experience sections", kind: "area", ph: "Optional" },
    ],
  },
  {
    name: "Career preferences",
    title: "Career preferences",
    intro: "A couple of compensation basics so we route roles at the right level.",
    fields: [
      {
        key: "current_ctc",
        label: "Current CTC",
        kind: "number",
        ph: "₹ / year",
        hint: "Optional. Founders won't see this until you choose to share it.",
        half: true,
        check: (v) => (v !== "" && v != null && !(Number(v) >= 0) ? "Enter a number." : null),
      },
      {
        key: "expected_ctc",
        label: "Expected CTC (LPA)",
        kind: "number",
        req: true,
        ph: "₹",
        half: true,
        check: (v) => (v !== "" && v != null && !(Number(v) > 0) ? "Enter a number in lakhs per year." : null),
      },
    ],
  },
  {
    name: "About you",
    title: "A little more, in your own words.",
    intro: "Three short prompts. This is what founders and recruiters read first.",
    fields: [
      { key: "looking", label: "What kind of work are you looking for? What are you trying to avoid?", kind: "area", ph: "2–3 lines · optional" },
      { key: "proud", label: "Tell us about a project you're proud of", kind: "area", ph: "One paragraph · optional" },
      { key: "project_link", label: "Project link", kind: "url", ph: "https://github.com/…" },
      {
        key: "consent",
        label:
          "I consent to ARTPARK processing my profile data to match me with roles, per the Privacy Notice (DPDP). I can request deletion at any time.",
        kind: "check",
        req: true,
      },
    ],
  },
  LOGIN_STEP,
];

const DOC = "PDF, JPG or PNG, up to 10MB";
const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";
const gstRegistered = (v) => v.gst_registration === "regular" || v.gst_registration === "composition";

const VENDOR_STEPS = [
  {
    name: "Vendor profile",
    title: "Tell us about your business.",
    intro:
      "A brief profile so ARTPARK procurement knows what you supply. Registration is mandatory before a Purchase Request (PR) can be raised.",
    fields: [
      { key: "legal_name", label: "Registered business name", kind: "text", req: true },
      { key: "trade_name", label: "Trade name", kind: "text", ph: "If different", half: true },
      {
        key: "year_incorporated",
        label: "Year established",
        kind: "number",
        ph: "e.g. 2012",
        half: true,
        check: (v) => {
          if (v === "" || v == null) return null;
          const y = Number(v);
          return Number.isInteger(y) && y >= 1800 && y <= new Date().getFullYear() ? null : "Enter a valid year.";
        },
      },
      {
        key: "vendor_type",
        row: true,
        label: "Type of vendor",
        kind: "opts",
        req: true,
        opts: [
          ["manufacturer", "Manufacturer"],
          ["supplier_trader", "Supplier / trader"],
          ["service_provider", "Service provider"],
          ["contractor", "Contractor"],
          ["consultant", "Consultant"],
        ],
      },
      {
        key: "categories",
        row: true,
        label: "What do you supply?",
        kind: "opts",
        multi: true,
        req: true,
        hint: "Pick all that apply. We use this to invite you to relevant tenders.",
        opts: [
          "Lab and test equipment",
          "Electronics and components",
          "IT hardware and software",
          "Fabrication and machining",
          "Civil works and facilities",
          "Professional services",
          "Other",
        ].map((x) => [x, x]),
      },
      {
        key: "capabilities",
        label: "Brief vendor profile",
        kind: "area",
        req: true,
        ph: "What you make or provide, key clients, certifications, where you operate",
      },
      { key: "website", label: "Website", kind: "url", ph: "https://" },
    ],
  },
  {
    name: "Contact & address",
    title: "Who should we contact?",
    intro: "Purchase orders and tender notices go to this contact.",
    fields: [
      { key: "contact_name", label: "Contact person", kind: "text", req: true, half: true },
      { key: "contact_designation", label: "Designation", kind: "text", half: true },
      { key: "contact_email", label: "Email", kind: "email", req: true, ph: "accounts@company.com", half: true, check: email },
      { key: "contact_phone", label: "Phone number", kind: "tel", req: true, ph: "+91", half: true, check: phone },
      { key: "address_line", label: "Registered address", kind: "area", req: true },
      { key: "city", label: "City", kind: "text", req: true, half: true },
      { key: "state", label: "State", kind: "text", req: true, half: true },
      {
        key: "pincode",
        label: "PIN code",
        kind: "text",
        req: true,
        ph: "6 digits",
        half: true,
        check: (v) => (v && !/^\d{6}$/.test(String(v).trim()) ? "Enter the 6-digit PIN code." : null),
      },
    ],
  },
  {
    name: "PAN, GST & incorporation",
    title: "Tax and registration documents.",
    intro: "We verify these before your registration is approved.",
    fields: [
      {
        key: "pan",
        label: "PAN",
        kind: "text",
        req: true,
        ph: "ABCDE1234F",
        half: true,
        check: (v) => (v && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(upper(v)) ? "Enter a valid PAN, like ABCDE1234F." : null),
      },
      { key: "doc_pan_card", label: "Upload PAN card", kind: "file", req: true, hint: "PDF or image, up to 5MB", half: true, accept: DOC_ACCEPT, maxMb: 5 },
      {
        key: "gst_registration",
        row: true,
        label: "GST registration",
        kind: "opts",
        req: true,
        opts: [
          ["regular", "Regular"],
          ["composition", "Composition"],
          ["not_registered", "Not registered"],
        ],
      },
      {
        key: "gstin",
        label: "GSTIN",
        kind: "text",
        ph: "15-character GST number",
        hint: "Required if GST-registered",
        half: true,
        show: gstRegistered,
        reqIf: gstRegistered,
        check: (v) =>
          v && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(upper(v)) ? "Enter a valid 15-character GSTIN." : null,
      },
      {
        key: "doc_gst_certificate",
        label: "Upload GST certificate",
        kind: "file",
        hint: "PDF, up to 5MB",
        half: true,
        show: gstRegistered,
        reqIf: gstRegistered,
        accept: DOC_ACCEPT,
        maxMb: 5,
      },
      { key: "cin", label: "CIN / LLPIN", kind: "text", ph: "If a company or LLP", half: true },
      {
        key: "doc_incorporation_certificate",
        label: "Certificate of Incorporation",
        kind: "file",
        req: true,
        hint: "PDF, up to 5MB",
        half: true,
        accept: DOC_ACCEPT,
        maxMb: 5,
      },
    ],
  },
  {
    name: "Bank details",
    title: "Where should payments go?",
    intro: "Payments are made only to the account verified here.",
    fields: [
      { key: "bank_account_name", label: "Account holder name", kind: "text", req: true, hint: "As in bank records" },
      { key: "bank_name", label: "Bank name", kind: "text", req: true, half: true },
      { key: "bank_branch", label: "Branch", kind: "text", half: true },
      {
        key: "bank_account_number",
        label: "Account number",
        kind: "number",
        req: true,
        half: true,
        check: (v) => (v && !/^[0-9]{6,34}$/.test(String(v).trim()) ? "Enter a valid account number." : null),
      },
      {
        key: "bank_account_number2",
        label: "Confirm account number",
        kind: "number",
        req: true,
        half: true,
        check: (v, all) => (v && String(v).trim() !== String(all.bank_account_number || "").trim() ? "The account numbers don't match." : null),
      },
      {
        key: "bank_ifsc",
        label: "IFSC",
        kind: "text",
        req: true,
        ph: "e.g. SBIN0000123",
        half: true,
        check: (v) => (v && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(upper(v)) ? "Enter a valid IFSC, like SBIN0000123." : null),
      },
      {
        key: "bank_account_type",
        row: true,
        label: "Account type",
        kind: "opts",
        req: true,
        opts: [
          ["current", "Current"],
          ["savings", "Savings"],
        ],
      },
      {
        key: "doc_cancelled_cheque",
        label: "Cancelled cheque",
        kind: "file",
        req: true,
        hint: "Scan or photo of a cancelled cheque for this account, up to 5MB",
        accept: DOC_ACCEPT,
        maxMb: 5,
      },
    ],
  },
  {
    name: "MSME",
    title: "MSME status.",
    intro: "Upload your MSME certificate if it applies to you.",
    fields: [
      {
        key: "msme_registered",
        row: true,
        label: "Are you registered as an MSME (Udyam)?",
        kind: "opts",
        req: true,
        opts: [
          ["yes", "Yes"],
          ["no", "No"],
        ],
      },
      {
        key: "msme_udyam",
        label: "Udyam registration number",
        kind: "text",
        ph: "UDYAM-XX-00-0000000",
        half: true,
        show: (v) => v.msme_registered === "yes",
        reqIf: (v) => v.msme_registered === "yes",
      },
      {
        key: "msme_category",
        label: "MSME category",
        kind: "select",
        half: true,
        show: (v) => v.msme_registered === "yes",
        opts: [
          ["micro", "Micro"],
          ["small", "Small"],
          ["medium", "Medium"],
        ],
      },
      {
        key: "doc_udyam_certificate",
        label: "MSME certificate",
        kind: "file",
        hint: "PDF, up to 5MB · where applicable",
        show: (v) => v.msme_registered === "yes",
        reqIf: (v) => v.msme_registered === "yes",
        accept: DOC_ACCEPT,
        maxMb: 5,
      },
      {
        key: "decl_truthful",
        label:
          "I confirm the information and documents I have shared are true and current, and I will tell ARTPARK of any change.",
        kind: "check",
        req: true,
      },
      {
        key: "decl_dpdp",
        label: "I agree to ARTPARK processing these details for vendor registration and procurement, per the Privacy Notice (DPDP).",
        kind: "check",
        req: true,
      },
      // Procurement rules (GFR) need both of these on record before ARTPARK can deal with a vendor.
      { key: "decl_not_debarred", label: "We are not debarred or blacklisted by any government body, PSU or institution.", kind: "check", req: true },
      { key: "decl_no_conflict", label: "We have no conflict of interest with ARTPARK or its staff.", kind: "check", req: true },
    ],
  },
  LOGIN_STEP,
];

export const TRACKS = {
  innovator: {
    name: "Innovator",
    sub: "Technology Innovator in Residence",
    img: "/signup/prog-soldering.jpg",
    otp: "tir",
    intake: "tir_open",
    program: "TIR",
    home: "/apply",
    about: `${SITE}/about/programs/tir`,
    steps: [LOGIN_STEP],
  },
  startup: {
    name: "Startup",
    sub: "Startups joining ARTPARK, including the Venture Incubation Programme",
    img: "/signup/startup-lab.jpg",
    otp: "sip",
    intake: "sip_open",
    program: "VIP",
    home: "/apply-sip",
    about: `${SITE}/about/programs/vip`,
    steps: [LOGIN_STEP],
  },
  careers: {
    name: "Careers",
    sub: "Looking for a role at ARTPARK or its startups",
    img: "/signup/team-painted-white.jpg",
    otp: "careers",
    steps: CAREERS_STEPS,
  },
  vendor: {
    name: "Vendor",
    sub: "Suppliers and service providers to ARTPARK, for purchase requests and tenders",
    chipSub: "Suppliers and service providers. Registration is mandatory before a Purchase Request (PR) is raised.",
    img: "/signup/vendor-expo.jpg",
    otp: "vendor",
    steps: VENDOR_STEPS,
  },
};

export const TRACK_KEYS = ["innovator", "startup", "careers", "vendor"];

const isBlank = (v) => v == null || v === "" || v === false || (Array.isArray(v) && v.length === 0);

export function visibleFields(step, values) {
  return step.fields.filter((f) => !f.show || f.show(values));
}

/** Errors for one step's visible fields: { key: message }. */
export function stepErrors(step, values) {
  const errors = {};
  for (const f of visibleFields(step, values)) {
    const v = values[f.key];
    const required = f.req || (f.reqIf && f.reqIf(values));
    if (required && (typeof v === "string" ? !v.trim() : isBlank(v))) {
      errors[f.key] = f.kind === "check" ? "Tick this to continue." : f.kind === "file" ? "Choose a file." : "Required.";
      continue;
    }
    if (f.kind === "file" && v && f.maxMb && v.size > f.maxMb * 1024 * 1024) {
      errors[f.key] = `This file is larger than ${f.maxMb}MB.`;
      continue;
    }
    const msg = !isBlank(v) && f.check ? f.check(v, values) : null;
    if (msg) errors[f.key] = msg;
  }
  return errors;
}
