import { AppRoute } from '../types/pluracore';
import { PLURACORE_ASSETS } from './defaults';

export type SoftwareStatus = 'developed' | 'in_development' | 'available_on_request';

export interface DivisionMeta {
  id: string;
  code: string;
  route: AppRoute;
  title: string;
  shortTitle: string;
  headline: string;
  summary: string;
  imageUrl: string;
  highlights: string[];
  offerings: Array<{ title: string; description: string }>;
  ctaLabel: string;
  disclaimer?: string;
}

export interface SoftwareProduct {
  id: string;
  title: string;
  category: string;
  status: SoftwareStatus;
  summary: string;
  capabilities: string[];
  idealFor: string;
  imageUrl: string;
}

export interface CvFormatItem {
  id: string;
  region: string;
  style: string;
  length: string;
  notes: string;
}

export interface ProjectShowcaseItem {
  id: string;
  title: string;
  division: string;
  status: 'Live Platform' | 'Internal Tool' | 'Custom Build Offering';
  summary: string;
  scope: string[];
  imageUrl: string;
}

export interface InsightArticle {
  id: string;
  category: string;
  title: string;
  readTime: string;
  author: string;
  summary: string;
  keyTakeaways: string[];
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const BRAND_TAGLINE =
  'Empowering People. Building Businesses. Delivering Digital Innovation.';

export const BRAND_SUPPORTING_STATEMENT =
  'We combine professional education, innovative software, strategic business solutions, and digital expertise to help individuals and organizations grow, compete, and succeed.';

export const AUTHORSHIP_LINE = 'Mr. Aliyu Gentle Ahmed and his team of Professionals';

export const CORE_DIVISIONS: DivisionMeta[] = [
  {
    id: 'div-academy',
    code: 'A',
    route: 'academy',
    title: 'Pluracore Academy',
    shortTitle: 'Academy',
    headline: 'Practical digital, business, and career readiness training.',
    summary:
      'Structured learning programs covering digital and technology skills, business fundamentals, entrepreneurship, career readiness, CV writing, portfolio creation, interview preparation, and practical workshops.',
    imageUrl: PLURACORE_ASSETS.academyHq,
    highlights: [
      'Digital & technology skill tracks',
      'Business & entrepreneurship foundations',
      'CV, portfolio & interview readiness',
      'Authored by Mr. Aliyu Gentle Ahmed and his team of Professionals',
    ],
    offerings: [
      { title: 'Digital & Technology Skills', description: 'Hands-on training in web fundamentals, programming concepts, productivity tools, AI literacy, and data workflows.' },
      { title: 'Business & Entrepreneurship', description: 'Practical guidance on business planning, administration, customer service, marketing, and e-commerce operations.' },
      { title: 'Career Readiness & Job Prep', description: 'CV/résumé structure, portfolio building, application strategy, and interview communication drills.' },
      { title: 'Workshops & Learning Resources', description: 'Focused practical guides, structured exercises, and live or self-paced study tracks.' },
    ],
    ctaLabel: 'Explore Academy',
    disclaimer:
      'Program availability, formats, and completion certificates are confirmed during enrollment. Pluracore Academy focuses on practical skills training and does not claim third-party academic accreditation unless explicitly stated for a specific program.',
  },
  {
    id: 'div-business-solutions',
    code: 'B',
    route: 'business-solutions',
    title: 'Business Solutions & Consulting',
    shortTitle: 'Business Solutions',
    headline: 'Strategic guidance and operational systems for growing organizations.',
    summary:
      'We help entrepreneurs, startups, SMEs, and established organizations sharpen strategy, document processes, strengthen customer service, automate workflows, and make better-informed decisions.',
    imageUrl: PLURACORE_ASSETS.consultingHq,
    highlights: [
      'Business plans & growth strategy',
      'Operations & workflow optimization',
      'Customer experience & CRM consulting',
      'Market research & strategic planning',
    ],
    offerings: [
      { title: 'Business Growth Strategy & Planning', description: 'Business models, growth roadmaps, operational plans, and startup launch frameworks tailored to your market.' },
      { title: 'Process Optimization & Automation', description: 'SOP documentation, bottleneck reviews, administrative structuring, and digital workflow streamlining.' },
      { title: 'Customer Service & CX Systems', description: 'Support workflows, escalation playbooks, response templates, and CRM organization for responsive teams.' },
      { title: 'Market Research & Decision Support', description: 'Structured research briefs, competitor scans, performance reviews, and executive reporting.' },
    ],
    ctaLabel: 'Explore Consulting',
  },
  {
    id: 'div-software',
    code: 'C',
    route: 'software',
    title: 'Software Development & Digital Products',
    shortTitle: 'Software & Products',
    headline: 'Purpose-built business software and digital tools.',
    summary:
      'We design and build practical web-based software for operations, customer service, bookings, reporting, and workflow automation. Every product clearly states its current development status.',
    imageUrl: PLURACORE_ASSETS.softwareHq,
    highlights: [
      'Customer service & ticket systems',
      'CRM & business management software',
      'Workflow automation & internal tools',
      'Analytics dashboards & web apps',
    ],
    offerings: [
      { title: 'Custom Business Software', description: 'Tailored internal tools, portals, and workflow systems scoped around how your organization actually operates.' },
      { title: 'Customer Support & CRM Tools', description: 'Structured enquiry queues, client tracking, response scripts, and escalation monitoring.' },
      { title: 'Booking & Operations Platforms', description: 'Appointment scheduling, task tracking, documentation generators, and service checklists.' },
      { title: 'Reporting & Analytics Interfaces', description: 'Clean dashboards and spreadsheet-to-web tools that turn raw operational records into clear summaries.' },
    ],
    ctaLabel: 'View Software Catalog',
    disclaimer:
      'Each software item on this page is explicitly tagged as Developed, In Development, or Available on Request to reflect its real availability.',
  },
  {
    id: 'div-web-dev',
    code: 'D',
    route: 'web-development',
    title: 'Website Design & Development',
    shortTitle: 'Website Development',
    headline: 'Fast, responsive, and accessible websites built for credibility.',
    summary:
      'We design, build, redesign, and maintain corporate sites, e-commerce storefronts, portfolios, academy platforms, landing pages, and custom web application interfaces with SEO and security fundamentals.',
    imageUrl: PLURACORE_ASSETS.webStudio,
    highlights: [
      'Business, corporate & portfolio sites',
      'E-commerce & academy platforms',
      'Redesign, speed & maintenance',
      'Responsive, accessible & SEO-ready',
    ],
    offerings: [
      { title: 'Business & Corporate Websites', description: 'Clear brand architecture, service pages, enquiry workflows, and mobile-first responsive layouts.' },
      { title: 'E-Commerce & Booking Sites', description: 'Structured catalogs, checkout flows, payment gateway integration, and order notification paths.' },
      { title: 'Portfolios, Academies & Landing Pages', description: 'Focused pages engineered for clarity, fast load performance, and direct enquiry conversion.' },
      { title: 'Redesign, Maintenance & Optimization', description: 'Refreshing dated sites, improving accessibility, technical SEO structure, performance, and security hygiene.' },
    ],
    ctaLabel: 'Explore Web Development',
    disclaimer:
      'Website design and development projects are delivered as standalone engineering engagements. Client-owned domain names and third-party hosting accounts are configured directly with the client’s chosen provider.',
  },
  {
    id: 'div-cv',
    code: 'E',
    route: 'cv-services',
    title: 'CV, Résumé & Portfolio Services',
    shortTitle: 'CV & Portfolio',
    headline: 'Clear, role-targeted career documents built for local and international employers.',
    summary:
      'Structured CVs, résumés, cover letters, LinkedIn optimization, executive bios, and online portfolio layouts aligned to industry norms across the US, UK, Canada, Australia, Nigeria, Kuwait, and other markets.',
    imageUrl: PLURACORE_ASSETS.careerHq,
    highlights: [
      'ATS-friendly, executive & academic CVs',
      'US, UK, Canada, Australia, Nigeria & Kuwait formats',
      'Cover letters & LinkedIn optimization',
      'Online portfolios & career bios',
    ],
    offerings: [
      { title: 'Targeted CV & Résumé Writing', description: 'ATS-friendly, modern corporate, academic, executive, technical/IT, healthcare/nursing, graduate, and federal-style layouts.' },
      { title: 'International Format Alignment', description: 'Document length, headings, date style, and personal-detail conventions tailored to your target country and employer.' },
      { title: 'Cover Letters & LinkedIn Profiles', description: 'Consistent positioning across applications, recruiter-ready summaries, and clear achievement framing.' },
      { title: 'Digital Portfolios & Career Bios', description: 'Curated project presentations, GitHub/case-study organization, and short professional biographies.' },
    ],
    ctaLabel: 'Explore CV Services',
    disclaimer:
      'CV and résumé formats vary by country, industry, and individual employer. Professional writing and formatting services improve presentation and clarity, but do not guarantee interviews or employment.',
  },
  {
    id: 'div-interview',
    code: 'F',
    route: 'interview-training',
    title: 'Interview Training & Career Preparation',
    shortTitle: 'Interview Training',
    headline: 'Structured preparation so you communicate with clarity under pressure.',
    summary:
      'Practical mock interviews, behavioral and competency drills, technical and video interview readiness, model answer frameworks, and job application strategy for graduates through senior professionals.',
    imageUrl: PLURACORE_ASSETS.careerHq,
    highlights: [
      'Live mock interviews & feedback',
      'HR, competency, behavioral & technical prep',
      'Video interview & presentation coaching',
      'Industry-specific question banks',
    ],
    offerings: [
      { title: 'Mock Interviews & Honest Critique', description: 'Simulated interviews tailored to the role description with actionable feedback on structure, pacing, and clarity.' },
      { title: 'Competency, Behavioral & HR Prep', description: 'STAR-method storytelling, common question breakdowns, and authentic model answer frameworks.' },
      { title: 'Technical & Video Interview Readiness', description: 'Camera framing, remote communication cues, whiteboarding habits, and concise technical explanation.' },
      { title: 'Job Application Strategy', description: 'Targeting the right roles, customizing submissions, follow-up etiquette, and negotiating next steps professionally.' },
    ],
    ctaLabel: 'Book Preparation',
    disclaimer:
      'Coaching improves readiness and communication confidence; hiring outcomes depend on each employer’s evaluation and market conditions.',
  },
  {
    id: 'div-analytics',
    code: 'G',
    route: 'business-analytics',
    title: 'Business Analytics & Data Intelligence',
    shortTitle: 'Business Analytics',
    headline: 'Clear operational visibility instead of guesswork.',
    summary:
      'Practical dashboards, sales and revenue analysis, customer satisfaction tracking, KPI monitoring, forecasting support, and spreadsheet automation that help leaders act on facts.',
    imageUrl: PLURACORE_ASSETS.softwareHq,
    highlights: [
      'Performance & KPI dashboards',
      'Sales, revenue & operational reporting',
      'Customer behavior & satisfaction analysis',
      'Spreadsheet & reporting automation',
    ],
    offerings: [
      { title: 'Dashboards & KPI Monitoring', description: 'Structured monthly and weekly views tracking revenue, conversion, delivery turnaround, and team workloads.' },
      { title: 'Sales & Customer Analytics', description: 'Product mix performance, repeat customer trends, enquiry sources, and satisfaction summaries.' },
      { title: 'Forecasting & Management Reports', description: 'Plain-language executive summaries pairing clean charts with concrete operational recommendations.' },
      { title: 'Spreadsheet & Workflow Automation', description: 'Cleaning messy files, automating recurring summaries, and building repeatable reporting templates.' },
    ],
    ctaLabel: 'Explore Analytics',
  },
];

export const SOFTWARE_PRODUCTS: SoftwareProduct[] = [
  {
    id: 'sw-service-suite',
    title: 'Pluracore Service Operations Workbench',
    category: 'Internal Operations & Customer Service',
    status: 'developed',
    summary:
      'Built directly inside the Pluracore Staff and Management portals to generate customer service SLA templates, business documents, checklists, calculators, and structured summaries.',
    capabilities: [
      'Customer service ticket & SLA response builders',
      'Business documentation & proposal checklists',
      'Copy, PDF export, and WhatsApp share workflows',
      'Role-gated access for management and approved staff',
    ],
    idealFor: 'Pluracore internal teams and clients requesting custom service-desk workbenches.',
    imageUrl: PLURACORE_ASSETS.softwareHq,
  },
  {
    id: 'sw-academy-portal',
    title: 'Pluracore Academy & Learning Portal',
    category: 'Education & Training Platforms',
    status: 'developed',
    summary:
      'Role-separated Student, Approved Student, Staff, and Management portals supporting course catalogs, textbook PDFs, assignment tracking, schedules, and library access.',
    capabilities: [
      'Course catalog, enrollment intake & review queues',
      'Digital library & in-app PDF textbook viewer',
      'Class schedule, peer cohort isolation & announcements',
      'Editable certificate and transcript templates',
    ],
    idealFor: 'Training institutes, academies, and corporate learning teams.',
    imageUrl: PLURACORE_ASSETS.academyHq,
  },
  {
    id: 'sw-crm-lite',
    title: 'Client Enquiry, CRM & Follow-Up Desk',
    category: 'Customer Relations & Sales',
    status: 'in_development',
    summary:
      'Dedicated multi-channel client pipeline software expanding Pluracore’s current support ticket and direct email/WhatsApp desk into a standalone configurable CRM.',
    capabilities: [
      'Unified enquiry capture across web, email & WhatsApp',
      'Pipeline stages, reminders & assignment routing',
      'Quote tracking & service delivery handoff',
      'Team activity summaries',
    ],
    idealFor: 'SMEs and service businesses managing recurring client enquiries.',
    imageUrl: PLURACORE_ASSETS.consultingHq,
  },
  {
    id: 'sw-analytics-kit',
    title: 'Executive KPI & Reporting Dashboard Suite',
    category: 'Business Analytics & Reporting',
    status: 'in_development',
    summary:
      'Configurable reporting dashboard templates transforming sales logs, customer feedback sheets, and task trackers into visual leadership reviews.',
    capabilities: [
      'CSV/spreadsheet data ingestion & cleaning workflows',
      'Sales, margin & operational KPI cards',
      'Print-ready monthly executive briefings',
      'Variance highlights and action tracking',
    ],
    idealFor: 'Founders, operations managers, and growing retail or service companies.',
    imageUrl: PLURACORE_ASSETS.softwareHq,
  },
  {
    id: 'sw-booking-system',
    title: 'Appointment & Consultation Booking System',
    category: 'Scheduling & Client Portals',
    status: 'available_on_request',
    summary:
      'Custom web booking platform tailored to consulting practices, clinics, tutors, and service providers needing structured intake, availability slots, and confirmations.',
    capabilities: [
      'Service selection & intake questionnaire',
      'Staff calendar assignment & status updates',
      'Confirmation receipts & reminder messages',
      'Mobile-first client experience',
    ],
    idealFor: 'Service firms, coaches, consultants, and appointment-led businesses.',
    imageUrl: PLURACORE_ASSETS.webStudio,
  },
  {
    id: 'sw-custom-internal',
    title: 'Custom Business Management Software',
    category: 'Bespoke Engineering',
    status: 'available_on_request',
    summary:
      'End-to-end scoping, interface design, and development of custom web applications, inventory trackers, internal approval workflows, and reporting tools.',
    capabilities: [
      'Discovery workshop & technical specification',
      'Role-based access control & audit logs',
      'Responsive web application interface',
      'Handover documentation & team onboarding',
    ],
    idealFor: 'Organizations replacing fragmented spreadsheets with dependable software.',
    imageUrl: PLURACORE_ASSETS.webStudio,
  },
];

export const CV_INTERNATIONAL_FORMATS: CvFormatItem[] = [
  {
    id: 'cv-us',
    region: 'United States',
    style: 'Résumé (ATS-Friendly)',
    length: '1–2 pages',
    notes: 'No photo, date of birth, or marital status. Concise action-verb bullets with clear measurable scope where truthful.',
  },
  {
    id: 'cv-uk',
    region: 'United Kingdom',
    style: 'UK Curriculum Vitae',
    length: '2 pages typical',
    notes: 'No photo or personal status fields. Strong professional profile summary, UK spelling, and reverse-chronological experience.',
  },
  {
    id: 'cv-ca',
    region: 'Canada',
    style: 'Canadian Résumé',
    length: '1–2 pages',
    notes: 'ATS-readable layout without photo or demographic fields. Emphasizes transferable competencies and clean keyword alignment.',
  },
  {
    id: 'cv-au',
    region: 'Australia',
    style: 'Australian CV / Résumé',
    length: '2–3 pages',
    notes: 'No photo required. Highlights career objective, key skills matrix, achievements, and referee availability note.',
  },
  {
    id: 'cv-ng',
    region: 'Nigeria',
    style: 'Corporate / Academic / Public Sector CV',
    length: '2–4 pages',
    notes: 'Tailored by employer type—lean 2-page modern layouts for private/tech firms and structured multi-page CVs for academic/public roles.',
  },
  {
    id: 'cv-kw',
    region: 'Kuwait & Gulf Markets',
    style: 'Regional Corporate CV',
    length: '2–3 pages',
    notes: 'Clear personal contact details, visa/location readiness where appropriate, industry certifications, and language proficiency.',
  },
];

export const CV_SPECIALTY_TYPES: string[] = [
  'ATS-Friendly Modern Corporate',
  'Executive & Senior Leadership',
  'Academic & Research CVs',
  'Technical, IT & Software Roles',
  'Healthcare & Nursing Applications',
  'Graduate & Entry-Level Profiles',
  'Federal-Style Detailed Formats',
  'International Transition Packages',
];

export const SELECTED_PROJECTS: ProjectShowcaseItem[] = [
  {
    id: 'proj-platform',
    title: 'Pluracore Multi-Portal Business & Academy Platform',
    division: 'Software Development & Web Engineering',
    status: 'Live Platform',
    summary:
      'Our own production web application uniting public service pages, role-separated Customer, Student, Staff, and Management portals, integrated PDF viewer, bank transfer verification, and enquiry desk.',
    scope: ['React & TypeScript SPA', 'Firebase Auth & Firestore RBAC', 'In-app PDF & Document Viewer', 'Direct Email & WhatsApp Desk'],
    imageUrl: PLURACORE_ASSETS.webStudio,
  },
  {
    id: 'proj-workbench',
    title: 'Built-In Service Delivery Software Workbench',
    division: 'Business Solutions & Automation',
    status: 'Internal Tool',
    summary:
      'Operational toolkit empowering Pluracore staff and management to run structured checklists, SLA ticket templates, KPI calculations, and client-ready summaries directly inside the browser.',
    scope: ['Interactive Tool Modules', 'PDF & Copy Exports', 'Role-Gated Staff Access', 'Consistent Service Checklists'],
    imageUrl: PLURACORE_ASSETS.softwareHq,
  },
  {
    id: 'proj-your-build',
    title: 'Custom Client Website & Software Commissions',
    division: 'Website Design & Software Development',
    status: 'Custom Build Offering',
    summary:
      'We intentionally showcase only real, verifiable work. Client case studies and screenshots are added here solely with written client permission after project handover.',
    scope: ['Corporate & E-Commerce Builds', 'Web Application Interfaces', 'Analytics Dashboards', 'Accessible Redesigns'],
    imageUrl: PLURACORE_ASSETS.consultingHq,
  },
];

export const INSIGHT_ARTICLES: InsightArticle[] = [
  {
    id: 'ins-cv-markets',
    category: 'Career & CV Strategy',
    title: 'Adapting One Career Story for US, UK, Canada, Nigeria, and Gulf Employers',
    readTime: '6 min read',
    author: AUTHORSHIP_LINE,
    summary:
      'Why sending a single generic CV across different countries weakens response rates—and how layout, length, terminology, and personal-detail conventions shift by market.',
    keyTakeaways: [
      'Match length and personal details to the target country’s hiring expectations.',
      'Use clean section headings so Applicant Tracking Systems parse skills accurately.',
      'Frame genuine responsibilities clearly without inventing metrics.',
    ],
  },
  {
    id: 'ins-sme-systems',
    category: 'Business Operations',
    title: 'Replacing Scattered WhatsApp Notes with Simple Operational Workflows',
    readTime: '5 min read',
    author: AUTHORSHIP_LINE,
    summary:
      'Practical steps for growing SMEs to centralize customer enquiries, assign follow-ups clearly, track payments transparently, and review weekly performance.',
    keyTakeaways: [
      'Document your 5 most frequent client requests before buying software.',
      'Standardize response templates while keeping communication human.',
      'Review enquiry volume, turnaround time, and unresolved items every Friday.',
    ],
  },
  {
    id: 'ins-interview-star',
    category: 'Interview Preparation',
    title: 'Structuring Clear, Honest Answers in Competency and Video Interviews',
    readTime: '5 min read',
    author: AUTHORSHIP_LINE,
    summary:
      'How to organize your examples around Situation, Task, Action, and Result while maintaining calm pacing, direct eye contact on camera, and concise closings.',
    keyTakeaways: [
      'Keep each story focused on what you personally contributed.',
      'Test audio, framing, and lighting 24 hours before any video interview.',
      'Prepare two thoughtful questions about the team’s priorities.',
    ],
  },
  {
    id: 'ins-analytics-basics',
    category: 'Business Analytics',
    title: 'Five Operational Metrics Every Small Business Should Track Monthly',
    readTime: '7 min read',
    author: AUTHORSHIP_LINE,
    summary:
      'Start with disciplined spreadsheet habits before investing in complex platforms: enquiry-to-sale conversion, repeat clients, revenue by service line, turnaround time, and cash collection lag.',
    keyTakeaways: [
      'Consistent clean data entry beats complex unused dashboards.',
      'Track one owner per KPI so numbers lead to action.',
      'Compare month-over-month trends rather than reacting to single-week spikes.',
    ],
  },
];

export const HOME_FAQS: FaqItem[] = [
  {
    id: 'faq-1',
    question: 'What does Pluracore Business Solutions do?',
    answer:
      'Pluracore Business Solutions brings together seven core divisions: Pluracore Academy, Business Solutions & Consulting, Software Development & Digital Products, Website Design & Development, CV/Résumé & Portfolio Services, Interview Training & Career Preparation, and Business Analytics & Data Intelligence.',
  },
  {
    id: 'faq-2',
    question: 'Do you still design and develop websites?',
    answer:
      'Yes. We design, build, redesign, and maintain business, corporate, e-commerce, portfolio, academy, and web application websites. Note that we no longer operate a domain registration, domain reseller, or domain hosting business—websites are delivered directly and connected to the client’s chosen domain/hosting provider.',
  },
  {
    id: 'faq-3',
    question: 'How are software products categorized on your website?',
    answer:
      'We label every software product transparently as Developed (built and live), In Development (actively being built), or Available on Request (custom-scoped for your organization).',
  },
  {
    id: 'faq-4',
    question: 'Who creates the learning materials at Pluracore Academy?',
    answer:
      'Courses, structured textbooks, and learning resources are developed by Mr. Aliyu Gentle Ahmed and his team of Professionals at Pluracore Business Solutions. Specific course schedules and formats are confirmed during enrollment.',
  },
  {
    id: 'faq-5',
    question: 'Do your CV and interview services guarantee a job?',
    answer:
      'No. Formats and hiring criteria vary across countries and employers. Our CV, résumé, portfolio, and interview services strengthen the clarity, structure, and presentation of your genuine experience, but final hiring decisions rest solely with employers.',
  },
  {
    id: 'faq-6',
    question: 'How do I start a project or book a consultation?',
    answer:
      'Use the enquiry form on our homepage or Contact page, message us directly on WhatsApp (+2348136821445), or email Pluracorebusinesssolutions@gmail.com. Every enquiry is logged in our Management Desk for timely review.',
  },
];

export const PRIVACY_POLICY_SECTIONS = [
  {
    title: '1. Information We Collect',
    body: 'When you create an account, submit an enquiry, request a consultation, enroll in Pluracore Academy, or purchase a service or digital product, we may collect your name, email address, phone/WhatsApp number, country, project or enrollment details, and payment verification references you voluntarily provide.',
  },
  {
    title: '2. How We Use Information',
    body: 'We use collected information to deliver requested services, review academy enrollments, verify payments, respond to enquiries, maintain platform security, and share service-related updates. We do not sell your personal information to third parties.',
  },
  {
    title: '3. Authentication & Data Storage',
    body: 'User accounts and platform records are secured using Firebase Authentication and Cloud Firestore with role-based access rules. Optional payment gateway checkout is processed directly by configured payment providers; Pluracore does not store full payment card numbers on its servers.',
  },
  {
    title: '4. Your Rights & Contact',
    body: 'You may request access, correction, or deletion of your personal records by emailing Pluracorebusinesssolutions@gmail.com or contacting our support desk via WhatsApp (+2348136821445).',
  },
];

export const TERMS_OF_SERVICE_SECTIONS = [
  {
    title: '1. Scope of Services',
    body: 'Pluracore Business Solutions provides professional training, business consulting, software development, website design and development, CV/résumé and portfolio services, interview preparation, and business analytics services. Specific deliverables, timelines, and fees are confirmed in writing per project or enrollment.',
  },
  {
    title: '2. Honest Representation & Career Services',
    body: 'CV/résumé writing, portfolio development, and interview preparation services are tailored to information you provide and target market conventions. They do not guarantee interviews, employment, admissions, or visa outcomes. Clients are responsible for ensuring all facts submitted in their career documents are accurate.',
  },
  {
    title: '3. Academy Courses & Resources',
    body: 'Course content and training manuals authored by Mr. Aliyu Gentle Ahmed and his team of Professionals are provided for personal educational use. Redistribution or commercial resale without written permission is prohibited. Third-party accreditation is not implied unless expressly documented.',
  },
  {
    title: '4. Payments & Third-Party Services',
    body: 'Online payments or direct bank transfers are verified before project delivery or academy enrollment approval. Any third-party software, cloud hosting, or domain services required for a client’s independent website project are procured and owned directly by the client unless separately agreed in writing.',
  },
];
