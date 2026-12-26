import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  Calculator,
  Check,
  Copy,
  FileDown,
  FileText,
  Globe,
  GraduationCap,
  Headphones,
  Lock,
  Mail,
  MessageSquare,
  Palette,
  PenTool,
  Send,
  TrendingUp,
} from 'lucide-react';
import jsPDF from 'jspdf';
import { doc, setDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { Modal } from './BrandUI';
import { buildWhatsAppLink, formatCurrency } from '../lib/format';
import { resolveBookAuthor, resolveLeadInstructor } from '../lib/pdfGenerator';
import { ServiceItem } from '../types/pluracore';

export type AutomationToolKind =
  | 'customer_service'
  | 'company_reg'
  | 'business_doc'
  | 'dns_setup'
  | 'web_scope'
  | 'marketing_roi'
  | 'brand_brief'
  | 'copywriting'
  | 'data_analysis'
  | 'ecommerce'
  | 'comm_clarity'
  | 'career_study';

export function resolveToolKind(service: Pick<ServiceItem, 'id' | 'category' | 'title'>): AutomationToolKind {
  switch (service.id) {
    case 'srv-cs-outsource':
      return 'customer_service';
    case 'srv-company-reg':
      return 'company_reg';
    case 'srv-biz-docs':
    case 'srv-admin-assist':
    case 'srv-clerical':
    case 'srv-va':
    case 'srv-consulting':
    case 'srv-biz-dev':
    case 'srv-ops-mgmt':
    case 'srv-hr-admin':
      return 'business_doc';
    case 'srv-domain-setup':
      return 'dns_setup';
    case 'srv-web-dev':
    case 'srv-web-mgmt':
    case 'srv-digital-biz':
      return 'web_scope';
    case 'srv-digital-mkt':
    case 'srv-social-mgmt':
      return 'marketing_roi';
    case 'srv-graphic-design':
      return 'brand_brief';
    case 'srv-copywriting':
      return 'copywriting';
    case 'srv-data-analysis':
      return 'data_analysis';
    case 'srv-ecommerce':
      return 'ecommerce';
    case 'srv-eng-lang':
    case 'srv-eng-comm':
    case 'srv-prof-comm':
      return 'comm_clarity';
    case 'srv-digital-skills':
    case 'srv-online-tutoring':
    case 'srv-prof-dev':
      return 'career_study';
    default: {
      const hay = `${service.title} ${service.category}`.toLowerCase();
      if (hay.includes('customer') || hay.includes('support')) return 'customer_service';
      if (hay.includes('registration') || hay.includes('cac')) return 'company_reg';
      if (hay.includes('domain') || hay.includes('dns')) return 'dns_setup';
      if (hay.includes('web') || hay.includes('site')) return 'web_scope';
      if (hay.includes('market') || hay.includes('social')) return 'marketing_roi';
      if (hay.includes('design') || hay.includes('brand')) return 'brand_brief';
      if (hay.includes('copy') || hay.includes('write')) return 'copywriting';
      if (hay.includes('data') || hay.includes('analy')) return 'data_analysis';
      if (hay.includes('commerce') || hay.includes('store')) return 'ecommerce';
      if (hay.includes('english') || hay.includes('comm')) return 'comm_clarity';
      if (hay.includes('train') || hay.includes('tutor') || hay.includes('career') || service.category === 'Educational Services') {
        return 'career_study';
      }
      return 'business_doc';
    }
  }
}

export function getToolMeta(kind: AutomationToolKind): {
  label: string;
  shortDesc: string;
  icon: React.ComponentType<{ className?: string }>;
} {
  switch (kind) {
    case 'customer_service':
      return { label: 'Customer Service Ticket & SLA Tool', shortDesc: 'Auto-generate SLA targets, empathy replies & helpdesk tickets.', icon: Headphones };
    case 'company_reg':
      return { label: 'Company Registration Wizard', shortDesc: 'CAC filing checklist, name review & statutory fee guide.', icon: Building2 };
    case 'business_doc':
      return { label: 'Business Docs & SOP Builder', shortDesc: 'Generate letters, NDAs, proposals, HR packs & SOP checklists.', icon: Briefcase };
    case 'dns_setup':
      return { label: 'DNS & Domain Setup Generator', shortDesc: 'Instant A, CNAME, MX, SPF/TXT & nameserver records.', icon: Globe };
    case 'web_scope':
      return { label: 'Website Scope & Launch QA Tool', shortDesc: 'Sitemap, features checklist, timeline & estimate builder.', icon: FileText };
    case 'marketing_roi':
      return { label: 'Campaign ROI & 7-Day Calendar', shortDesc: 'ROI estimator plus structured weekly social content plan.', icon: TrendingUp };
    case 'brand_brief':
      return { label: 'Brand Identity Brief Generator', shortDesc: 'Color palette, asset dimensions & creative direction spec.', icon: Palette };
    case 'copywriting':
      return { label: 'Sales Copy & Email Builder', shortDesc: 'Headlines, PAS sales pitch, benefits & follow-up email.', icon: PenTool };
    case 'data_analysis':
      return { label: 'Live Data & CSV Metrics Analyzer', shortDesc: 'Compute sum, mean, median, growth %, min/max & bar chart.', icon: BarChart3 };
    case 'ecommerce':
      return { label: 'E-Commerce Margin Calculator', shortDesc: 'Unit profit, break-even, monthly projections & fulfillment list.', icon: Calculator };
    case 'comm_clarity':
      return { label: 'Writing Clarity & Email Checker', shortDesc: 'Word count, filler detector & polished executive email draft.', icon: Mail };
    case 'career_study':
      return { label: 'Study Plan & Career Roadmap Tool', shortDesc: 'Week-by-week schedule, CV summary & 90-day roadmap.', icon: GraduationCap };
  }
}

function defaultDocTypeForService(id: string): string {
  switch (id) {
    case 'srv-hr-admin':
      return 'HR Offer Letter & Onboarding Pack';
    case 'srv-admin-assist':
      return 'Executive Admin Daily Checklist';
    case 'srv-clerical':
      return 'Clerical Filing & Record Control Log';
    case 'srv-va':
      return 'Virtual Assistant Weekly Report & Tasks';
    case 'srv-consulting':
      return 'Business Diagnostic & Advisory Brief';
    case 'srv-biz-dev':
      return 'B2B Partnership & Growth Pitch';
    case 'srv-ops-mgmt':
      return 'Operations SOP & RACI Matrix';
    default:
      return 'Non-Disclosure Agreement (NDA) Summary';
  }
}

const FILLER_WORDS = ['just', 'very', 'really', 'basically', 'actually', 'literally', 'hopefully', 'kind of', 'sort of', 'maybe', 'sorry to bother', 'asap'];

interface Props {
  open: boolean;
  service: ServiceItem | null;
  onClose: () => void;
}

export const ServiceAutomationModal: React.FC<Props> = ({ open, service, onClose }) => {
  const { settings, profile, isApprovedStaff, openAuthModal, navigate, notify } = usePlatform();
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Common sender contact (for saving to Pluracore Desk)
  const [contactName, setContactName] = useState(profile?.fullName || '');
  const [contactEmail, setContactEmail] = useState(profile?.email || '');

  // 1. Customer Service state
  const [cs, setCs] = useState({
    customerName: '',
    channel: 'WhatsApp',
    category: 'Order / Billing Issue',
    priority: 'High' as 'Critical' | 'High' | 'Normal' | 'Low',
    issueSummary: '',
    resolutionStep: 'We are reviewing your record immediately and will confirm completion within the SLA window.',
  });

  // 2. Company Registration state
  const [reg, setReg] = useState({
    entityType: 'Private Company Limited by Shares (Ltd / RC)',
    name1: '',
    name2: '',
    state: 'Lagos / FCT Abuja',
    directors: '2',
    businessObjective: 'Digital services, consulting, commerce, and general contracts.',
  });

  // 3. Business Document / SOP / Admin / HR / Consulting state
  const [docForm, setDocForm] = useState({
    docType: 'Non-Disclosure Agreement (NDA) Summary',
    orgName: 'Pluracore Client Enterprise',
    recipientName: '',
    roleOrScope: 'Professional Operations & Advisory Support',
    feeOrSalary: '₦150,000',
    notes: 'Deliverables reviewed weekly every Friday with executive sign-off.',
  });

  // 4. DNS Setup state
  const [dns, setDns] = useState({
    domain: 'yourbusiness.com.ng',
    serverIp: '102.212.244.10',
    mailProvider: 'Google Workspace',
    webHost: 'Pluracore Cloud Hosting',
  });

  // 5. Website Scope state
  const [web, setWeb] = useState({
    projectType: 'Corporate Business Website',
    brandName: '',
    pages: ['Home', 'About', 'Services', 'Contact', 'FAQ'],
    features: ['SSL Security', 'SEO Setup', 'WhatsApp Integration', 'Mobile Responsive'],
    targetWeeks: '3',
  });

  // 6. Marketing ROI & Calendar state
  const [mkt, setMkt] = useState({
    brandName: '',
    platform: 'Instagram & LinkedIn',
    audience: 'SME owners & professionals',
    budget: '100000',
    cpc: '250',
    conversionRate: '3',
    avgSale: '45000',
  });

  // 7. Brand Brief state
  const [brand, setBrand] = useState({
    brandName: '',
    industry: 'Corporate & Digital Services',
    styleTone: 'Royal Corporate & Clean Minimal',
    primaryColor: '#4C1D95',
    accentColor: '#C9A24B',
    deliverables: ['Logo Suite', 'Social Media Kit', 'Business Card', 'Letterhead'],
  });

  // 8. Copywriting state
  const [copyForm, setCopyForm] = useState({
    productName: '',
    audience: 'Entrepreneurs and busy professionals',
    painPoint: 'slow operations and missed online customers',
    benefit: 'streamlined workflows and measurable growth in 30 days',
    price: '₦45,000',
    tone: 'Executive & Persuasive',
  });

  // 9. Data Analysis state
  const [dataInput, setDataInput] = useState('Jan: 120000\nFeb: 145000\nMar: 138000\nApr: 172000\nMay: 196000\nJun: 224000');

  // 10. E-commerce Margin state
  const [ecom, setEcom] = useState({
    productName: 'Signature Product Pack',
    sellingPrice: '25000',
    unitCost: '9500',
    shippingCost: '2500',
    adCostPerOrder: '3000',
    paymentFeePct: '1.5',
    monthlyUnits: '120',
  });

  // 11. Communication Clarity state
  const [comm, setComm] = useState({
    mode: 'Clarity Checker' as 'Clarity Checker' | 'Executive Email Builder',
    draftText: 'Hello team, I just wanted to basically follow up really quickly on the proposal. Hopefully we can finalize everything very soon asap.',
    emailPurpose: 'Follow-Up on Proposal',
    recipient: 'Client Name',
    keyPoint: 'reviewing the attached scope and confirming kick-off date',
  });

  // 12. Career / Study Plan state
  const [career, setCareer] = useState({
    mode: 'Study Plan' as 'Study Plan' | 'CV & 90-Day Roadmap',
    targetRole: 'Digital Business Specialist',
    skillLevel: 'Beginner',
    hoursPerWeek: '8',
    weeks: '6',
    strengths: 'communication, problem solving, Microsoft Office, online research',
    goalOutcome: 'Launch a remote career or serve corporate clients confidently.',
  });

  // Sync docType when opening a different business service
  React.useEffect(() => {
    if (service) {
      setDocForm((prev) => ({ ...prev, docType: defaultDocTypeForService(service.id) }));
      if (profile?.fullName && !contactName) setContactName(profile.fullName);
      if (profile?.email && !contactEmail) setContactEmail(profile.email);
    }
  }, [service, profile, contactName, contactEmail]);

  const kind = useMemo<AutomationToolKind>(
    () => (service ? resolveToolKind(service) : 'customer_service'),
    [service]
  );
  const meta = getToolMeta(kind);
  const Icon = meta.icon;

  // Data Analysis calculations
  const dataStats = useMemo(() => {
    const rawLines = dataInput
      .split(/\n|;/)
      .map((l) => l.trim())
      .filter(Boolean);
    const points: { label: string; value: number }[] = [];
    rawLines.forEach((line, idx) => {
      if (line.includes(':')) {
        const [lbl, valStr] = line.split(':');
        const num = Number(valStr.replace(/[^0-9.-]/g, ''));
        if (Number.isFinite(num)) points.push({ label: lbl.trim() || `#${idx + 1}`, value: num });
      } else {
        line.split(',').forEach((part, pIdx) => {
          const num = Number(part.replace(/[^0-9.-]/g, ''));
          if (part.trim() !== '' && Number.isFinite(num)) {
            points.push({ label: rawLines.length === 1 ? `V${pIdx + 1}` : line.slice(0, 10), value: num });
          }
        });
      }
    });
    if (points.length === 0) return null;
    const vals = points.map((p) => p.value);
    const sorted = [...vals].sort((a, b) => a - b);
    const sum = vals.reduce((a, b) => a + b, 0);
    const mean = sum / vals.length;
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const growthPct = vals.length >= 2 && vals[0] !== 0 ? ((vals[vals.length - 1] - vals[0]) / Math.abs(vals[0])) * 100 : 0;
    return { points, count: vals.length, sum, mean, median, min, max, range: max - min, growthPct };
  }, [dataInput]);

  // Communication Clarity metrics
  const clarityStats = useMemo(() => {
    const text = comm.draftText.trim();
    const words = text ? text.split(/\s+/).length : 0;
    const sentences = text ? text.split(/[.!?]+/).filter((s) => s.trim()).length || 1 : 0;
    const avgLen = sentences ? Math.round(words / sentences) : 0;
    const lower = text.toLowerCase();
    const foundFillers = FILLER_WORDS.filter((fw) => lower.includes(fw));
    const readingSec = Math.max(5, Math.round((words / 200) * 60));
    const score = Math.max(40, Math.min(100, 100 - foundFillers.length * 7 - Math.max(0, avgLen - 18) * 2));
    return { words, sentences, avgLen, foundFillers, readingSec, score };
  }, [comm.draftText]);

  // Build deterministic formatted output text for EVERY tool
  const generatedOutput = useMemo(() => {
    const today = new Date().toLocaleDateString('en-NG', { year: 'numeric', month: 'long', day: 'numeric' });
    const svcTitle = service?.title || meta.label;
    const author = resolveBookAuthor(settings);
    const instructor = resolveLeadInstructor(settings);

    if (kind === 'customer_service') {
      const sla =
        cs.priority === 'Critical'
          ? { firstResponse: '15 Minutes', resolution: '2 Hours' }
          : cs.priority === 'High'
            ? { firstResponse: '1 Hour', resolution: '6 Hours' }
            : cs.priority === 'Normal'
              ? { firstResponse: '4 Hours', resolution: '24 Hours' }
              : { firstResponse: '8 Hours', resolution: '48 Hours' };
      const cName = cs.customerName.trim() || 'Valued Customer';
      return [
        `PLURACORE CUSTOMER SERVICE AUTOMATION PACK`,
        `Date: ${today}  |  Channel: ${cs.channel}  |  Priority: ${cs.priority}`,
        `Category: ${cs.category}`,
        `SLA Target — First Response: ${sla.firstResponse}  |  Resolution Window: ${sla.resolution}`,
        ``,
        `--- ACKNOWLEDGEMENT & EMPATHY SCRIPT ---`,
        `Hello ${cName},`,
        `Thank you for reaching out to us via ${cs.channel}. I sincerely apologize for the inconvenience regarding ${cs.issueSummary.trim() || 'your recent request'}.`,
        `Your ticket has been logged under Priority "${cs.priority}". ${cs.resolutionStep}`,
        `We guarantee an update within ${sla.firstResponse} and full resolution within ${sla.resolution}.`,
        ``,
        `--- DE-ESCALATION & RESOLUTION FOLLOW-UP ---`,
        `Hello ${cName},`,
        `I am pleased to confirm that your ${cs.category.toLowerCase()} has been handled and verified. Please let us know if everything now meets your expectation.`,
        `Warm regards,`,
        `Customer Success Desk — ${settings.companyName}`,
        `Support: ${settings.officialEmail} | WhatsApp: ${settings.whatsappNumber}`,
      ].join('\n');
    }

    if (kind === 'company_reg') {
      const estFee = reg.entityType.includes('Business Name')
        ? '₦35,000 – ₦55,000'
        : reg.entityType.includes('NGO')
          ? '₦120,000 – ₦180,000'
          : '₦65,000 – ₦110,000';
      return [
        `COMPANY REGISTRATION READINESS BRIEF`,
        `Date: ${today}  |  Entity Type: ${reg.entityType}`,
        `Proposed Name #1: ${reg.name1 || '[Enter preferred name]'}`,
        `Proposed Name #2: ${reg.name2 || '[Enter backup name]'}`,
        `Jurisdiction / State: ${reg.state}  |  Directors / Trustees: ${reg.directors}`,
        `Principal Objective: ${reg.businessObjective}`,
        `Estimated Turnaround: 5 – 14 Working Days  |  Indicative Fee Band: ${estFee}`,
        ``,
        `REQUIRED FILING CHECKLIST:`,
        `[ ] 2 unique proposed business/company names checked for availability`,
        `[ ] Valid government ID (NIN / Passport / Driver's Licence) for all directors/trustees`,
        `[ ] Passport photographs & digital signatures on plain white background`,
        `[ ] Registered office address, official email & phone number`,
        `[ ] Nature of business / Articles & Memorandum objective statement`,
        `[ ] TIN registration & Corporate bank account onboarding checklist`,
        ``,
        `Prepared via ${svcTitle} — ${settings.companyName}`,
      ].join('\n');
    }

    if (kind === 'business_doc') {
      return [
        `${docForm.docType.toUpperCase()}`,
        `Prepared By: ${settings.companyName}  |  Date: ${today}`,
        `Organization: ${docForm.orgName}`,
        `Recipient / Client: ${docForm.recipientName || '[Recipient Name]'}`,
        `Scope / Position: ${docForm.roleOrScope}`,
        `Commercial Terms / Value: ${docForm.feeOrSalary}`,
        ``,
        `KEY CLAUSES & ACTION CHECKLIST:`,
        `1. Purpose & Confidentiality: Both parties agree to uphold strict confidentiality regarding shared business assets, records, and client data.`,
        `2. Core Deliverables: Execution covers ${docForm.roleOrScope} according to agreed timelines and quality assurance benchmarks.`,
        `3. Communication & Reporting: ${docForm.notes}`,
        `4. Review & Sign-Off: Milestones are formally reviewed and approved by authorized representatives prior to closing.`,
        `5. Governing Desk: Coordinated via ${settings.officialEmail} | ${settings.whatsappNumber}`,
        ``,
        `Authorized Signatory: ${instructor}   |   Author: ${author}`,
      ].join('\n');
    }

    if (kind === 'dns_setup') {
      const cleanDom = dns.domain.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').trim() || 'yourbusiness.com.ng';
      const mxBlock =
        dns.mailProvider === 'Google Workspace'
          ? `MX   @    1   ASPMX.L.GOOGLE.COM\nMX   @    5   ALT1.ASPMX.L.GOOGLE.COM\nTXT  @    v=spf1 include:_spf.google.com ~all`
          : dns.mailProvider === 'Microsoft 365'
            ? `MX   @    0   ${cleanDom.replace(/\./g, '-')}.mail.protection.outlook.com\nTXT  @    v=spf1 include:spf.protection.outlook.com -all`
            : dns.mailProvider === 'Zoho Mail'
              ? `MX   @    10  mx.zoho.com\nMX   @    20  mx2.zoho.com\nTXT  @    v=spf1 include:zoho.com ~all`
              : `MX   @    10  mail.${cleanDom}\nTXT  @    v=spf1 a mx ~all`;
      return [
        `DOMAIN DNS & NAMESERVER CONFIGURATION PACK`,
        `Domain: ${cleanDom}  |  Hosting: ${dns.webHost}  |  Mail: ${dns.mailProvider}`,
        ``,
        `NAMESERVERS:`,
        `NS1: ns1.pluracore-dns.net`,
        `NS2: ns2.pluracore-dns.net`,
        ``,
        `DNS ZONE RECORDS:`,
        `A      @      ${dns.serverIp}          (TTL 3600)`,
        `CNAME  www    ${cleanDom}              (TTL 3600)`,
        mxBlock,
        `TXT    _dmarc v=DMARC1; p=quarantine; rua=mailto:admin@${cleanDom}`,
        `TXT    @      pluracore-verify=${cleanDom.replace(/[^a-z0-9]/gi, '').slice(0, 12).toUpperCase()}-2026`,
        ``,
        `PROPAGATION NOTE: DNS updates typically propagate worldwide within 15 minutes to 24 hours.`,
      ].join('\n');
    }

    if (kind === 'web_scope') {
      const wks = Math.max(1, Number(web.targetWeeks) || 3);
      const baseCost =
        web.projectType.includes('E-Commerce')
          ? 280000
          : web.projectType.includes('Portal')
            ? 420000
            : web.projectType.includes('Landing')
              ? 120000
              : 185000;
      const estTotal = baseCost + Math.max(0, web.pages.length - 4) * 20000 + web.features.length * 15000;
      return [
        `WEBSITE SCOPE, SITEMAP & LAUNCH QA BRIEF`,
        `Project: ${web.brandName || 'Client Website'}  |  Type: ${web.projectType}`,
        `Target Delivery: ${wks} Weeks  |  Indicative Estimate: ${formatCurrency(estTotal, 'NGN')}`,
        ``,
        `APPROVED SITEMAP (${web.pages.length} Pages):`,
        web.pages.map((p, i) => `  ${i + 1}. /${p.toLowerCase().replace(/\s+/g, '-')} — ${p} Page`).join('\n'),
        ``,
        `INCLUDED TECHNICAL FEATURES:`,
        web.features.map((f) => `  [x] ${f}`).join('\n'),
        ``,
        `PRE-LAUNCH QA CHECKLIST:`,
        `  [ ] Mobile & tablet layout verified across breakpoints`,
        `  [ ] SSL HTTPS certificate active & forced redirect enabled`,
        `  [ ] Contact form, email routing & WhatsApp links tested`,
        `  [ ] SEO title, meta description & OpenGraph tags configured`,
        `  [ ] Automated backup & admin training completed`,
      ].join('\n');
    }

    if (kind === 'marketing_roi') {
      const budget = Math.max(0, Number(mkt.budget) || 0);
      const cpc = Math.max(1, Number(mkt.cpc) || 250);
      const conv = Math.max(0.1, Number(mkt.conversionRate) || 3) / 100;
      const avgSale = Math.max(0, Number(mkt.avgSale) || 0);
      const clicks = Math.round(budget / cpc);
      const leads = Math.round(clicks * conv);
      const revenue = Math.round(leads * avgSale);
      const roi = budget > 0 ? Math.round(((revenue - budget) / budget) * 100) : 0;
      const b = mkt.brandName || 'Your Brand';
      return [
        `CAMPAIGN ROI PROJECTION & 7-DAY CONTENT CALENDAR`,
        `Brand: ${b}  |  Platform: ${mkt.platform}  |  Audience: ${mkt.audience}`,
        ``,
        `ROI SNAPSHOT:`,
        `  Monthly Budget: ${formatCurrency(budget, 'NGN')}  |  Est. Clicks: ${clicks.toLocaleString()}`,
        `  Est. Conversions (${(conv * 100).toFixed(1)}%): ${leads}  |  Projected Revenue: ${formatCurrency(revenue, 'NGN')}`,
        `  Projected Net ROI: ${roi >= 0 ? `+${roi}%` : `${roi}%`}`,
        ``,
        `7-DAY AUTOMATED CONTENT PLAN:`,
        `  Day 1 (Educational): "3 mistakes ${mkt.audience} make and how ${b} fixes them" [Carousel]`,
        `  Day 2 (Authority): Behind-the-scenes process & turnaround workflow [Short Video]`,
        `  Day 3 (Social Proof): Customer outcome spotlight & key metric [Graphic Card]`,
        `  Day 4 (FAQ / Objection): Answering top pricing & delivery questions [Story / Post]`,
        `  Day 5 (Offer Pitch): Direct CTA to book consultation or order online [Promo Banner]`,
        `  Day 6 (Quick Tip): Actionable checklist followers can save immediately [Infographic]`,
        `  Day 7 (Engagement): Poll or Q&A inviting audience feedback [Interactive Post]`,
      ].join('\n');
    }

    if (kind === 'brand_brief') {
      return [
        `BRAND IDENTITY & GRAPHIC DESIGN BRIEF`,
        `Brand Name: ${brand.brandName || 'Client Brand'}  |  Industry: ${brand.industry}`,
        `Visual Direction: ${brand.styleTone}`,
        `Primary Color: ${brand.primaryColor}   |   Accent Color: ${brand.accentColor}`,
        `Recommended Fonts: Plus Jakarta Sans (Headings) + DM Sans (Body)`,
        ``,
        `REQUESTED DELIVERABLES:`,
        brand.deliverables.map((d) => `  [x] ${d}`).join('\n'),
        ``,
        `EXPORT SPECIFICATION GUIDE:`,
        `  • Logo Suite: SVG vector + Transparent PNG (Light, Dark & Monochrome)`,
        `  • Social Feed Post: 1080 × 1080 px (sRGB PNG)`,
        `  • Story / Reel Cover: 1080 × 1920 px`,
        `  • Print Flyers / Business Cards: 300 DPI CMYK PDF with 3mm bleed`,
      ].join('\n');
    }

    if (kind === 'copywriting') {
      const prod = copyForm.productName || 'Our Solution';
      return [
        `CONVERSION COPYWRITING & SALES EMAIL KIT`,
        `Offer: ${prod}  |  Price: ${copyForm.price}  |  Tone: ${copyForm.tone}`,
        ``,
        `HERO HEADLINE:`,
        `Stop Struggling With ${copyForm.painPoint.charAt(0).toUpperCase() + copyForm.painPoint.slice(1)} — Achieve ${copyForm.benefit.charAt(0).toUpperCase() + copyForm.benefit.slice(1)}.`,
        ``,
        `VALUE PROPOSITION (PAS FRAMEWORK):`,
        `• Problem: ${copyForm.audience} lose valuable time and revenue every week because of ${copyForm.painPoint}.`,
        `• Agitate: Without a dependable system, delays compound, clients drop off, and growth stalls.`,
        `• Solution: ${prod} delivers ${copyForm.benefit} — priced transparently at ${copyForm.price}.`,
        ``,
        `3 CORE BENEFIT BULLETS:`,
        `  1. Fast, structured execution without trial-and-error delays.`,
        `  2. Clear accountability, transparent reporting, and measurable results.`,
        `  3. Ready-to-use systems built specifically for ${copyForm.audience}.`,
        ``,
        `SALES EMAIL TEMPLATE:`,
        `Subject: Ready to achieve ${copyForm.benefit}?`,
        `Hi [First Name],`,
        `Most ${copyForm.audience.toLowerCase()} tell us ${copyForm.painPoint} is their biggest bottleneck. With ${prod} (${copyForm.price}), you get a clear roadmap to ${copyForm.benefit}.`,
        `Reply "YES" or message us on WhatsApp (${settings.whatsappNumber}) to get started today.`,
      ].join('\n');
    }

    if (kind === 'data_analysis') {
      if (!dataStats) return 'Paste valid comma-separated or "Label: Value" numbers to generate your automated metrics report.';
      return [
        `AUTOMATED DATA ANALYSIS REPORT`,
        `Generated: ${today}  |  Data Points Analyzed: ${dataStats.count}`,
        ``,
        `DESCRIPTIVE STATISTICS:`,
        `  • Total / Sum:       ${dataStats.sum.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        `  • Mean (Average):    ${dataStats.mean.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        `  • Median:            ${dataStats.median.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        `  • Minimum Value:     ${dataStats.min.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        `  • Maximum Value:     ${dataStats.max.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        `  • Range (Max-Min):   ${dataStats.range.toLocaleString(undefined, { maximumFractionDigits: 2 })}`,
        `  • Trend (1st→Last):  ${dataStats.growthPct >= 0 ? '+' : ''}${dataStats.growthPct.toFixed(1)}% (${dataStats.growthPct >= 0 ? 'Positive Growth' : 'Decline — Review Needed'})`,
        ``,
        `LINE-BY-LINE VALUES:`,
        dataStats.points.map((p) => `  - ${p.label}: ${p.value.toLocaleString()}`).join('\n'),
      ].join('\n');
    }

    if (kind === 'ecommerce') {
      const price = Math.max(0, Number(ecom.sellingPrice) || 0);
      const cost = Math.max(0, Number(ecom.unitCost) || 0);
      const ship = Math.max(0, Number(ecom.shippingCost) || 0);
      const ad = Math.max(0, Number(ecom.adCostPerOrder) || 0);
      const fee = price * ((Math.max(0, Number(ecom.paymentFeePct) || 0)) / 100);
      const unitProfit = price - cost - ship - ad - fee;
      const marginPct = price > 0 ? (unitProfit / price) * 100 : 0;
      const units = Math.max(0, Number(ecom.monthlyUnits) || 0);
      return [
        `E-COMMERCE PROFIT MARGIN & FULFILLMENT REPORT`,
        `Product: ${ecom.productName}  |  Date: ${today}`,
        ``,
        `UNIT ECONOMICS:`,
        `  Selling Price:        ${formatCurrency(price, 'NGN')}`,
        `  Unit Cost + Shipping: ${formatCurrency(cost + ship, 'NGN')}`,
        `  Ad Cost + Gateway:    ${formatCurrency(Math.round(ad + fee), 'NGN')}`,
        `  NET PROFIT PER UNIT:  ${formatCurrency(Math.round(unitProfit), 'NGN')} (${marginPct.toFixed(1)}% Margin)`,
        ``,
        `MONTHLY PROJECTION (${units} Orders):`,
        `  Gross Revenue:        ${formatCurrency(Math.round(price * units), 'NGN')}`,
        `  Estimated Net Profit: ${formatCurrency(Math.round(unitProfit * units), 'NGN')}`,
        ``,
        `FULFILLMENT & TRUST CHECKLIST:`,
        `  [ ] Clear product photos, specs & return policy displayed`,
        `  [ ] Automated order confirmation & receipt issued on checkout`,
        `  [ ] Courier dispatch tracking sent within 24 hours`,
        `  [ ] Post-delivery review message scheduled 48 hours after arrival`,
      ].join('\n');
    }

    if (kind === 'comm_clarity') {
      if (comm.mode === 'Executive Email Builder') {
        return [
          `Subject: ${comm.emailPurpose} — Action Required`,
          ``,
          `Dear ${comm.recipient},`,
          ``,
          `I hope this message finds you well. I am writing regarding ${comm.keyPoint}.`,
          ``,
          `To ensure timely execution and keep all milestones on track, please review the details and share your confirmation or feedback at your earliest convenience.`,
          ``,
          `Should you have any questions or require adjustments, I am available to clarify via email or phone.`,
          ``,
          `Kind regards,`,
          `${contactName || 'Your Name'}`,
        ].join('\n');
      }
      return [
        `COMMUNICATION CLARITY & TONE AUDIT`,
        `Clarity Score: ${clarityStats.score}/100  |  Words: ${clarityStats.words}  |  Sentences: ${clarityStats.sentences}`,
        `Avg Words/Sentence: ${clarityStats.avgLen}  |  Est. Reading Time: ~${clarityStats.readingSec} sec`,
        `Filler / Weak Words Found: ${clarityStats.foundFillers.length ? clarityStats.foundFillers.join(', ') : 'None — Crisp & Direct!'}`,
        ``,
        `SUGGESTIONS:`,
        clarityStats.foundFillers.length
          ? `• Remove weak qualifiers (${clarityStats.foundFillers.join(', ')}) to sound more confident and executive.`
          : `• Your phrasing is direct and free of common filler words.`,
        clarityStats.avgLen > 20
          ? `• Split long sentences into shorter 12–18 word lines for faster readability.`
          : `• Sentence pacing is clean and easy to scan.`,
        ``,
        `ORIGINAL DRAFT:\n${comm.draftText}`,
      ].join('\n');
    }

    // career_study
    const wks = Math.max(1, Math.min(24, Number(career.weeks) || 6));
    const hrs = Math.max(1, Number(career.hoursPerWeek) || 8);
    if (career.mode === 'CV & 90-Day Roadmap') {
      return [
        `EXECUTIVE CV SUMMARY & 90-DAY CAREER ROADMAP`,
        `Target Role: ${career.targetRole}  |  Level: ${career.skillLevel}`,
        ``,
        `LINKEDIN HEADLINE:`,
        `${career.targetRole} | ${career.strengths.split(',').slice(0, 3).map((s) => s.trim()).join(' · ')}`,
        ``,
        `CV PROFESSIONAL SUMMARY:`,
        `Results-focused ${career.targetRole} skilled in ${career.strengths}. Committed to delivering reliable execution, clear stakeholder communication, and measurable outcomes aligned with: ${career.goalOutcome}`,
        ``,
        `30-60-90 DAY ROADMAP:`,
        `  Days 1–30:  Master core workflows, audit portfolio gaps & publish 2 sample deliverables.`,
        `  Days 31–60: Execute guided practical projects, gather feedback & optimize LinkedIn/CV.`,
        `  Days 61–90: Apply strategically, pitch qualified clients & track weekly conversion metrics.`,
      ].join('\n');
    }
    const planLines = Array.from({ length: wks }, (_, i) => {
      const stage =
        i === 0
          ? 'Foundations, terminology & tool setup'
          : i === wks - 1
            ? 'Capstone deliverable, review & certificate exam prep'
            : `Applied Module ${i + 1}: Guided practice (${hrs} hrs) & portfolio exercise`;
      return `  Week ${i + 1}: ${stage}`;
    }).join('\n');
    return [
      `CUSTOMIZED STUDY & TRAINING PLAN`,
      `Track: ${career.targetRole}  |  Level: ${career.skillLevel}`,
      `Duration: ${wks} Weeks  |  Commitment: ${hrs} Hours/Week (${wks * hrs} Total Hours)`,
      `Target Outcome: ${career.goalOutcome}`,
      ``,
      `WEEK-BY-WEEK SCHEDULE:`,
      planLines,
    ].join('\n');
  }, [kind, service, meta.label, settings, cs, reg, docForm, dns, web, mkt, brand, copyForm, dataStats, ecom, comm, clarityStats, career, contactName]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generatedOutput);
      setCopied(true);
      notify('Generated output copied to clipboard.', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      notify('Could not copy automatically. Select the text below to copy.', 'error');
    }
  };

  const handleDownloadPdf = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const w = doc.internal.pageSize.getWidth();
    doc.setFillColor(76, 29, 149);
    doc.rect(0, 0, w, 28, 'F');
    doc.setFillColor(201, 162, 75);
    doc.rect(0, 28, w, 1.8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text(settings.companyName, 14, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(`${service?.title || meta.label} — Automated Execution Output`, 14, 20);

    doc.setTextColor(30, 30, 40);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.8);
    const lines = doc.splitTextToSize(generatedOutput, w - 28);
    let y = 38;
    lines.forEach((line: string) => {
      if (y > 276) {
        doc.addPage();
        y = 18;
      }
      doc.text(line, 14, y);
      y += 4.6;
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(110, 110, 125);
    doc.text(
      `Author: ${resolveBookAuthor(settings)}  ·  Lead Instructor: ${resolveLeadInstructor(settings)}  ·  ${settings.officialEmail}`,
      14,
      288
    );

    const slug = (service?.title || meta.label).replace(/[^a-zA-Z0-9]+/g, '-');
    doc.save(`Pluracore-${slug}-Output.pdf`);
    notify('Automated report downloaded as PDF.', 'success');
  };

  const handleSubmitToDesk = async () => {
    setSubmitting(true);
    try {
      const id = makeSafeId('auto');
      await setDoc(doc(db, 'supportTickets', id), {
        userId: profile?.uid || '',
        name: (contactName || profile?.fullName || 'Website Visitor').trim(),
        email: (contactEmail || profile?.email || settings.officialEmail).trim(),
        phone: profile?.phone || '',
        category: service?.category || 'Automated Service Tool',
        subject: `[Auto Tool] ${service?.title || meta.label}`,
        message: generatedOutput.slice(0, 3500),
        channel: 'service_automation',
        recipientEmail: settings.officialEmail,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
      notify(`Submitted "${service?.title || meta.label}" output to the Pluracore Desk for follow-up.`, 'success');
    } catch {
      notify('Could not log to desk right now. Download PDF or send via WhatsApp below.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleItem = (list: string[], value: string, setter: (next: string[]) => void) => {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={service ? service.title : meta.label}
      subtitle={`Authorized Operations Tool · ${meta.label}`}
      maxWidth="max-w-4xl"
    >
      {!isApprovedStaff ? (
        <div className="py-10 px-4 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="font-display text-lg font-bold text-zinc-900">Authorized Staff &amp; Management Only</h3>
            <p className="text-xs text-zinc-600 leading-relaxed">
              Pluracore&apos;s automated service execution tools and built-in operational software are strictly restricted to <strong>Management</strong> and <strong>Management-approved registered Staff</strong> carrying out assigned duties.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                openAuthModal('staff', 'login');
              }}
              className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Staff Portal Sign-In
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate('management-portal');
              }}
              className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Management Portal
            </button>
          </div>
        </div>
      ) : (
      <div className="space-y-5">
        <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F5F3FF] border border-[#DDD6FE]">
          <div className="w-9 h-9 rounded-lg bg-[#4C1D95] text-white flex items-center justify-center shrink-0">
            <Icon className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#2E1065]">{meta.label}</p>
            <p className="text-[11px] text-zinc-600 mt-0.5">{meta.shortDesc} Edit any field below to update your live output instantly.</p>
          </div>
        </div>

        {/* Dynamic Interactive Form */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="space-y-3 text-xs">
            {kind === 'customer_service' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Customer Name</label>
                    <input value={cs.customerName} onChange={(e) => setCs({ ...cs, customerName: e.target.value })} placeholder="e.g. Musa Ibrahim" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Support Channel</label>
                    <select value={cs.channel} onChange={(e) => setCs({ ...cs, channel: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                      <option>WhatsApp</option>
                      <option>Email</option>
                      <option>Phone Call</option>
                      <option>Live Chat</option>
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Issue Category</label>
                    <select value={cs.category} onChange={(e) => setCs({ ...cs, category: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                      <option>Order / Billing Issue</option>
                      <option>Technical Support</option>
                      <option>Delivery Delay</option>
                      <option>Refund / Return</option>
                      <option>General Inquiry</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Priority (Auto SLA)</label>
                    <select value={cs.priority} onChange={(e) => setCs({ ...cs, priority: e.target.value as 'Critical' | 'High' | 'Normal' | 'Low' })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                      <option value="Critical">Critical (15m / 2h)</option>
                      <option value="High">High (1h / 6h)</option>
                      <option value="Normal">Normal (4h / 24h)</option>
                      <option value="Low">Low (8h / 48h)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Customer Issue Summary</label>
                  <textarea rows={2} value={cs.issueSummary} onChange={(e) => setCs({ ...cs, issueSummary: e.target.value })} placeholder="Describe the customer's issue..." className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Next Action / Resolution Note</label>
                  <textarea rows={2} value={cs.resolutionStep} onChange={(e) => setCs({ ...cs, resolutionStep: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
              </>
            )}

            {kind === 'company_reg' && (
              <>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Entity Type</label>
                  <select value={reg.entityType} onChange={(e) => setReg({ ...reg, entityType: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                    <option>Business Name (Sole / Partnership)</option>
                    <option>Private Company Limited by Shares (Ltd / RC)</option>
                    <option>Incorporated Trustees (NGO / Foundation)</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Proposed Name #1</label>
                    <input value={reg.name1} onChange={(e) => setReg({ ...reg, name1: e.target.value })} placeholder="Primary business name" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Proposed Name #2</label>
                    <input value={reg.name2} onChange={(e) => setReg({ ...reg, name2: e.target.value })} placeholder="Backup name" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">State / Location</label>
                    <input value={reg.state} onChange={(e) => setReg({ ...reg, state: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Directors / Trustees</label>
                    <input type="number" min={1} max={15} value={reg.directors} onChange={(e) => setReg({ ...reg, directors: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Business Objective</label>
                  <textarea rows={2} value={reg.businessObjective} onChange={(e) => setReg({ ...reg, businessObjective: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
              </>
            )}

            {kind === 'business_doc' && (
              <>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Document / SOP Template</label>
                  <select value={docForm.docType} onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                    <option>Non-Disclosure Agreement (NDA) Summary</option>
                    <option>HR Offer Letter & Onboarding Pack</option>
                    <option>Executive Admin Daily Checklist</option>
                    <option>Clerical Filing & Record Control Log</option>
                    <option>Virtual Assistant Weekly Report & Tasks</option>
                    <option>Business Diagnostic & Advisory Brief</option>
                    <option>B2B Partnership & Growth Pitch</option>
                    <option>Operations SOP & RACI Matrix</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Organization Name</label>
                    <input value={docForm.orgName} onChange={(e) => setDocForm({ ...docForm, orgName: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Recipient / Client</label>
                    <input value={docForm.recipientName} onChange={(e) => setDocForm({ ...docForm, recipientName: e.target.value })} placeholder="Client or staff name" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Role / Project Scope</label>
                    <input value={docForm.roleOrScope} onChange={(e) => setDocForm({ ...docForm, roleOrScope: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Fee / Salary / Value</label>
                    <input value={docForm.feeOrSalary} onChange={(e) => setDocForm({ ...docForm, feeOrSalary: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Reporting &amp; Terms Note</label>
                  <textarea rows={2} value={docForm.notes} onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
              </>
            )}

            {kind === 'dns_setup' && (
              <>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Domain Name</label>
                  <input value={dns.domain} onChange={(e) => setDns({ ...dns, domain: e.target.value })} placeholder="example.com.ng" className="w-full px-3 py-2 border border-zinc-300 rounded-lg font-mono" />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Target Server IP (A Record)</label>
                  <input value={dns.serverIp} onChange={(e) => setDns({ ...dns, serverIp: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg font-mono" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Email Provider (MX)</label>
                    <select value={dns.mailProvider} onChange={(e) => setDns({ ...dns, mailProvider: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                      <option>Google Workspace</option>
                      <option>Microsoft 365</option>
                      <option>Zoho Mail</option>
                      <option>Custom cPanel Mail</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Web Hosting Label</label>
                    <input value={dns.webHost} onChange={(e) => setDns({ ...dns, webHost: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
              </>
            )}

            {kind === 'web_scope' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Project Type</label>
                    <select value={web.projectType} onChange={(e) => setWeb({ ...web, projectType: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                      <option>Corporate Business Website</option>
                      <option>E-Commerce Online Store</option>
                      <option>Single Landing Page</option>
                      <option>Portal / Web Application</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Target Weeks</label>
                    <input type="number" min={1} max={16} value={web.targetWeeks} onChange={(e) => setWeb({ ...web, targetWeeks: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Brand / Project Name</label>
                  <input value={web.brandName} onChange={(e) => setWeb({ ...web, brandName: e.target.value })} placeholder="e.g. Crestline Holdings" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1.5">Pages Required</label>
                  <div className="flex flex-wrap gap-1.5">
                    {['Home', 'About', 'Services', 'Shop', 'Blog', 'Booking', 'Portal', 'Contact', 'FAQ'].map((p) => (
                      <button key={p} type="button" onClick={() => toggleItem(web.pages, p, (next) => setWeb({ ...web, pages: next }))} className={`px-2.5 py-1 rounded-md border cursor-pointer text-[11px] font-medium ${web.pages.includes(p) ? 'bg-[#4C1D95] text-white border-[#4C1D95]' : 'bg-white text-zinc-700 border-zinc-300'}`}>
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1.5">Features Included</label>
                  <div className="flex flex-wrap gap-1.5">
                    {['SSL Security', 'SEO Setup', 'WhatsApp Integration', 'Payment Gateway', 'Analytics', 'Mobile Responsive'].map((f) => (
                      <button key={f} type="button" onClick={() => toggleItem(web.features, f, (next) => setWeb({ ...web, features: next }))} className={`px-2.5 py-1 rounded-md border cursor-pointer text-[11px] font-medium ${web.features.includes(f) ? 'bg-[#C9A24B] text-[#1A0A3B] border-[#C9A24B] font-bold' : 'bg-white text-zinc-700 border-zinc-300'}`}>
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {kind === 'marketing_roi' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Brand Name</label>
                    <input value={mkt.brandName} onChange={(e) => setMkt({ ...mkt, brandName: e.target.value })} placeholder="Your brand" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Platform(s)</label>
                    <input value={mkt.platform} onChange={(e) => setMkt({ ...mkt, platform: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Target Audience</label>
                  <input value={mkt.audience} onChange={(e) => setMkt({ ...mkt, audience: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Ad Budget (₦)</label>
                    <input type="number" value={mkt.budget} onChange={(e) => setMkt({ ...mkt, budget: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Avg Cost/Click (₦)</label>
                    <input type="number" value={mkt.cpc} onChange={(e) => setMkt({ ...mkt, cpc: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Conversion Rate (%)</label>
                    <input type="number" step="0.5" value={mkt.conversionRate} onChange={(e) => setMkt({ ...mkt, conversionRate: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Avg Order Value (₦)</label>
                    <input type="number" value={mkt.avgSale} onChange={(e) => setMkt({ ...mkt, avgSale: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
              </>
            )}

            {kind === 'brand_brief' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Brand Name</label>
                    <input value={brand.brandName} onChange={(e) => setBrand({ ...brand, brandName: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Industry</label>
                    <input value={brand.industry} onChange={(e) => setBrand({ ...brand, industry: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Style Tone</label>
                  <input value={brand.styleTone} onChange={(e) => setBrand({ ...brand, styleTone: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Primary Color</label>
                    <div className="flex gap-2 items-center">
                      <input type="color" value={brand.primaryColor} onChange={(e) => setBrand({ ...brand, primaryColor: e.target.value })} className="w-9 h-9 rounded border border-zinc-300 cursor-pointer" />
                      <input value={brand.primaryColor} onChange={(e) => setBrand({ ...brand, primaryColor: e.target.value })} className="w-full px-2.5 py-2 border border-zinc-300 rounded-lg font-mono" />
                    </div>
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Accent Color</label>
                    <div className="flex gap-2 items-center">
                      <input type="color" value={brand.accentColor} onChange={(e) => setBrand({ ...brand, accentColor: e.target.value })} className="w-9 h-9 rounded border border-zinc-300 cursor-pointer" />
                      <input value={brand.accentColor} onChange={(e) => setBrand({ ...brand, accentColor: e.target.value })} className="w-full px-2.5 py-2 border border-zinc-300 rounded-lg font-mono" />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1.5">Assets Needed</label>
                  <div className="flex flex-wrap gap-1.5">
                    {['Logo Suite', 'Social Media Kit', 'Business Card', 'Letterhead', 'Pitch Deck', 'Event Flyer', 'Banner'].map((d) => (
                      <button key={d} type="button" onClick={() => toggleItem(brand.deliverables, d, (next) => setBrand({ ...brand, deliverables: next }))} className={`px-2.5 py-1 rounded-md border cursor-pointer text-[11px] font-medium ${brand.deliverables.includes(d) ? 'bg-[#4C1D95] text-white border-[#4C1D95]' : 'bg-white text-zinc-700 border-zinc-300'}`}>
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {kind === 'copywriting' && (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Offer / Product Name</label>
                    <input value={copyForm.productName} onChange={(e) => setCopyForm({ ...copyForm, productName: e.target.value })} placeholder="e.g. Growth Starter Kit" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Price / Offer</label>
                    <input value={copyForm.price} onChange={(e) => setCopyForm({ ...copyForm, price: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Target Audience</label>
                  <input value={copyForm.audience} onChange={(e) => setCopyForm({ ...copyForm, audience: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Main Pain Point</label>
                  <input value={copyForm.painPoint} onChange={(e) => setCopyForm({ ...copyForm, painPoint: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Core Benefit / Outcome</label>
                  <input value={copyForm.benefit} onChange={(e) => setCopyForm({ ...copyForm, benefit: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
              </>
            )}

            {kind === 'data_analysis' && (
              <>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">
                    Paste Numbers (comma-separated) or &quot;Label: Value&quot; per line
                  </label>
                  <textarea
                    rows={6}
                    value={dataInput}
                    onChange={(e) => setDataInput(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-300 rounded-lg font-mono text-xs"
                  />
                </div>
                {dataStats && (
                  <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2">
                    <p className="text-[11px] font-bold text-zinc-700">Live Visual Bar Chart</p>
                    <div className="space-y-1.5">
                      {dataStats.points.slice(0, 8).map((pt, idx) => {
                        const pct = dataStats.max > 0 ? Math.max(4, Math.round((pt.value / dataStats.max) * 100)) : 10;
                        return (
                          <div key={idx} className="flex items-center gap-2 text-[10px]">
                            <span className="w-12 truncate font-medium text-zinc-600">{pt.label}</span>
                            <div className="flex-1 bg-zinc-200 h-3 rounded overflow-hidden">
                              <div className="h-full bg-[#4C1D95] rounded" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="w-16 text-right font-mono text-zinc-800">{pt.value.toLocaleString()}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}

            {kind === 'ecommerce' && (
              <>
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Product Name</label>
                  <input value={ecom.productName} onChange={(e) => setEcom({ ...ecom, productName: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Selling Price (₦)</label>
                    <input type="number" value={ecom.sellingPrice} onChange={(e) => setEcom({ ...ecom, sellingPrice: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Unit Cost (₦)</label>
                    <input type="number" value={ecom.unitCost} onChange={(e) => setEcom({ ...ecom, unitCost: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Shipping / Pack (₦)</label>
                    <input type="number" value={ecom.shippingCost} onChange={(e) => setEcom({ ...ecom, shippingCost: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Ad Cost / Order (₦)</label>
                    <input type="number" value={ecom.adCostPerOrder} onChange={(e) => setEcom({ ...ecom, adCostPerOrder: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Payment Fee (%)</label>
                    <input type="number" step="0.1" value={ecom.paymentFeePct} onChange={(e) => setEcom({ ...ecom, paymentFeePct: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Monthly Orders</label>
                    <input type="number" value={ecom.monthlyUnits} onChange={(e) => setEcom({ ...ecom, monthlyUnits: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                </div>
              </>
            )}

            {kind === 'comm_clarity' && (
              <>
                <div className="flex gap-1.5">
                  {(['Clarity Checker', 'Executive Email Builder'] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setComm({ ...comm, mode: m })} className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer border ${comm.mode === m ? 'bg-[#4C1D95] text-white border-[#4C1D95]' : 'bg-white text-zinc-700 border-zinc-300'}`}>
                      {m}
                    </button>
                  ))}
                </div>
                {comm.mode === 'Clarity Checker' ? (
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Paste Your Message / Email Draft</label>
                    <textarea rows={6} value={comm.draftText} onChange={(e) => setComm({ ...comm, draftText: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Email Purpose / Subject</label>
                      <input value={comm.emailPurpose} onChange={(e) => setComm({ ...comm, emailPurpose: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Recipient Name</label>
                      <input value={comm.recipient} onChange={(e) => setComm({ ...comm, recipient: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Key Point / Action</label>
                      <textarea rows={3} value={comm.keyPoint} onChange={(e) => setComm({ ...comm, keyPoint: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                    </div>
                  </>
                )}
              </>
            )}

            {kind === 'career_study' && (
              <>
                <div className="flex gap-1.5">
                  {(['Study Plan', 'CV & 90-Day Roadmap'] as const).map((m) => (
                    <button key={m} type="button" onClick={() => setCareer({ ...career, mode: m })} className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer border ${career.mode === m ? 'bg-[#4C1D95] text-white border-[#4C1D95]' : 'bg-white text-zinc-700 border-zinc-300'}`}>
                      {m}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Target Role / Skill</label>
                    <input value={career.targetRole} onChange={(e) => setCareer({ ...career, targetRole: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Current Level</label>
                    <select value={career.skillLevel} onChange={(e) => setCareer({ ...career, skillLevel: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                      <option>Beginner</option>
                      <option>Intermediate</option>
                      <option>Advanced</option>
                    </select>
                  </div>
                </div>
                {career.mode === 'Study Plan' ? (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Weeks</label>
                      <input type="number" min={1} max={24} value={career.weeks} onChange={(e) => setCareer({ ...career, weeks: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 mb-1">Hours / Week</label>
                      <input type="number" min={1} max={40} value={career.hoursPerWeek} onChange={(e) => setCareer({ ...career, hoursPerWeek: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-zinc-700 mb-1">Key Strengths (comma-separated)</label>
                    <input value={career.strengths} onChange={(e) => setCareer({ ...career, strengths: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                )}
                <div>
                  <label className="block font-semibold text-zinc-700 mb-1">Target Outcome / Goal</label>
                  <textarea rows={2} value={career.goalOutcome} onChange={(e) => setCareer({ ...career, goalOutcome: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                </div>
              </>
            )}

            {/* Optional contact fields for submitting straight to Pluracore Desk */}
            <div className="pt-3 border-t border-zinc-200 grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Your Name (for Desk log)</label>
                <input value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Full name" className="w-full px-2.5 py-1.5 border border-zinc-300 rounded-lg text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-zinc-600 mb-1">Your Email</label>
                <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="you@email.com" className="w-full px-2.5 py-1.5 border border-zinc-300 rounded-lg text-xs" />
              </div>
            </div>
          </div>

          {/* Live Automated Output Pane */}
          <div className="flex flex-col space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#2E1065]">Live Automated Output</span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] text-[11px] font-semibold rounded-md cursor-pointer"
              >
                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre className="flex-1 min-h-[260px] max-h-[380px] overflow-auto p-4 rounded-xl bg-zinc-950 text-zinc-100 text-[11px] leading-relaxed font-mono whitespace-pre-wrap border border-zinc-800">
              {generatedOutput}
            </pre>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="py-2 px-3 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5" /> Download PDF
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitToDesk}
                className="py-2 px-3 bg-[#C9A24B] hover:bg-[#B48D38] text-[#1A0A3B] text-xs font-bold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" /> {submitting ? 'Sending...' : 'Log to Desk'}
              </button>
              <a
                href={buildWhatsAppLink(
                  settings.whatsappNumber,
                  `Hello Pluracore, I used the ${service?.title || meta.label} automated tool:\n\n${generatedOutput.slice(0, 1200)}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2 px-3 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
      )}
    </Modal>
  );
};
