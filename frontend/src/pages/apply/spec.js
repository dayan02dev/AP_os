// The TIR and VIP application wizards, step by step (design:
// ARTPARK-TIR-Application.html, ARTPARK-VIP-RDI-Application.html).
//
// Same field shape as pages/signup/tracks.js, rendered by StepFields. A field
// key is the DB column it is saved to (tir_applications / sip_applications),
// except the wizard-only keys in LOCAL_KEYS. Extra field properties:
//   maxChars / minWords  long-answer limits (the hint states them)
//   maxLines             most lines in a one-per-line answer
//   anonOnly             asked only before the account exists (login fields)
//   slot                 attachment kind: cv | list | single | rdi
//   maxFiles / maxMb / exts   attachment limits
//   cfg                  rows table settings (kind "rows")
//   to                   link of a "note" field's button

export const LOCAL_KEYS = new Set(["cv", "password", "password2", "login_email", "innovator_note"]);

const YES_NO = [
  ["Yes", "Yes"],
  ["No", "No"],
];
const NO_YES = [
  ["No", "No"],
  ["Yes", "Yes"],
];
const same = (list) => list.map((x) => [x, x]);

export const HAS_TEAM_YES = "Yes — I have co-founders";
export const INCORPORATED = "Yes — Pvt Ltd, registered in India";
export const NOT_INCORPORATED = "Not yet — we're still pre-incorporation";
export const DPIIT_YES = "Yes — DPIIT recognised";
export const DPIIT_NOT_YET = "Not yet";
// Answers saved before 2027 under the older DPIIT wording.
export const DPIIT_LEGACY = { "Yes — we're DPIIT recognised": DPIIT_YES, "No — not yet": DPIIT_NOT_YET };

const DEGREES = [
  ["Bachelor's Degree", "Bachelor's degree"],
  ["Master's Degree", "Master's degree"],
  ["PhD", "PhD"],
  ["Self-taught / Other", "Self-taught / Other"],
];

const PROBLEM_ITEMS = [
  "Who is feeling the pain because it's unsolved?",
  "Can you quantify it — market size, urgency, human cost, environmental impact?",
  "Why is now the right time, and how does solving it contribute to India's transformation and global competitiveness?",
];
const TEN_X =
  "Does it represent a 10× improvement (on technological, economic or operational metrics) — rather than an incremental gain — over existing state-of-the-art solutions? How so?";

const PDF = { exts: ["pdf"], accept: ".pdf,application/pdf" };
const DOCS = { exts: ["pdf", "png", "jpg", "jpeg"], accept: ".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg" };

// ── Shared questions ───────────────────────────────────────────────────────

const cv = (label) => ({
  key: "cv",
  label,
  kind: "file",
  slot: "cv",
  req: true,
  hint: "PDF only · up to 5MB · a clean, up-to-date PDF is all we need",
  maxMb: 5,
  ...PDF,
});
const linkedin = (req) => ({
  key: "linkedin_url",
  label: "LinkedIn",
  kind: "url",
  req,
  half: true,
  hint: req ? undefined : "Optional",
  ph: "linkedin.com/in/yourname",
  site: "linkedin.com",
});
const github = { key: "github_url", label: "GitHub", kind: "url", half: true, hint: "Optional", ph: "github.com/yourname", site: "github.com" };
const fullName = {
  key: "basic_full_name",
  label: "What's your full name?",
  kind: "text",
  req: true,
  hint: "As you'd like it to appear on the application.",
  ph: "e.g. Dr. Arun Kumar",
  maxChars: 200,
};
const phone = {
  key: "basic_phone",
  label: "Phone number",
  kind: "tel",
  req: true,
  half: true,
  hint: "We'll use this for interview scheduling only.",
  ph: "+91 98765 43210",
};
const password = { key: "password", label: "Password", kind: "password", req: true, half: true, anonOnly: true, ph: "At least 8 characters" };
const password2 = { key: "password2", label: "Confirm password", kind: "password", req: true, half: true, anonOnly: true };
const hasTeam = {
  key: "basic_has_team",
  label: "Do you have a team?",
  kind: "opts",
  row: true,
  req: true,
  hint: "Solo founders are very welcome. We'll tailor the rest of the form.",
  opts: same([HAS_TEAM_YES, "No — going solo for now"]),
};
const teammates = {
  key: "basic_teammates",
  label: "Invite your co-founders",
  kind: "area",
  req: true,
  hint: "Up to 3 people. We email each an invite; everyone shares this one application, but only one person can edit at a time.",
  ph: "One per line: name, phone, current organisation, email",
  maxLines: 3,
  team: true,
  show: (v) => v.basic_has_team === HAS_TEAM_YES,
};
const incubator = (hint) => ({
  key: "basic_incubator_association",
  label: "Are you currently (or have you been) associated with any other incubator or accelerator?",
  kind: "opts",
  row: true,
  req: true,
  hint,
  opts: NO_YES,
});
const incubatorDetails = (hint, ph) => ({
  key: "basic_incubator_details",
  label: "Tell us more about your incubator or accelerator association",
  kind: "area",
  req: true,
  hint,
  ph,
  maxChars: 800,
  minWords: 20,
  show: (v) => v.basic_incubator_association === "Yes",
});
const problem = (ph) => ({
  key: "problem_describe",
  label: 'What specific "critical problem" in your chosen sector are you solving?',
  kind: "area",
  req: true,
  hint: "Up to 2,000 characters · at least 80 words",
  ph,
  maxChars: 2000,
  minWords: 80,
  intro: "Please make sure your answer covers:",
  items: PROBLEM_ITEMS,
});
const solution = (hint) => ({
  key: "solution_describe",
  label: "Describe your solution",
  kind: "area",
  req: true,
  hint,
  ph: "We're building a low-cost IoT soil sensor network with on-device ML for nutrient prediction. Sensor cost drops from ₹15,000 to ₹1,200…",
  maxChars: 2000,
  minWords: 80,
  intro: "Make sure you cover:",
  items: [TEN_X],
});
const coreTech = (firstItem) => ({
  key: "solution_core_tech",
  label: "What's the core technology that makes this special and hard to replicate?",
  kind: "area",
  req: true,
  hint: "Up to 2,000 characters · at least 60 words",
  ph: "A magnetic-induction soil sensor architecture (patent pending) combined with an adaptive calibration algorithm trained on 10,000+ Indian soil samples…",
  maxChars: 2000,
  minWords: 60,
  intro: "Please make sure your answer covers:",
  items: [
    firstItem,
    'What is your "unfair advantage" — a patent, a unique design or insight, or a proprietary dataset that others cannot easily replicate?',
  ],
});
const contrarian = (label, hint) => ({
  key: "solution_contrarian_insight",
  label,
  kind: "area",
  hint,
  ph: "Most of the field assumes…, but our work suggests…",
  maxChars: 1500,
});
const milestone = (label) => ({
  key: "execution_milestone",
  label,
  kind: "area",
  req: true,
  hint: "One or two sharp outcomes beat a vague roadmap. Quarterly milestones tied to outcomes and budgets · Up to 2,000 characters · at least 60 words",
  ph: "Q1: bench-validated prototype. Q2: closed-loop pilot with 3 partner sites. Q3: 100-unit field deployment…",
  maxChars: 2000,
  minWords: 60,
});
const infrastructure = (label) => ({
  key: "execution_infrastructure",
  label,
  kind: "area",
  req: true,
  hint: "e.g. high-performance computing, specialised sensors, rapid prototyping labs, anechoic chambers, wet labs, robotics testbeds · Up to 1,000 characters · at least 25 words",
  ph: "GPU cluster for perception models, a 6-DOF motion-capture arena, CNC and 3D printing for weekly hardware iterations…",
  maxChars: 1000,
  minWords: 25,
});
const failure = {
  key: "execution_failure",
  label:
    "Tell us about a significant research direction or prototype failure — how did you pivot, and what did it teach you about commercialisation?",
  kind: "area",
  hint: "Optional. Deep tech rewards delayed gratification — we want to see you've done the time.",
  ph: "In 2022, our first sensor architecture couldn't survive monsoon humidity. We pivoted to a sealed module…",
  maxChars: 1000,
};
const hwsw = {
  key: "execution_hwsw_integration",
  label: "How do you manage complex hardware-software integration?",
  kind: "area",
  hint: "Optional. A time you troubleshot a system where physical and digital parts interacted unexpectedly.",
  ph: "Our control loop was fine in sim but oscillated on hardware — a 12 ms I²C jitter we only caught with a logic analyser…",
  maxChars: 1000,
};
const DECLARATION = {
  slug: "declaration",
  name: "Declaration",
  title: "A few confirmations.",
  intro: "Tick each to submit.",
  fields: [
    { key: "declaration_truthful", label: "I confirm the information I've submitted is true and relevant to the questions asked.", kind: "check", req: true },
    { key: "declaration_ref_checks", label: "I consent to reference checks.", kind: "check", req: true },
    { key: "declaration_terms", label: "I agree to the program terms and data policy.", kind: "check", req: true },
    { key: "declaration_newsletter", label: "I'd like to receive newsletters and future communication from ARTPARK.", kind: "check" },
  ],
};
const PROFILE = {
  slug: "profile",
  name: "Profile",
  title: "Let's start with the easy part.",
  intro: "Add your CV, LinkedIn and GitHub and we'll pre-fill about 30% of the application. You'll review everything before anything is submitted.",
};

// ── TIR ────────────────────────────────────────────────────────────────────

export const TIR_STEPS = [
  { ...PROFILE, fields: [cv("Your CV"), linkedin(false), github] },
  {
    slug: "basic",
    name: "Basic details",
    title: "Basic details.",
    intro: "Most of this is pre-filled from your CV. Take a moment to review.",
    fields: [
      fullName,
      phone,
      { key: "basic_email", label: "Email", kind: "email", req: true, half: true, hint: "Our main channel for your application.", ph: "you@domain.com" },
      {
        key: "basic_org",
        label: "Where are you right now?",
        kind: "text",
        req: true,
        hint: "Current organisation, institution or 'Independent'. We actively seek outliers from non-tier-1 places.",
        ph: "e.g. IISc Bangalore / Independent / Company name",
        maxChars: 300,
      },
      {
        key: "basic_degree",
        label: "Highest technology degree achieved",
        kind: "opts",
        row: true,
        req: true,
        hint: "Self-taught engineers with shipped work get equivalent weight — pick whatever's truthful.",
        opts: DEGREES,
      },
      hasTeam,
      teammates,
      incubator("We need to understand any association, and whether they have funded your work."),
      incubatorDetails(
        "Up to 800 characters · at least 20 words",
        "Programs, dates, any funding or grants, and the nature of support (mentorship, infrastructure, equity…)",
      ),
      {
        key: "basic_hear_about",
        label: "How did you hear about ARTPARK?",
        kind: "select",
        req: true,
        opts: [
          ["Referral from friend/colleague", "Referral from friend/colleague"],
          ["IISc faculty or staff", "IISc faculty or staff"],
          ["Social media (LinkedIn, Twitter, etc.)", "Social media (LinkedIn, Twitter, etc.)"],
          ["Event or conference", "Event or conference"],
          ["Search engine", "Search engine"],
          ["Partner organization", "Partner organisation"],
          ["News article or press", "News article or press"],
          ["Other", "Other"],
        ],
      },
    ],
  },
  {
    slug: "problem",
    name: "Problem",
    title: "What problem do you want to solve passionately?",
    intro: "Clarity beats jargon — imagine you are telling a brilliant friend from an adjacent technology field.",
    fields: [
      problem(
        "(An example, if we were still in the 1990s) Naturally blue LEDs don't exist because they require specialised, high-energy semiconductors — gallium nitride — that are notoriously difficult to grow without defects…",
      ),
      {
        key: "problem_defined",
        label: "Do you think the problem you want to solve is well-defined?",
        kind: "opts",
        row: true,
        req: true,
        hint: "Honest answers help us support you better.",
        opts: YES_NO,
      },
    ],
  },
  {
    slug: "solution",
    name: "Solution",
    title: "What's your solution and technology?",
    intro: "How you are solving the problem, and what makes your approach special.",
    fields: [
      solution("Up to 2,000 characters · at least 80 words"),
      coreTech("What is the specific lab-proven research or cutting-edge scientific / technological advance that you intend to translate?"),
      contrarian(
        "Share a genuinely rare insight in your field that most people in it haven’t thought about",
        "Optional · up to 1,500 characters. It could be a contrarian view most experts disagree with — sharp, well-formed thinking, not just a hot take.",
      ),
    ],
  },
  {
    slug: "roadmap",
    name: "Roadmap",
    title: "What's your roadmap?",
    intro: "What does success look like, and what stands in your way?",
    fields: [
      {
        key: "solution_stage",
        label: "How far along are you?",
        kind: "opts",
        row: true,
        req: true,
        hint: "No wrong answer — this just helps us help you better.",
        opts: same([
          "Still exploring",
          "Literature / research stage",
          "Simulations completed",
          "Lab demos / proof of concept",
          "Prototype built",
          "Pilot-ready product",
          "Deployed in real setting with real users",
        ]),
      },
      {
        key: "execution_will_break",
        label: "What are the primary technical hurdles you need to overcome?",
        kind: "area",
        req: true,
        hint: "The top 2–3 things that will break moving from the lab to the real world · Up to 1,000 characters · at least 30 words",
        ph: "Sensor calibration drift in dusty environments, ROS-to-firmware latency at the edge, wear-and-tear on actuators…",
        maxChars: 1000,
        minWords: 30,
        show: (v) => !!v.solution_stage && v.solution_stage !== "Still exploring",
      },
      milestone("What are the most critical milestones you aim to achieve during this residency?"),
      infrastructure("What advanced infrastructure or facilities are essential for your success during this residency?"),
      failure,
      hwsw,
    ],
  },
  {
    slug: "evidence",
    name: "Evidence",
    title: "Show, don’t just tell.",
    intro: "Optional, but a strong signal.",
    fields: [
      {
        key: "evidence_files",
        label: "Publications, patents, prototype photos",
        kind: "file",
        slot: "list",
        multi: true,
        hint: "Multiple files OK · PDF or images",
        maxFiles: 5,
        maxMb: 5,
        ...DOCS,
      },
      {
        key: "evidence_video_url",
        label: "A video of your prototype or product (under 3 minutes)",
        kind: "url",
        hint: "A Loom, YouTube or Drive link. Strongly encouraged — photos can be staged, video shows the real thing.",
        ph: "https://www.loom.com/share/…",
      },
    ],
  },
  DECLARATION,
  {
    slug: "login",
    name: "Your login",
    title: "Set up your sign-in.",
    intro: "Choose the email and password you will use to sign in to ARTPARK. One account works across every program.",
    anonOnly: true,
    fields: [
      { key: "login_email", label: "Login email ID", kind: "email", req: true, readOnly: true, hint: "You will sign in with this email", ph: "you@example.com" },
      password,
      password2,
    ],
  },
];

// ── VIP (with the RDI Scheme step) ─────────────────────────────────────────

const incorporated = (v) => v.sip_incorporated === INCORPORATED;
const dpiitYes = (v) => incorporated(v) && v.basic_dpiit_registered === DPIIT_YES;
const rdiYes = (v) => v.rdi_apply === "Yes";

export const VIP_STEPS = [
  { ...PROFILE, fields: [cv("Your CV (lead applicant)"), linkedin(true), github] },
  {
    slug: "basic",
    name: "Basic details & login",
    signedInName: "Basic details",
    title: "Basic details and your login.",
    intro: "Most of this is pre-filled from your CV. Your email and password are what you will use to sign in to ARTPARK.",
    signedInIntro: "Most of this is pre-filled from your CV. Take a moment to review.",
    fields: [
      fullName,
      phone,
      {
        key: "basic_email",
        label: "Email (your login ID)",
        kind: "email",
        req: true,
        half: true,
        hint: "You will sign in with this, and it is our main channel for your application.",
        ph: "you@domain.com",
      },
      password,
      password2,
      {
        key: "basic_degree",
        label: "Highest technology degree achieved by your technology lead",
        kind: "opts",
        row: true,
        req: true,
        hint: "The founder or team member who leads the core technology, even if that isn't you. Self-taught engineers with shipped work get equivalent weight — pick whatever's truthful.",
        opts: DEGREES,
      },
      hasTeam,
      teammates,
    ],
  },
  {
    slug: "company",
    name: "Company",
    title: "Your company.",
    intro: "Incorporation, technology readiness and ownership.",
    fields: [
      {
        key: "basic_org",
        label: "Your company / startup name",
        kind: "text",
        req: true,
        hint: "Legal entity name if incorporated, or working name if you're pre-incorporation.",
        ph: "e.g. ColpAI Health Pvt Ltd",
        maxChars: 300,
      },
      {
        key: "sip_incorporated",
        label: "Is your venture incorporated as a Private Limited company in India?",
        kind: "opts",
        row: true,
        req: true,
        hint: "VIP is for incorporated companies translating lab-proven research into a product. If you're not yet incorporated, you may be a stronger fit for the Innovator (TIR) track.",
        opts: same([INCORPORATED, NOT_INCORPORATED]),
      },
      {
        key: "innovator_note",
        kind: "note",
        label:
          "Since you're not incorporated yet, we'd suggest applying as an Innovator. The Technology Innovator in Residence track is built for lab-proven technology that isn't a company yet.",
        ph: "Apply as an Innovator instead",
        to: "/apply?start=1",
        show: (v) => v.sip_incorporated === NOT_INCORPORATED,
      },
      {
        key: "sip_trl",
        label: "Where is your core IP / technology today (TRL)?",
        kind: "opts",
        req: true,
        hint: "VIP is calibrated for ventures with a working prototype or beyond. Anything earlier is usually a better fit for TIR.",
        opts: same([
          "TRL 3 or earlier — research stage",
          "TRL 4 — lab-validated prototype",
          "TRL 5 — pilot-tested in a relevant environment",
          "TRL 6+ — demonstrated in operational setting",
        ]),
        show: incorporated,
      },
      {
        key: "basic_dpiit_registered",
        label: "Is your startup DPIIT registered?",
        kind: "opts",
        row: true,
        req: true,
        hint: 'ARTPARK can invest only in DPIIT-recognised startups. "Not yet" is a perfectly valid answer.',
        opts: same([DPIIT_YES, DPIIT_NOT_YET]),
        show: incorporated,
      },
      {
        key: "basic_dpiit_recognition_number",
        label: "DPIIT recognition number",
        kind: "text",
        req: true,
        half: true,
        hint: "On your DPIIT certificate",
        ph: "e.g. DIPP12345",
        maxChars: 100,
        show: dpiitYes,
      },
      { key: "basic_dpiit_recognition_date", label: "Recognition date", kind: "date", req: true, half: true, show: dpiitYes },
      {
        key: "sip_founders",
        label: "Who's on the cap table?",
        kind: "rows",
        req: true,
        hint: "Add a line for each shareholder, up to 12. Shares should total 100%. Directional is fine if a final cap table isn’t signed yet.",
        cfg: {
          h1: "Shareholder",
          p1: "Name or entity",
          h2: "% share",
          p2: "e.g. 40",
          h3: "Type",
          modes: ["Founder", "Co-founder", "Advisor", "Employee pool (ESOP)", "Investor", "Other"],
          add: "+ Add shareholder",
          unit: "%",
          tl: "Total allocated",
          max: 12,
        },
      },
      incubator("We need a clear picture of any prior association, especially if they've funded your work."),
      incubatorDetails(
        "Programs, dates, any funding or grants, and the nature of support · Up to 800 characters · at least 20 words",
        "e.g. IIT Madras Incubation Cell — 2024, ₹10L seed grant, equity-free…",
      ),
    ],
  },
  {
    slug: "problem",
    name: "Problem",
    title: "Problem and importance.",
    intro: "The thing that pulled you in. Clarity beats jargon — imagine you're telling a brilliant friend from an adjacent technology field.",
    fields: [
      problem(
        "Smallholder farmers lack access to real-time soil intelligence, leading to 20–30% yield loss despite increased fertiliser usage…",
      ),
    ],
  },
  {
    slug: "solution",
    name: "Solution",
    title: "Your solution.",
    intro: "How you're approaching it, what makes your angle defensible, and where you are on revenue.",
    fields: [
      solution(
        "We want to back long-term step-change innovation — the bigger the impact, the more excited we are · Up to 2,000 characters · at least 80 words",
      ),
      coreTech("What is the specific lab-proven research or cutting-edge advance you intend to translate?"),
      contrarian(
        "What do you believe about your field that most experts disagree with?",
        "Optional · up to 1,500 characters. A contrarian belief or a genuinely rare insight — sharp, well-formed thinking, not just a hot take.",
      ),
      {
        key: "sip_traction",
        label: "Where are you on the path to revenue?",
        kind: "opts",
        req: true,
        hint: "Pick the most accurate bucket. We don't expect audited revenue — pilots and design partners count.",
        opts: same([
          "Pre-revenue — building toward our first pilot",
          "Active pilots (paid or unpaid) with design partners",
          "Paying pilots — customers have paid for early access",
          "Live paying customers — repeat revenue",
        ]),
      },
      {
        key: "sip_traction_details",
        label: "Tell us about your pilots, design partners or customers",
        kind: "area",
        req: true,
        hint: "Who they are, what they pay for (or the LOI), and the outcome they signed up for · Up to 2,000 characters · at least 40 words",
        ph: "We're piloting with 3 dairy cooperatives across MH and KA. Two are paid pilots (₹4–6L each, 6 months) targeting a 15% reduction in cold-chain losses…",
        maxChars: 2000,
        minWords: 40,
      },
      {
        key: "sip_traction_files",
        label: "Signed LOIs, MoUs or POs",
        kind: "file",
        slot: "list",
        multi: true,
        hint: "Optional · up to 5 files · PDF, JPG or PNG, 5MB each",
        maxFiles: 5,
        maxMb: 5,
        ...DOCS,
      },
    ],
  },
  {
    slug: "execution",
    name: "Execution plan",
    title: "What's your roadmap?",
    intro: "What you have overcome so far, and what comes next.",
    fields: [
      {
        key: "execution_will_break",
        label: "What technical hurdles did you overcome to get this deployed in the real world?",
        kind: "area",
        req: true,
        hint: "What broke when you took the prototype into the field, and how you handled it — the 2–3 most consequential hurdles · Up to 1,000 characters · at least 30 words",
        ph: "Sensor calibration drift in dusty environments — solved with on-device thermal compensation tuned across 3 pilot sites…",
        maxChars: 1000,
        minWords: 30,
      },
      milestone("What are the most critical milestones you aim to achieve over the next 12 months?"),
      {
        key: "execution_milestone_files",
        label: "Supporting docs",
        kind: "file",
        slot: "list",
        multi: true,
        hint: "Optional · up to 3 files · PDF, XLS, CSV, PNG or JPG, 5MB each · a budget sheet or quarterly plan helps",
        maxFiles: 3,
        maxMb: 5,
        exts: ["pdf", "xls", "xlsx", "csv", "png", "jpg", "jpeg"],
        accept: ".pdf,.xls,.xlsx,.csv,.png,.jpg,.jpeg",
      },
      infrastructure("What ARTPARK infrastructure or facilities would unblock you over the next 12 months?"),
      failure,
      hwsw,
    ],
  },
  {
    slug: "rdi",
    name: "RDI Scheme",
    rdi: true,
    title: "RDI Scheme.",
    intro: "Tell us if you would like to be considered for the Research, Development & Innovation (RDI) Scheme.",
    fields: [
      { key: "rdi_apply", label: "Do you want to apply for the RDI Scheme?", kind: "opts", row: true, req: true, opts: YES_NO },
      { key: "rdi_private_capital", label: "Do you have the private capital identified?", kind: "opts", row: true, req: true, opts: YES_NO, show: rdiYes },
      {
        key: "rdi_investors",
        label: "Your current investors",
        kind: "rows",
        req: true,
        hint: "Add a line for each investor. Amounts in ₹.",
        cfg: {
          h1: "Investor name",
          p1: "Investor or fund name",
          h2: "Amount committed (₹)",
          p2: "e.g. 50,00,000",
          h3: "Mode",
          modes: ["CCPS", "OCD", "Debt", "Equity"],
          add: "+ Add investor",
          unit: "₹",
          tl: "Total committed",
          max: 12,
        },
        show: (v) => rdiYes(v) && v.rdi_private_capital === "Yes",
      },
      {
        key: "rdi_total_raise",
        label: "Total amount you are raising (₹)",
        kind: "text",
        money: true,
        req: true,
        half: true,
        hint: "The full round, including the private capital above",
        ph: "e.g. 5,00,00,000",
        show: rdiYes,
      },
      {
        key: "rdi_valuation",
        label: "Valuation (₹)",
        kind: "text",
        money: true,
        req: true,
        half: true,
        hint: "Pre-money valuation for this round",
        ph: "e.g. 40,00,00,000",
        show: rdiYes,
      },
      {
        key: "rdi_project_file",
        label: "Your TRL 4 innovation project under RDI",
        kind: "file",
        slot: "rdi",
        req: true,
        hint: "PDF or DOC · up to 10MB",
        maxMb: 10,
        exts: ["pdf", "doc", "docx"],
        accept:
          ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        intro: "The document should cover:",
        items: ["Your details and the project details", "Project description", "Current status and findings", "Plan for usage of the funds", "Amount asked"],
        show: rdiYes,
      },
    ],
  },
  {
    slug: "evidence",
    name: "Evidence",
    title: "Show, don’t just tell.",
    intro: "Your pitch deck is required; the rest is optional but a strong signal.",
    fields: [
      {
        key: "sip_pitch_deck",
        label: "Your latest pitch deck",
        kind: "file",
        slot: "single",
        req: true,
        hint: "PDF · up to 5MB · the version you'd send a serious investor today",
        maxMb: 5,
        ...PDF,
      },
      {
        key: "sip_demo_video_url",
        label: "A demo video of your product (under 3 minutes)",
        kind: "url",
        hint: "A Loom, YouTube or Drive link. Optional but strongly encouraged — shows the real thing.",
        ph: "https://www.loom.com/share/…",
      },
      {
        key: "sip_patents_files",
        label: "Patents, publications or other technical evidence",
        kind: "file",
        slot: "list",
        multi: true,
        hint: "Optional · up to 5 files · granted patents, accepted publications, white papers",
        maxFiles: 5,
        maxMb: 5,
        ...DOCS,
      },
    ],
  },
  DECLARATION,
];

export const PROGRAMMES = {
  tir: {
    track: "tir",
    otp: "tir",
    path: "/apply",
    label: "TIR",
    sideName: "Innovator",
    heroLead: "Technology Innovator ",
    heroTail: "in Residence.",
    heroText:
      "Apply to the TIR programme. Answer one step at a time; finished steps stay open in the list on the left, so you can go back and change anything before you submit.",
    about: "https://www.artpark.in/about/programs/tir",
    intake: "tir_open",
    steps: TIR_STEPS,
  },
  sip: {
    track: "sip",
    otp: "sip",
    path: "/apply-sip",
    label: "VIP",
    sideName: "Startup",
    heroLead: "Venture Incubation ",
    heroTail: "Programme.",
    heroText:
      "Apply to VIP. If you also want to be considered for the RDI Scheme, say Yes in the RDI Scheme step: it adds a few funding questions to this same application.",
    about: "https://www.artpark.in/about/programs/vip",
    intake: "sip_open",
    steps: VIP_STEPS,
  },
};

const ACCOUNT_EMAIL_HINT = "Your account email. We'll write to you here about your application.";

/**
 * The steps one applicant sees: signed-in applicants skip the login step and
 * the password fields, and their email is the account's (locked); the RDI
 * step goes when the RDI feature is off.
 */
export function stepsFor(programme, { signedIn, rdi = true }) {
  return programme.steps
    .filter((s) => !(signedIn && s.anonOnly) && !(s.rdi && !rdi))
    .map((s) => {
      if (!signedIn) return s;
      const fields = s.fields
        .filter((f) => !f.anonOnly)
        .map((f) => (f.key === "basic_email" ? { ...f, readOnly: true, hint: ACCOUNT_EMAIL_HINT } : f));
      const named = s.signedInName ? { name: s.signedInName, title: "Basic details.", intro: s.signedInIntro } : {};
      return { ...s, ...named, fields };
    });
}
