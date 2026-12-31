import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Briefcase,
  Building2,
  Calculator,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileDown,
  Globe,
  GraduationCap,
  Headphones,
  KanbanSquare,
  Lock,
  MessageSquare,
  Palette,
  Pause,
  PenTool,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import jsPDF from 'jspdf';
import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { buildMailtoLink, buildWhatsAppLink, formatCurrency, formatDateTime } from '../lib/format';
import { resolveBookAuthor, resolveLeadInstructor } from '../lib/pdfGenerator';
import { SupportTicket } from '../types/pluracore';

export type SoftwareAppId =
  | 'cs_desk'
  | 'analytics'
  | 'company_reg'
  | 'docs_ops'
  | 'dns_mgr'
  | 'web_kanban'
  | 'marketing'
  | 'brand_studio'
  | 'copy_studio'
  | 'ecommerce'
  | 'comms_training';

interface SoftwareDef {
  id: SoftwareAppId;
  name: string;
  shortTag: string;
  covers: string[];
  icon: React.ComponentType<{ className?: string }>;
}

const SOFTWARE_APPS: SoftwareDef[] = [
  {
    id: 'cs_desk',
    name: 'Customer Service Desk',
    shortTag: 'Helpdesk & SLA',
    covers: ['Customer Service Outsourcing'],
    icon: Headphones,
  },
  {
    id: 'analytics',
    name: 'Business Analytics BI',
    shortTag: 'Charts & Forecast',
    covers: ['Data Analysis'],
    icon: BarChart3,
  },
  {
    id: 'company_reg',
    name: 'Company Registration CRM',
    shortTag: 'CAC Filing Pipeline',
    covers: ['Company Registration Assistance'],
    icon: Building2,
  },
  {
    id: 'docs_ops',
    name: 'Docs, HR & VA Operations',
    shortTag: 'SOPs & Time Tracker',
    covers: [
      'Business Documentation',
      'Administrative Assistance',
      'Clerical Support',
      'Virtual Assistance',
      'Business Consulting',
      'Business Development',
      'Operations Management Support',
      'HR Administrative Support',
    ],
    icon: Briefcase,
  },
  {
    id: 'dns_mgr',
    name: 'Website Launch & Email Setup',
    shortTag: 'Zone & Mail Setup',
    covers: ['Website Launch, Client DNS & Email Setup'],
    icon: Globe,
  },
  {
    id: 'web_kanban',
    name: 'Web Delivery & Kanban',
    shortTag: 'Sprints & QA Audit',
    covers: ['Website Development', 'Website Management', 'Digital Business Solutions'],
    icon: KanbanSquare,
  },
  {
    id: 'marketing',
    name: 'Marketing & Social Suite',
    shortTag: 'ROI & Scheduler',
    covers: ['Digital Marketing', 'Social Media Management'],
    icon: TrendingUp,
  },
  {
    id: 'brand_studio',
    name: 'Brand & Design Studio',
    shortTag: 'Palette & Specs',
    covers: ['Graphic Design'],
    icon: Palette,
  },
  {
    id: 'copy_studio',
    name: 'Copywriting Studio',
    shortTag: 'PAS, AIDA & Emails',
    covers: ['Copywriting'],
    icon: PenTool,
  },
  {
    id: 'ecommerce',
    name: 'E-Commerce Profit Ops',
    shortTag: 'Multi-SKU Margins',
    covers: ['E-Commerce Support'],
    icon: Calculator,
  },
  {
    id: 'comms_training',
    name: 'Comms & Training Studio',
    shortTag: 'Clarity, Plans & CV',
    covers: [
      'English Language Training',
      'English Communication',
      'Professional Communication',
      'Digital Skills Training',
      'Online Tutoring',
      'Professional Development',
    ],
    icon: GraduationCap,
  },
];

interface AnalyticsRow {
  id: string;
  label: string;
  value: number;
}

interface FilingRecord {
  id: string;
  companyName: string;
  entityType: 'Business Name' | 'Limited (Ltd)' | 'NGO / Trustees';
  stage: 'Intake' | 'Name Check' | 'CAC Filing' | 'Approved' | 'Completed';
  directors: number;
  checklistDone: number;
  notes: string;
}

interface OpsTaskItem {
  id: string;
  title: string;
  client: string;
  category: string;
  seconds: number;
  done: boolean;
}

interface DnsRow {
  id: string;
  type: 'A' | 'CNAME' | 'MX' | 'TXT';
  host: string;
  value: string;
  ttl: string;
}

interface KanbanCard {
  id: string;
  title: string;
  client: string;
  column: 'Backlog' | 'In Progress' | 'QA Review' | 'Launched';
}

interface SocialPost {
  id: string;
  day: string;
  platform: 'Instagram' | 'LinkedIn' | 'Facebook' | 'TikTok' | 'X';
  topic: string;
  status: 'Draft' | 'Scheduled' | 'Published';
}

interface SkuItem {
  id: string;
  name: string;
  price: number;
  cost: number;
  shipping: number;
  adCost: number;
  feePct: number;
  monthlyUnits: number;
}

const FILLER_WORDS = ['just', 'very', 'really', 'basically', 'actually', 'literally', 'hopefully', 'kind of', 'sort of', 'maybe', 'asap', 'sorry to bother'];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface Props {
  tickets: SupportTicket[];
  onRefreshTickets?: () => Promise<void>;
  initialApp?: SoftwareAppId;
}

export const ServiceSoftwareSuite: React.FC<Props> = ({
  tickets,
  onRefreshTickets,
  initialApp = 'cs_desk',
}) => {
  const { settings, profile, isApprovedStaff, isManagement, openAuthModal, navigate, notify } = usePlatform();
  const [activeApp, setActiveApp] = useState<SoftwareAppId>(initialApp);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // 1. Customer Service Desk state
  const [csFilter, setCsFilter] = useState<'all' | 'open' | 'in_review' | 'resolved'>('all');
  const [csSearch, setCsSearch] = useState('');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [newTkt, setNewTkt] = useState({ name: '', email: '', phone: '', subject: '', category: 'Customer Support', message: '' });
  const [creatingTkt, setCreatingTkt] = useState(false);

  // 2. Business Analytics BI state
  const [biRows, setBiRows] = useState<AnalyticsRow[]>(() =>
    loadJson('pluracore_sw_bi_rows', [
      { id: 'r1', label: 'Jan', value: 420000 },
      { id: 'r2', label: 'Feb', value: 515000 },
      { id: 'r3', label: 'Mar', value: 490000 },
      { id: 'r4', label: 'Apr', value: 640000 },
      { id: 'r5', label: 'May', value: 725000 },
      { id: 'r6', label: 'Jun', value: 860000 },
    ])
  );
  const [newBiLabel, setNewBiLabel] = useState('');
  const [newBiVal, setNewBiVal] = useState('');

  // 3. Company Registration CRM state
  const [filings, setFilings] = useState<FilingRecord[]>(() =>
    loadJson('pluracore_sw_filings', [
      { id: 'f1', companyName: 'Crestline Global Ltd', entityType: 'Limited (Ltd)', stage: 'Name Check', directors: 2, checklistDone: 4, notes: 'Awaiting NIN slip for 2nd director' },
    ])
  );
  const [newFiling, setNewFiling] = useState({ companyName: '', entityType: 'Business Name' as FilingRecord['entityType'], directors: 1, notes: '' });

  // 4. Docs, HR, Admin & VA Operations state
  const [opsTab, setOpsTab] = useState<'docs' | 'tracker'>('docs');
  const [docForm, setDocForm] = useState({
    docType: 'Service Level Agreement (SLA)',
    client: '',
    scope: 'Business Administration & Support Retainer',
    value: '₦250,000',
    notes: 'Weekly Friday status report and executive sign-off.',
  });
  const [opsTasks, setOpsTasks] = useState<OpsTaskItem[]>(() =>
    loadJson('pluracore_sw_ops_tasks', [
      { id: 't1', title: 'Executive Inbox Triage & Client Replies', client: 'Internal HQ', category: 'Virtual Assistance', seconds: 1800, done: false },
      { id: 't2', title: 'Update Monthly Compliance Filing Log', client: 'Crestline Advisory', category: 'Clerical Support', seconds: 2400, done: true },
    ])
  );
  const [newOpsTask, setNewOpsTask] = useState({ title: '', client: '', category: 'Virtual Assistance' });
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);

  // 5. Website Launch & Email Setup Helper state
  const [dnsDomain, setDnsDomain] = useState('example-client.org');
  const [dnsPreset, setDnsPreset] = useState<'Google Workspace' | 'Microsoft 365' | 'Zoho Mail' | 'cPanel'>('Google Workspace');
  const [dnsRows, setDnsRows] = useState<DnsRow[]>([
    { id: 'd1', type: 'A', host: '@', value: '[CLIENT_HOSTING_IP]', ttl: '3600' },
    { id: 'd2', type: 'CNAME', host: 'www', value: 'example-client.org', ttl: '3600' },
    { id: 'd3', type: 'MX', host: '@', value: '1 ASPMX.L.GOOGLE.COM', ttl: '3600' },
    { id: 'd4', type: 'TXT', host: '@', value: 'v=spf1 include:_spf.google.com ~all', ttl: '3600' },
  ]);
  const [newDns, setNewDns] = useState<{ type: DnsRow['type']; host: string; value: string }>({ type: 'TXT', host: '@', value: '' });

  // 6. Web Delivery Kanban state
  const [kanban, setKanban] = useState<KanbanCard[]>(() =>
    loadJson('pluracore_sw_kanban', [
      { id: 'k1', title: 'Homepage UI & Mobile Responsive QA', client: 'Corporate Site Build', column: 'In Progress' },
      { id: 'k2', title: 'SSL Certificate & Analytics Setup', client: 'E-Commerce Store', column: 'QA Review' },
      { id: 'k3', title: 'Sitemap & Wireframe Sign-Off', client: 'Fintech Landing Page', column: 'Backlog' },
    ])
  );
  const [newCard, setNewCard] = useState({ title: '', client: '' });
  const [qaChecks, setQaChecks] = useState<Record<string, boolean>>({
    'Mobile breakpoints tested': true,
    'HTTPS / SSL forced redirect': true,
    'Contact forms & WhatsApp links verified': false,
    'SEO title, meta & OpenGraph tags set': false,
    'Automated backups & admin handover ready': false,
  });

  // 7. Marketing & Social Suite state
  const [roiForm, setRoiForm] = useState({ budget: 150000, cpc: 250, convPct: 3.5, avgSale: 45000 });
  const [socialPosts, setSocialPosts] = useState<SocialPost[]>(() =>
    loadJson('pluracore_sw_social', [
      { id: 's1', day: 'Mon', platform: 'Instagram', topic: 'Client outcome carousel & proof points', status: 'Scheduled' },
      { id: 's2', day: 'Wed', platform: 'LinkedIn', topic: 'Executive insight: operational efficiency', status: 'Draft' },
      { id: 's3', day: 'Fri', platform: 'Facebook', topic: 'Weekend offer & consultation CTA', status: 'Draft' },
    ])
  );
  const [newPost, setNewPost] = useState({ day: 'Tue', platform: 'Instagram' as SocialPost['platform'], topic: '' });

  // 8. Brand & Design Studio state
  const [brandSpec, setBrandSpec] = useState({
    name: 'Client Brand Identity',
    industry: 'Corporate & Tech',
    primary: '#4C1D95',
    accent: '#C9A24B',
    surface: '#FAFAFC',
    headingFont: 'Plus Jakarta Sans',
    bodyFont: 'DM Sans',
  });

  // 9. Copywriting Studio state
  const [copyCfg, setCopyCfg] = useState({
    framework: 'PAS' as 'PAS' | 'AIDA' | 'Sales Email' | 'WhatsApp Broadcast',
    offer: 'Business Launch Suite',
    audience: 'SME founders',
    pain: 'slow manual workflows',
    benefit: 'automated growth in 30 days',
    price: '₦65,000',
  });

  // 10. E-Commerce Multi-SKU Ledger state
  const [skus, setSkus] = useState<SkuItem[]>(() =>
    loadJson('pluracore_sw_skus', [
      { id: 'sku1', name: 'Corporate Starter Pack', price: 35000, cost: 12000, shipping: 2500, adCost: 3500, feePct: 1.5, monthlyUnits: 85 },
      { id: 'sku2', name: 'Executive Planner Kit', price: 18500, cost: 6500, shipping: 2000, adCost: 2200, feePct: 1.5, monthlyUnits: 140 },
    ])
  );
  const [newSku, setNewSku] = useState({ name: '', price: '25000', cost: '9000', shipping: '2500', adCost: '3000', feePct: '1.5', monthlyUnits: '60' });

  // 11. Comms & Training Studio state
  const [commTab, setCommTab] = useState<'clarity' | 'study' | 'cv'>('clarity');
  const [clarityDraft, setClarityDraft] = useState('Hello team, I just wanted to basically follow up really quickly so we can hopefully finalize asap.');
  const [studyCfg, setStudyCfg] = useState({ track: 'Digital Skills & Office Automation', weeks: 6, hoursPerWeek: 6 });
  const [cvCfg, setCvCfg] = useState({ role: 'Customer Operations Specialist', skills: 'CRM management, SLA resolution, Excel reporting, client onboarding' });

  // Persist operational workspaces locally
  useEffect(() => { window.localStorage.setItem('pluracore_sw_bi_rows', JSON.stringify(biRows)); }, [biRows]);
  useEffect(() => { window.localStorage.setItem('pluracore_sw_filings', JSON.stringify(filings)); }, [filings]);
  useEffect(() => { window.localStorage.setItem('pluracore_sw_ops_tasks', JSON.stringify(opsTasks)); }, [opsTasks]);
  useEffect(() => { window.localStorage.setItem('pluracore_sw_kanban', JSON.stringify(kanban)); }, [kanban]);
  useEffect(() => { window.localStorage.setItem('pluracore_sw_social', JSON.stringify(socialPosts)); }, [socialPosts]);
  useEffect(() => { window.localStorage.setItem('pluracore_sw_skus', JSON.stringify(skus)); }, [skus]);

  // Live stopwatch tick for VA/Ops task tracker
  useEffect(() => {
    if (!runningTaskId) return;
    const timer = window.setInterval(() => {
      setOpsTasks((prev) => prev.map((t) => (t.id === runningTaskId ? { ...t, seconds: t.seconds + 1 } : t)));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [runningTaskId]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      notify('Copied to clipboard.', 'success');
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      notify('Could not copy automatically.', 'error');
    }
  };

  const exportPdfReport = (title: string, body: string) => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const w = doc.internal.pageSize.getWidth();
    doc.setFillColor(76, 29, 149);
    doc.rect(0, 0, w, 26, 'F');
    doc.setFillColor(201, 162, 75);
    doc.rect(0, 26, w, 1.8, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(settings.companyName, 14, 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(title, 14, 19);

    doc.setTextColor(30, 30, 42);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8.8);
    const lines = doc.splitTextToSize(body, w - 28);
    let y = 36;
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
    doc.setTextColor(115, 115, 130);
    doc.text(
      `Author: ${resolveBookAuthor(settings)}  ·  Lead Instructor: ${resolveLeadInstructor(settings)}  ·  ${settings.officialEmail}`,
      14,
      288
    );
    doc.save(`Pluracore-${title.replace(/[^a-zA-Z0-9]+/g, '-')}.pdf`);
    notify(`Downloaded "${title}" PDF.`, 'success');
  };

  // Filtered Customer Service tickets
  const filteredTickets = useMemo(() => {
    const q = csSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (csFilter !== 'all' && t.status !== csFilter) return false;
      if (!q) return true;
      return `${t.subject} ${t.name} ${t.email} ${t.category} ${t.message}`.toLowerCase().includes(q);
    });
  }, [tickets, csFilter, csSearch]);

  const activeTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || filteredTickets[0] || null,
    [tickets, selectedTicketId, filteredTickets]
  );

  // Business Analytics KPI computations
  const biStats = useMemo(() => {
    const vals = biRows.map((r) => r.value);
    if (vals.length === 0) return { sum: 0, mean: 0, median: 0, min: 0, max: 0, growthPct: 0, forecast: 0 };
    const sorted = [...vals].sort((a, b) => a - b);
    const sum = vals.reduce((a, b) => a + b, 0);
    const mean = sum / vals.length;
    const mid = Math.floor(sorted.length / 2);
    const median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const growthPct = vals.length >= 2 && vals[0] !== 0 ? ((vals[vals.length - 1] - vals[0]) / Math.abs(vals[0])) * 100 : 0;
    // Simple linear slope forecast for next period
    const avgStep = vals.length >= 2 ? (vals[vals.length - 1] - vals[0]) / (vals.length - 1) : 0;
    const forecast = Math.max(0, Math.round(vals[vals.length - 1] + avgStep));
    return { sum, mean, median, min, max, growthPct, forecast };
  }, [biRows]);

  // SVG trend polyline for Analytics
  const trendPolyline = useMemo(() => {
    if (biRows.length < 2 || biStats.max <= 0) return '';
    return biRows
      .map((r, i) => {
        const x = (i / (biRows.length - 1)) * 280 + 10;
        const y = 78 - (r.value / biStats.max) * 66;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [biRows, biStats.max]);

  // Copywriting text output
  const copyOutput = useMemo(() => {
    if (copyCfg.framework === 'AIDA') {
      return `ATTENTION:\nTired of ${copyCfg.pain}? Discover ${copyCfg.offer}.\n\nINTEREST:\nBuilt specifically for ${copyCfg.audience}, our structured system removes guesswork.\n\nDESIRE:\nAchieve ${copyCfg.benefit} for only ${copyCfg.price} with dedicated support.\n\nACTION:\nOrder today or message ${settings.whatsappNumber} on WhatsApp.`;
    }
    if (copyCfg.framework === 'Sales Email') {
      return `Subject: Solve ${copyCfg.pain} — ${copyCfg.offer}\n\nHi [Name],\n\nMany ${copyCfg.audience} struggle with ${copyCfg.pain}. With ${copyCfg.offer} (${copyCfg.price}), you achieve ${copyCfg.benefit}.\n\nReply to this email to reserve your slot.\n\nBest regards,\n${profile?.fullName || resolveLeadInstructor(settings)}`;
    }
    if (copyCfg.framework === 'WhatsApp Broadcast') {
      return `✨ *${copyCfg.offer.toUpperCase()}*\n\nBuilt for ${copyCfg.audience} ready to move beyond ${copyCfg.pain}.\n✅ Outcome: ${copyCfg.benefit}\n💰 Investment: ${copyCfg.price}\n\nReply *YES* now to get started!`;
    }
    return `PROBLEM: ${copyCfg.audience} lose momentum every week because of ${copyCfg.pain}.\nAGITATE: Manual delays cost revenue, clients, and peace of mind.\nSOLUTION: ${copyCfg.offer} (${copyCfg.price}) delivers ${copyCfg.benefit}.`;
  }, [copyCfg, settings.whatsappNumber, profile?.fullName]);

  // Strict authorization guard inside the software suite component
  if (!isApprovedStaff) {
    return (
      <div className="bg-white rounded-xl border border-amber-200 p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="font-display text-xl font-bold text-zinc-900">Restricted Service Software Suite</h2>
        <p className="text-sm text-zinc-600 max-w-lg mx-auto">
          Only <strong>Management</strong> and <strong>registered Staff approved by Management</strong> may access Pluracore&apos;s built-in service delivery software.
        </p>
        <div className="flex flex-wrap justify-center gap-2.5">
          <button type="button" onClick={() => openAuthModal('staff', 'login')} className="px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
            Sign In as Approved Staff
          </button>
          <button type="button" onClick={() => navigate('management-portal')} className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer">
            Management Portal
          </button>
        </div>
      </div>
    );
  }

  const currentDef = SOFTWARE_APPS.find((a) => a.id === activeApp) || SOFTWARE_APPS[0];
  const CurrentIcon = currentDef.icon;

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const applyDnsPreset = (preset: typeof dnsPreset) => {
    setDnsPreset(preset);
    const clean = dnsDomain.replace(/^https?:\/\//i, '').trim() || 'example-client.org';
    const mxRows: DnsRow[] =
      preset === 'Google Workspace'
        ? [
            { id: 'mx1', type: 'MX', host: '@', value: '1 ASPMX.L.GOOGLE.COM', ttl: '3600' },
            { id: 'tx1', type: 'TXT', host: '@', value: 'v=spf1 include:_spf.google.com ~all', ttl: '3600' },
          ]
        : preset === 'Microsoft 365'
          ? [
              { id: 'mx1', type: 'MX', host: '@', value: `0 ${clean.replace(/\./g, '-')}.mail.protection.outlook.com`, ttl: '3600' },
              { id: 'tx1', type: 'TXT', host: '@', value: 'v=spf1 include:spf.protection.outlook.com -all', ttl: '3600' },
            ]
          : preset === 'Zoho Mail'
            ? [
                { id: 'mx1', type: 'MX', host: '@', value: '10 mx.zoho.com', ttl: '3600' },
                { id: 'tx1', type: 'TXT', host: '@', value: 'v=spf1 include:zoho.com ~all', ttl: '3600' },
              ]
            : [
                { id: 'mx1', type: 'MX', host: '@', value: `10 mail.${clean}`, ttl: '3600' },
                { id: 'tx1', type: 'TXT', host: '@', value: 'v=spf1 a mx ~all', ttl: '3600' },
              ];
    setDnsRows([
      { id: 'd1', type: 'A', host: '@', value: '[CLIENT_SERVER_IP]', ttl: '3600' },
      { id: 'd2', type: 'CNAME', host: 'www', value: clean, ttl: '3600' },
      ...mxRows,
    ]);
    notify(`Loaded ${preset} DNS records.`, 'info');
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTkt.subject.trim() || !newTkt.name.trim()) return;
    setCreatingTkt(true);
    try {
      const id = makeSafeId('tkt');
      await setDoc(doc(db, 'supportTickets', id), {
        userId: profile?.uid || '',
        name: newTkt.name.trim(),
        email: newTkt.email.trim() || settings.officialEmail,
        phone: newTkt.phone.trim(),
        category: newTkt.category,
        subject: newTkt.subject.trim(),
        message: newTkt.message.trim(),
        channel: 'customer_service_software',
        recipientEmail: settings.officialEmail,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
      setNewTkt({ name: '', email: '', phone: '', subject: '', category: 'Customer Support', message: '' });
      setSelectedTicketId(id);
      await onRefreshTickets?.();
      notify('New support ticket logged into Customer Service Desk.', 'success');
    } catch {
      notify('Could not create ticket.', 'error');
    } finally {
      setCreatingTkt(false);
    }
  };

  const updateTicketStatus = async (t: SupportTicket, status: SupportTicket['status']) => {
    try {
      await updateDoc(doc(db, 'supportTickets', t.id), {
        status,
        response: replyDraft.trim() || t.response || '',
        repliedBy: profile?.fullName || profile?.email || 'Authorized Staff',
        repliedAt: new Date().toISOString(),
      });
      await onRefreshTickets?.();
      notify(`Ticket marked as ${status.replace('_', ' ')}.`, 'success');
    } catch {
      notify('Could not update ticket status.', 'error');
    }
  };

  const downloadBiCsv = () => {
    const csv = ['Label,Value', ...biRows.map((r) => `"${r.label.replace(/"/g, '""')}",${r.value}`)].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'Pluracore-Analytics-Dataset.csv';
    a.click();
    notify('Exported CSV dataset.', 'success');
  };

  const docBody = [
    `${docForm.docType.toUpperCase()}`,
    `Organization: ${settings.companyName}`,
    `Prepared For: ${docForm.client || '[Client Name]'}`,
    `Scope / Engagement: ${docForm.scope}`,
    `Commercial Value: ${docForm.value}`,
    ``,
    `1. Scope & Quality Standards: Delivered in accordance with Pluracore operational SOPs.`,
    `2. Confidentiality: All client data, files, and business records are kept strictly confidential.`,
    `3. Reporting Cadence: ${docForm.notes}`,
    `4. Sign-Off: Approved via ${settings.officialEmail} | ${settings.whatsappNumber}`,
    ``,
    `Author: ${resolveBookAuthor(settings)} | Lead Instructor: ${resolveLeadInstructor(settings)}`,
  ].join('\n');

  const roiClicks = Math.round(roiForm.budget / Math.max(1, roiForm.cpc));
  const roiLeads = Math.round(roiClicks * (roiForm.convPct / 100));
  const roiRevenue = Math.round(roiLeads * roiForm.avgSale);
  const roiPct = roiForm.budget > 0 ? Math.round(((roiRevenue - roiForm.budget) / roiForm.budget) * 100) : 0;

  const skuTotals = skus.reduce(
    (acc, s) => {
      const fee = s.price * (s.feePct / 100);
      const unitProfit = s.price - s.cost - s.shipping - s.adCost - fee;
      return {
        revenue: acc.revenue + s.price * s.monthlyUnits,
        profit: acc.profit + unitProfit * s.monthlyUnits,
        units: acc.units + s.monthlyUnits,
      };
    },
    { revenue: 0, profit: 0, units: 0 }
  );

  const clarityWords = clarityDraft.trim() ? clarityDraft.trim().split(/\s+/).length : 0;
  const clarityFound = FILLER_WORDS.filter((w) => clarityDraft.toLowerCase().includes(w));
  const clarityScore = Math.max(35, Math.min(100, 100 - clarityFound.length * 8));

  const qaDone = Object.values(qaChecks).filter(Boolean).length;
  const qaTotal = Object.keys(qaChecks).length;
  const qaPct = Math.round((qaDone / qaTotal) * 100);

  return (
    <div className="space-y-5">
      {/* Suite Header */}
      <div className="bg-[#2E1065] text-white rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#E5C97B]">
            Authorized Internal Operations · {isManagement ? 'Management' : 'Approved Staff'} Access
          </p>
          <h2 className="font-display text-xl font-bold mt-0.5">Pluracore Built-In Services Software Suite</h2>
          <p className="text-xs text-purple-100 mt-0.5">
            11 integrated operational software applications rendering all 26 services listed on the website.
          </p>
        </div>
        <span className="px-3 py-1.5 rounded-lg bg-white/10 border border-white/20 text-[11px] font-semibold shrink-0">
          {SOFTWARE_APPS.length} Software Modules Active
        </span>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Software Rail */}
        <aside className="xl:col-span-3 space-y-1.5">
          {SOFTWARE_APPS.map((app) => {
            const Icon = app.icon;
            const active = activeApp === app.id;
            return (
              <button
                key={app.id}
                type="button"
                onClick={() => setActiveApp(app.id)}
                className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer flex items-center gap-2.5 ${
                  active
                    ? 'bg-[#4C1D95] text-white border-[#4C1D95] shadow-sm'
                    : 'bg-white text-zinc-800 border-zinc-200 hover:border-[#4C1D95]/50 hover:bg-[#F5F3FF]'
                }`}
              >
                <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${active ? 'bg-white/15 text-[#E5C97B]' : 'bg-[#F5F3FF] text-[#4C1D95]'}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold truncate">{app.name}</span>
                  <span className={`block text-[10px] truncate ${active ? 'text-purple-100' : 'text-zinc-500'}`}>{app.shortTag}</span>
                </span>
              </button>
            );
          })}
        </aside>

        {/* Active Software App Panel */}
        <section className="xl:col-span-9 bg-white rounded-xl border border-zinc-200 p-5 sm:p-6 space-y-5 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-zinc-100">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#F5F3FF] text-[#4C1D95] flex items-center justify-center shrink-0">
                <CurrentIcon className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-zinc-900">{currentDef.name}</h3>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Renders: {currentDef.covers.join(' · ')}
                </p>
              </div>
            </div>
          </div>

          {/* 1. CUSTOMER SERVICE DESK SOFTWARE */}
          {activeApp === 'cs_desk' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200">
                  <span className="text-zinc-500 block">Total Tickets</span>
                  <span className="font-mono text-lg font-bold text-zinc-900">{tickets.length}</span>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <span className="text-amber-800 block">Open</span>
                  <span className="font-mono text-lg font-bold text-amber-800">{tickets.filter((t) => t.status === 'open').length}</span>
                </div>
                <div className="p-3 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE]">
                  <span className="text-[#4C1D95] block">In Review</span>
                  <span className="font-mono text-lg font-bold text-[#4C1D95]">{tickets.filter((t) => t.status === 'in_review').length}</span>
                </div>
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200">
                  <span className="text-emerald-800 block">Resolved</span>
                  <span className="font-mono text-lg font-bold text-emerald-800">{tickets.filter((t) => t.status === 'resolved').length}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-5 space-y-2.5">
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input value={csSearch} onChange={(e) => setCsSearch(e.target.value)} placeholder="Search tickets..." className="w-full pl-8 pr-2 py-1.5 text-xs border border-zinc-300 rounded-lg" />
                    </div>
                    <select value={csFilter} onChange={(e) => setCsFilter(e.target.value as typeof csFilter)} className="px-2 py-1.5 text-xs border border-zinc-300 rounded-lg bg-white">
                      <option value="all">All</option>
                      <option value="open">Open</option>
                      <option value="in_review">In Review</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-zinc-100 border border-zinc-200 rounded-lg">
                    {filteredTickets.length === 0 ? (
                      <p className="p-4 text-xs text-zinc-500 text-center">No tickets match filter.</p>
                    ) : (
                      filteredTickets.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => {
                            setSelectedTicketId(t.id);
                            setReplyDraft(t.response || '');
                          }}
                          className={`w-full text-left p-3 cursor-pointer ${activeTicket?.id === t.id ? 'bg-[#F5F3FF]' : 'hover:bg-zinc-50'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-zinc-900 truncate">{t.subject}</span>
                            <span className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${t.status === 'resolved' ? 'bg-emerald-100 text-emerald-800' : t.status === 'in_review' ? 'bg-purple-100 text-[#4C1D95]' : 'bg-amber-100 text-amber-800'}`}>
                              {t.status.replace('_', ' ')}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500 truncate mt-0.5">{t.name} · {formatDateTime(t.createdAt)}</p>
                        </button>
                      ))
                    )}
                  </div>

                  {/* Quick Log New Ticket */}
                  <form onSubmit={handleCreateTicket} className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg space-y-2 text-xs">
                    <p className="font-bold text-zinc-800">Log New Customer Ticket</p>
                    <input required placeholder="Customer Name" value={newTkt.name} onChange={(e) => setNewTkt({ ...newTkt, name: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded" />
                    <input required placeholder="Issue Subject" value={newTkt.subject} onChange={(e) => setNewTkt({ ...newTkt, subject: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded" />
                    <div className="grid grid-cols-2 gap-1.5">
                      <input placeholder="Email" value={newTkt.email} onChange={(e) => setNewTkt({ ...newTkt, email: e.target.value })} className="px-2.5 py-1.5 bg-white border border-zinc-300 rounded" />
                      <input placeholder="Phone" value={newTkt.phone} onChange={(e) => setNewTkt({ ...newTkt, phone: e.target.value })} className="px-2.5 py-1.5 bg-white border border-zinc-300 rounded" />
                    </div>
                    <textarea rows={2} placeholder="Issue details..." value={newTkt.message} onChange={(e) => setNewTkt({ ...newTkt, message: e.target.value })} className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded" />
                    <button disabled={creatingTkt} type="submit" className="w-full py-1.5 bg-[#4C1D95] text-white font-semibold rounded cursor-pointer">
                      {creatingTkt ? 'Saving...' : '+ Create Ticket'}
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7">
                  {activeTicket ? (
                    <div className="border border-zinc-200 rounded-xl p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-semibold text-[#4C1D95]">{activeTicket.category}</p>
                          <h4 className="text-sm font-bold text-zinc-900">{activeTicket.subject}</h4>
                          <p className="text-zinc-500">{activeTicket.name} · {activeTicket.email} {activeTicket.phone ? `· ${activeTicket.phone}` : ''}</p>
                        </div>
                        <div className="flex gap-1.5">
                          <button type="button" onClick={() => updateTicketStatus(activeTicket, 'in_review')} className="px-2.5 py-1 rounded bg-[#F5F3FF] text-[#4C1D95] border border-[#DDD6FE] font-semibold cursor-pointer">In Review</button>
                          <button type="button" onClick={() => updateTicketStatus(activeTicket, 'resolved')} className="px-2.5 py-1 rounded bg-emerald-700 text-white font-semibold cursor-pointer">Resolve</button>
                        </div>
                      </div>
                      <pre className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg whitespace-pre-wrap font-sans text-zinc-700 max-h-40 overflow-auto">
                        {activeTicket.message}
                      </pre>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="font-semibold text-zinc-700">Agent Reply &amp; Canned SLA Templates</label>
                          <div className="flex gap-1">
                            <button type="button" onClick={() => setReplyDraft(`Hello ${activeTicket.name}, thank you for contacting Pluracore. We have logged your request and will revert with a full update within 1 hour.`)} className="text-[10px] px-2 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer">Acknowledge</button>
                            <button type="button" onClick={() => setReplyDraft(`Hello ${activeTicket.name}, your issue "${activeTicket.subject}" has now been resolved. Please verify and let us know if you need anything else.`)} className="text-[10px] px-2 py-0.5 rounded bg-zinc-100 hover:bg-zinc-200 text-zinc-700 cursor-pointer">Resolved</button>
                          </div>
                        </div>
                        <textarea rows={3} value={replyDraft} onChange={(e) => setReplyDraft(e.target.value)} placeholder="Write official reply..." className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button type="button" onClick={() => updateTicketStatus(activeTicket, activeTicket.status === 'open' ? 'in_review' : activeTicket.status)} className="px-3 py-1.5 bg-[#4C1D95] text-white font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer">
                          <Send className="w-3.5 h-3.5" /> Save Reply
                        </button>
                        <a href={buildMailtoLink(activeTicket.email, `Re: ${activeTicket.subject}`, replyDraft || activeTicket.response || '')} className="px-3 py-1.5 border border-zinc-300 text-zinc-700 font-semibold rounded-lg inline-flex items-center gap-1">
                          Email Client
                        </a>
                        <a href={buildWhatsAppLink(activeTicket.phone || settings.whatsappNumber, replyDraft || `Update on ${activeTicket.subject}`)} target="_blank" rel="noopener noreferrer" className="px-3 py-1.5 bg-[#15803D] text-white font-semibold rounded-lg inline-flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                        </a>
                        <button type="button" onClick={() => exportPdfReport(`Ticket-${activeTicket.id}`, `Customer: ${activeTicket.name}\nEmail: ${activeTicket.email}\nSubject: ${activeTicket.subject}\nStatus: ${activeTicket.status}\n\nIssue:\n${activeTicket.message}\n\nReply:\n${replyDraft || activeTicket.response || 'Pending'}`)} className="px-3 py-1.5 border border-[#4C1D95] text-[#4C1D95] font-semibold rounded-lg inline-flex items-center gap-1 cursor-pointer">
                          <FileDown className="w-3.5 h-3.5" /> PDF
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="border border-dashed border-zinc-300 rounded-xl p-10 text-center text-xs text-zinc-500">
                      Select a ticket on the left or create a new customer service ticket.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. BUSINESS ANALYTICS BI SOFTWARE */}
          {activeApp === 'analytics' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-lg bg-[#F5F3FF] border border-[#DDD6FE]">
                  <span className="text-[#4C1D95] block">Total Sum</span>
                  <span className="font-mono text-base font-bold text-[#2E1065]">{biStats.sum.toLocaleString()}</span>
                </div>
                <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200">
                  <span className="text-zinc-500 block">Mean / Median</span>
                  <span className="font-mono text-base font-bold text-zinc-900">{Math.round(biStats.mean).toLocaleString()} / {Math.round(biStats.median).toLocaleString()}</span>
                </div>
                <div className={`p-3 rounded-lg border ${biStats.growthPct >= 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'}`}>
                  <span className="block">Period Growth</span>
                  <span className="font-mono text-base font-bold">{biStats.growthPct >= 0 ? '+' : ''}{biStats.growthPct.toFixed(1)}%</span>
                </div>
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                  <span className="text-amber-800 block">Next-Period Forecast</span>
                  <span className="font-mono text-base font-bold text-amber-900">{biStats.forecast.toLocaleString()}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="p-4 rounded-xl border border-zinc-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-zinc-800">Editable Data Table</span>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={downloadBiCsv} className="px-2.5 py-1 border border-zinc-300 rounded font-semibold inline-flex items-center gap-1 cursor-pointer">
                        <Download className="w-3 h-3" /> CSV
                      </button>
                      <button type="button" onClick={() => exportPdfReport('Business-Analytics-Report', `Sum: ${biStats.sum}\nMean: ${biStats.mean.toFixed(2)}\nMedian: ${biStats.median}\nMin: ${biStats.min}\nMax: ${biStats.max}\nGrowth: ${biStats.growthPct.toFixed(1)}%\nForecast: ${biStats.forecast}\n\nData:\n${biRows.map((r) => `${r.label}: ${r.value}`).join('\n')}`)} className="px-2.5 py-1 bg-[#4C1D95] text-white rounded font-semibold inline-flex items-center gap-1 cursor-pointer">
                        <FileDown className="w-3 h-3" /> PDF
                      </button>
                    </div>
                  </div>
                  <div className="max-h-52 overflow-y-auto space-y-1.5">
                    {biRows.map((r) => (
                      <div key={r.id} className="flex items-center gap-2">
                        <input value={r.label} onChange={(e) => setBiRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, label: e.target.value } : x)))} className="w-28 px-2 py-1 border border-zinc-300 rounded" />
                        <input type="number" value={r.value} onChange={(e) => setBiRows((prev) => prev.map((x) => (x.id === r.id ? { ...x, value: Number(e.target.value) || 0 } : x)))} className="flex-1 px-2 py-1 border border-zinc-300 rounded font-mono" />
                        <button type="button" onClick={() => setBiRows((prev) => prev.filter((x) => x.id !== r.id))} className="p-1 text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2 pt-2 border-t border-zinc-100">
                    <input placeholder="Label (e.g. Jul)" value={newBiLabel} onChange={(e) => setNewBiLabel(e.target.value)} className="w-28 px-2 py-1.5 border border-zinc-300 rounded" />
                    <input type="number" placeholder="Value" value={newBiVal} onChange={(e) => setNewBiVal(e.target.value)} className="flex-1 px-2 py-1.5 border border-zinc-300 rounded font-mono" />
                    <button type="button" onClick={() => { if (!newBiLabel.trim()) return; setBiRows((p) => [...p, { id: `bi-${Date.now()}`, label: newBiLabel.trim(), value: Number(newBiVal) || 0 }]); setNewBiLabel(''); setNewBiVal(''); }} className="px-3 py-1.5 bg-[#4C1D95] text-white font-semibold rounded cursor-pointer">+ Add</button>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-zinc-200 space-y-3">
                  <span className="font-bold text-zinc-800 block">Live Trend Line &amp; Bar Breakdown</span>
                  {trendPolyline && (
                    <svg viewBox="0 0 300 90" className="w-full h-24 bg-[#FAFAFC] rounded-lg border border-zinc-100">
                      <polyline fill="none" stroke="#4C1D95" strokeWidth="2.5" points={trendPolyline} />
                    </svg>
                  )}
                  <div className="space-y-1.5">
                    {biRows.map((r) => {
                      const pct = biStats.max > 0 ? Math.max(4, Math.round((r.value / biStats.max) * 100)) : 5;
                      return (
                        <div key={r.id} className="flex items-center gap-2 text-[11px]">
                          <span className="w-12 truncate text-zinc-600">{r.label}</span>
                          <div className="flex-1 h-3 bg-zinc-100 rounded overflow-hidden">
                            <div className="h-full bg-[#C9A24B] rounded" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="w-20 text-right font-mono">{r.value.toLocaleString()}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 3. COMPANY REGISTRATION CRM */}
          {activeApp === 'company_reg' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
                <input placeholder="Proposed Company Name" value={newFiling.companyName} onChange={(e) => setNewFiling({ ...newFiling, companyName: e.target.value })} className="px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg sm:col-span-2" />
                <select value={newFiling.entityType} onChange={(e) => setNewFiling({ ...newFiling, entityType: e.target.value as FilingRecord['entityType'] })} className="px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg">
                  <option>Business Name</option>
                  <option>Limited (Ltd)</option>
                  <option>NGO / Trustees</option>
                </select>
                <button type="button" onClick={() => { if (!newFiling.companyName.trim()) return; setFilings((p) => [{ id: `f-${Date.now()}`, ...newFiling, stage: 'Intake', checklistDone: 1 }, ...p]); setNewFiling({ companyName: '', entityType: 'Business Name', directors: 1, notes: '' }); notify('Added client filing to CRM pipeline.', 'success'); }} className="px-3 py-1.5 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer inline-flex items-center justify-center gap-1">
                  <Plus className="w-3.5 h-3.5" /> Add Filing
                </button>
              </div>
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl">
                {filings.map((f) => (
                  <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-zinc-900">{f.companyName} <span className="font-normal text-zinc-500">· {f.entityType}</span></p>
                      <p className="text-[11px] text-zinc-500 mt-0.5">{f.directors} Director(s) · Checklist {f.checklistDone}/6 · {f.notes || 'Standard filing bundle'}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select value={f.stage} onChange={(e) => setFilings((prev) => prev.map((x) => (x.id === f.id ? { ...x, stage: e.target.value as FilingRecord['stage'] } : x)))} className="px-2.5 py-1 border border-zinc-300 rounded bg-white">
                        <option>Intake</option>
                        <option>Name Check</option>
                        <option>CAC Filing</option>
                        <option>Approved</option>
                        <option>Completed</option>
                      </select>
                      <button type="button" onClick={() => exportPdfReport(`CAC-Filing-${f.companyName}`, `Company: ${f.companyName}\nEntity Type: ${f.entityType}\nStage: ${f.stage}\nDirectors: ${f.directors}\nChecklist Completed: ${f.checklistDone}/6\nNotes: ${f.notes}`)} className="px-2.5 py-1 border border-[#4C1D95] text-[#4C1D95] rounded font-semibold cursor-pointer">PDF</button>
                      <button type="button" onClick={() => setFilings((prev) => prev.filter((x) => x.id !== f.id))} className="p-1 text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. DOCS, HR, ADMIN & VA OPERATIONS */}
          {activeApp === 'docs_ops' && (
            <div className="space-y-4 text-xs">
              <div className="flex gap-1.5">
                <button type="button" onClick={() => setOpsTab('docs')} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${opsTab === 'docs' ? 'bg-[#4C1D95] text-white' : 'bg-zinc-100 text-zinc-700'}`}>Document &amp; SOP Studio</button>
                <button type="button" onClick={() => setOpsTab('tracker')} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${opsTab === 'tracker' ? 'bg-[#4C1D95] text-white' : 'bg-zinc-100 text-zinc-700'}`}>VA &amp; Admin Time Tracker</button>
              </div>
              {opsTab === 'docs' ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2.5">
                    <select value={docForm.docType} onChange={(e) => setDocForm({ ...docForm, docType: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                      <option>Service Level Agreement (SLA)</option>
                      <option>Non-Disclosure Agreement (NDA)</option>
                      <option>HR Offer Letter &amp; Onboarding Pack</option>
                      <option>Operations SOP &amp; RACI Matrix</option>
                      <option>Business Consulting Advisory Brief</option>
                      <option>B2B Partnership Proposal</option>
                      <option>Clerical Filing &amp; Record Control Log</option>
                      <option>Virtual Assistant Weekly Report</option>
                    </select>
                    <input placeholder="Client / Recipient Name" value={docForm.client} onChange={(e) => setDocForm({ ...docForm, client: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                    <input placeholder="Scope / Position" value={docForm.scope} onChange={(e) => setDocForm({ ...docForm, scope: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                    <input placeholder="Fee / Retainer" value={docForm.value} onChange={(e) => setDocForm({ ...docForm, value: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                    <textarea rows={3} value={docForm.notes} onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <div className="space-y-2.5 flex flex-col">
                    <pre className="flex-1 p-3.5 bg-zinc-950 text-zinc-100 rounded-xl font-mono text-[11px] whitespace-pre-wrap">{docBody}</pre>
                    <div className="flex gap-2">
                      <button type="button" onClick={() => copyText(docBody, 'doc')} className="flex-1 py-2 border border-zinc-300 rounded-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-1">{copiedKey === 'doc' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} Copy</button>
                      <button type="button" onClick={() => exportPdfReport(docForm.docType, docBody)} className="flex-1 py-2 bg-[#4C1D95] text-white rounded-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-1"><FileDown className="w-3.5 h-3.5" /> Download PDF</button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-3 bg-zinc-50 border border-zinc-200 rounded-xl">
                    <input placeholder="Task description" value={newOpsTask.title} onChange={(e) => setNewOpsTask({ ...newOpsTask, title: e.target.value })} className="px-2.5 py-1.5 bg-white border border-zinc-300 rounded sm:col-span-2" />
                    <input placeholder="Client" value={newOpsTask.client} onChange={(e) => setNewOpsTask({ ...newOpsTask, client: e.target.value })} className="px-2.5 py-1.5 bg-white border border-zinc-300 rounded" />
                    <button type="button" onClick={() => { if (!newOpsTask.title.trim()) return; setOpsTasks((p) => [{ id: `t-${Date.now()}`, ...newOpsTask, seconds: 0, done: false }, ...p]); setNewOpsTask({ title: '', client: '', category: 'Virtual Assistance' }); }} className="px-3 py-1.5 bg-[#4C1D95] text-white font-semibold rounded cursor-pointer">+ Add Task</button>
                  </div>
                  <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl">
                    {opsTasks.map((t) => (
                      <div key={t.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className={`font-semibold ${t.done ? 'line-through text-zinc-400' : 'text-zinc-900'}`}>{t.title}</p>
                          <p className="text-[11px] text-zinc-500">{t.client || 'Internal'} · {t.category}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#4C1D95] bg-[#F5F3FF] px-2.5 py-1 rounded inline-flex items-center gap-1"><Clock className="w-3 h-3" /> {formatTimer(t.seconds)}</span>
                          <button type="button" onClick={() => setRunningTaskId(runningTaskId === t.id ? null : t.id)} className="p-1.5 rounded border border-zinc-300 cursor-pointer">{runningTaskId === t.id ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}</button>
                          <button type="button" onClick={() => setOpsTasks((p) => p.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} className="p-1.5 rounded border border-emerald-300 text-emerald-700 cursor-pointer"><CheckCircle2 className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => setOpsTasks((p) => p.filter((x) => x.id !== t.id))} className="p-1.5 text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. WEBSITE LAUNCH & EMAIL SETUP */}
          {activeApp === 'dns_mgr' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input value={dnsDomain} onChange={(e) => setDnsDomain(e.target.value)} placeholder="client-site.example" className="px-3 py-2 border border-zinc-300 rounded-lg font-mono sm:col-span-2" />
                <select value={dnsPreset} onChange={(e) => applyDnsPreset(e.target.value as typeof dnsPreset)} className="px-3 py-2 border border-zinc-300 rounded-lg bg-white">
                  <option>Google Workspace</option>
                  <option>Microsoft 365</option>
                  <option>Zoho Mail</option>
                  <option>cPanel</option>
                </select>
              </div>
              <div className="overflow-x-auto border border-zinc-200 rounded-xl">
                <table className="w-full text-left">
                  <thead className="bg-zinc-50 text-zinc-600">
                    <tr><th className="p-2.5">Type</th><th className="p-2.5">Host</th><th className="p-2.5">Value</th><th className="p-2.5">TTL</th><th className="p-2.5"></th></tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 font-mono">
                    {dnsRows.map((r) => (
                      <tr key={r.id}>
                        <td className="p-2.5 font-bold text-[#4C1D95]">{r.type}</td>
                        <td className="p-2.5">{r.host}</td>
                        <td className="p-2.5 break-all">{r.value}</td>
                        <td className="p-2.5">{r.ttl}</td>
                        <td className="p-2.5"><button type="button" onClick={() => setDnsRows((p) => p.filter((x) => x.id !== r.id))} className="text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap gap-2">
                <select value={newDns.type} onChange={(e) => setNewDns({ ...newDns, type: e.target.value as DnsRow['type'] })} className="px-2.5 py-1.5 border border-zinc-300 rounded bg-white">
                  <option>A</option><option>CNAME</option><option>MX</option><option>TXT</option>
                </select>
                <input placeholder="Host (@ or www)" value={newDns.host} onChange={(e) => setNewDns({ ...newDns, host: e.target.value })} className="w-28 px-2.5 py-1.5 border border-zinc-300 rounded font-mono" />
                <input placeholder="Record value" value={newDns.value} onChange={(e) => setNewDns({ ...newDns, value: e.target.value })} className="flex-1 min-w-[180px] px-2.5 py-1.5 border border-zinc-300 rounded font-mono" />
                <button type="button" onClick={() => { if (!newDns.value.trim()) return; setDnsRows((p) => [...p, { id: `dns-${Date.now()}`, ...newDns, ttl: '3600' }]); setNewDns({ type: 'TXT', host: '@', value: '' }); }} className="px-3 py-1.5 bg-[#4C1D95] text-white font-semibold rounded cursor-pointer">+ Add</button>
              </div>
              <div className="flex gap-2">
                <button type="button" onClick={() => copyText(`Domain: ${dnsDomain}\nNS1: [PROVIDER_ASSIGNED_NS1]\nNS2: [PROVIDER_ASSIGNED_NS2]\n\n` + dnsRows.map((r) => `${r.type}  ${r.host}  ${r.value}  TTL ${r.ttl}`).join('\n'), 'dns')} className="px-4 py-2 border border-zinc-300 rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1"><Copy className="w-3.5 h-3.5" /> Copy Zone</button>
                <button type="button" onClick={() => exportPdfReport(`DNS-Setup-${dnsDomain}`, `Domain: ${dnsDomain}\nNS1: [PROVIDER_ASSIGNED_NS1]\nNS2: [PROVIDER_ASSIGNED_NS2]\n\n` + dnsRows.map((r) => `${r.type} | ${r.host} | ${r.value} | TTL ${r.ttl}`).join('\n'))} className="px-4 py-2 bg-[#4C1D95] text-white rounded-lg font-semibold cursor-pointer inline-flex items-center gap-1"><FileDown className="w-3.5 h-3.5" /> Export PDF Pack</button>
              </div>
            </div>
          )}

          {/* 6. WEB DELIVERY KANBAN */}
          {activeApp === 'web_kanban' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-2">
                <input placeholder="Deliverable title" value={newCard.title} onChange={(e) => setNewCard({ ...newCard, title: e.target.value })} className="flex-1 min-w-[180px] px-3 py-1.5 border border-zinc-300 rounded-lg" />
                <input placeholder="Client / Project" value={newCard.client} onChange={(e) => setNewCard({ ...newCard, client: e.target.value })} className="w-44 px-3 py-1.5 border border-zinc-300 rounded-lg" />
                <button type="button" onClick={() => { if (!newCard.title.trim()) return; setKanban((p) => [...p, { id: `k-${Date.now()}`, title: newCard.title.trim(), client: newCard.client.trim() || 'Client Web', column: 'Backlog' }]); setNewCard({ title: '', client: '' }); }} className="px-3.5 py-1.5 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer">+ Add Card</button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {(['Backlog', 'In Progress', 'QA Review', 'Launched'] as const).map((col) => (
                  <div key={col} className="p-2.5 rounded-xl bg-zinc-50 border border-zinc-200 space-y-2">
                    <p className="font-bold text-zinc-800 px-1">{col} ({kanban.filter((c) => c.column === col).length})</p>
                    {kanban.filter((c) => c.column === col).map((c) => (
                      <div key={c.id} className="p-2.5 rounded-lg bg-white border border-zinc-200 space-y-1.5">
                        <p className="font-semibold text-zinc-900">{c.title}</p>
                        <p className="text-[10px] text-zinc-500">{c.client}</p>
                        <div className="flex items-center justify-between pt-1">
                          <select value={c.column} onChange={(e) => setKanban((p) => p.map((x) => (x.id === c.id ? { ...x, column: e.target.value as KanbanCard['column'] } : x)))} className="text-[10px] px-1.5 py-0.5 border border-zinc-200 rounded bg-white">
                            <option>Backlog</option><option>In Progress</option><option>QA Review</option><option>Launched</option>
                          </select>
                          <button type="button" onClick={() => setKanban((p) => p.filter((x) => x.id !== c.id))} className="text-red-500 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
              <div className="p-3.5 rounded-xl border border-[#DDD6FE] bg-[#F5F3FF] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#2E1065]">Pre-Launch QA Audit</span>
                  <span className="font-mono font-bold text-[#4C1D95]">{qaPct}% Ready</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {Object.keys(qaChecks).map((k) => (
                    <label key={k} className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={qaChecks[k]} onChange={() => setQaChecks((p) => ({ ...p, [k]: !p[k] }))} />
                      <span>{k}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 7. MARKETING & SOCIAL SUITE */}
          {activeApp === 'marketing' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <label className="block"><span className="text-zinc-500">Budget (₦)</span><input type="number" value={roiForm.budget} onChange={(e) => setRoiForm({ ...roiForm, budget: Number(e.target.value) || 0 })} className="w-full mt-1 px-2.5 py-1.5 border border-zinc-300 rounded font-mono" /></label>
                <label className="block"><span className="text-zinc-500">CPC (₦)</span><input type="number" value={roiForm.cpc} onChange={(e) => setRoiForm({ ...roiForm, cpc: Number(e.target.value) || 1 })} className="w-full mt-1 px-2.5 py-1.5 border border-zinc-300 rounded font-mono" /></label>
                <label className="block"><span className="text-zinc-500">Conv %</span><input type="number" step="0.5" value={roiForm.convPct} onChange={(e) => setRoiForm({ ...roiForm, convPct: Number(e.target.value) || 0 })} className="w-full mt-1 px-2.5 py-1.5 border border-zinc-300 rounded font-mono" /></label>
                <label className="block"><span className="text-zinc-500">Avg Sale (₦)</span><input type="number" value={roiForm.avgSale} onChange={(e) => setRoiForm({ ...roiForm, avgSale: Number(e.target.value) || 0 })} className="w-full mt-1 px-2.5 py-1.5 border border-zinc-300 rounded font-mono" /></label>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg"><span className="text-zinc-500 block">Est. Clicks</span><span className="font-mono text-base font-bold">{roiClicks.toLocaleString()}</span></div>
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg"><span className="text-zinc-500 block">Est. Sales</span><span className="font-mono text-base font-bold">{roiLeads}</span></div>
                <div className="p-3 bg-[#F5F3FF] border border-[#DDD6FE] rounded-lg"><span className="text-[#4C1D95] block">Revenue</span><span className="font-mono text-base font-bold">{formatCurrency(roiRevenue, 'NGN')}</span></div>
                <div className={`p-3 rounded-lg border ${roiPct >= 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-red-50 border-red-200 text-red-800'}`}><span className="block">Projected ROI</span><span className="font-mono text-base font-bold">{roiPct >= 0 ? `+${roiPct}%` : `${roiPct}%`}</span></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <input value={newPost.day} onChange={(e) => setNewPost({ ...newPost, day: e.target.value })} placeholder="Day" className="w-20 px-2.5 py-1.5 border border-zinc-300 rounded" />
                <select value={newPost.platform} onChange={(e) => setNewPost({ ...newPost, platform: e.target.value as SocialPost['platform'] })} className="px-2.5 py-1.5 border border-zinc-300 rounded bg-white">
                  <option>Instagram</option><option>LinkedIn</option><option>Facebook</option><option>TikTok</option><option>X</option>
                </select>
                <input value={newPost.topic} onChange={(e) => setNewPost({ ...newPost, topic: e.target.value })} placeholder="Content topic / caption brief" className="flex-1 min-w-[180px] px-2.5 py-1.5 border border-zinc-300 rounded" />
                <button type="button" onClick={() => { if (!newPost.topic.trim()) return; setSocialPosts((p) => [...p, { id: `sp-${Date.now()}`, ...newPost, status: 'Draft' }]); setNewPost({ day: 'Thu', platform: 'Instagram', topic: '' }); }} className="px-3 py-1.5 bg-[#4C1D95] text-white font-semibold rounded cursor-pointer">+ Schedule</button>
              </div>
              <div className="divide-y divide-zinc-100 border border-zinc-200 rounded-xl">
                {socialPosts.map((s) => (
                  <div key={s.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                    <div><span className="font-bold text-[#4C1D95]">{s.day} · {s.platform}</span> <span className="text-zinc-800 ml-1.5">{s.topic}</span></div>
                    <div className="flex items-center gap-2">
                      <select value={s.status} onChange={(e) => setSocialPosts((p) => p.map((x) => (x.id === s.id ? { ...x, status: e.target.value as SocialPost['status'] } : x)))} className="px-2 py-0.5 border border-zinc-300 rounded bg-white">
                        <option>Draft</option><option>Scheduled</option><option>Published</option>
                      </select>
                      <button type="button" onClick={() => setSocialPosts((p) => p.filter((x) => x.id !== s.id))} className="text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. BRAND & DESIGN STUDIO */}
          {activeApp === 'brand_studio' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="space-y-3">
                <input value={brandSpec.name} onChange={(e) => setBrandSpec({ ...brandSpec, name: e.target.value })} placeholder="Brand Name" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                <div className="grid grid-cols-3 gap-2">
                  <label className="block"><span className="text-zinc-500">Primary</span><input type="color" value={brandSpec.primary} onChange={(e) => setBrandSpec({ ...brandSpec, primary: e.target.value })} className="w-full h-9 mt-1 rounded border border-zinc-300 cursor-pointer" /></label>
                  <label className="block"><span className="text-zinc-500">Accent</span><input type="color" value={brandSpec.accent} onChange={(e) => setBrandSpec({ ...brandSpec, accent: e.target.value })} className="w-full h-9 mt-1 rounded border border-zinc-300 cursor-pointer" /></label>
                  <label className="block"><span className="text-zinc-500">Surface</span><input type="color" value={brandSpec.surface} onChange={(e) => setBrandSpec({ ...brandSpec, surface: e.target.value })} className="w-full h-9 mt-1 rounded border border-zinc-300 cursor-pointer" /></label>
                </div>
                <div className="p-3 rounded-lg bg-zinc-50 border border-zinc-200 space-y-1">
                  <p className="font-bold text-zinc-800">Standard Export Specs</p>
                  <p>Logo: SVG + Transparent PNG (Light/Dark)</p>
                  <p>IG Post: 1080×1080px · Story/Reel: 1080×1920px</p>
                  <p>Print Flyer/Card: 300 DPI CMYK PDF (3mm bleed)</p>
                </div>
                <button type="button" onClick={() => exportPdfReport(`Brand-Spec-${brandSpec.name}`, `Brand: ${brandSpec.name}\nPrimary: ${brandSpec.primary}\nAccent: ${brandSpec.accent}\nSurface: ${brandSpec.surface}\nHeadings: ${brandSpec.headingFont}\nBody: ${brandSpec.bodyFont}`)} className="px-4 py-2 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer inline-flex items-center gap-1.5"><FileDown className="w-3.5 h-3.5" /> Export Creative Brief PDF</button>
              </div>
              <div className="rounded-xl p-6 border border-zinc-200 flex flex-col justify-between min-h-[200px]" style={{ backgroundColor: brandSpec.surface }}>
                <span className="inline-block w-fit px-2.5 py-1 rounded text-[10px] font-bold uppercase text-white" style={{ backgroundColor: brandSpec.primary }}>Live Brand Card</span>
                <div>
                  <h4 className="text-2xl font-bold" style={{ color: brandSpec.primary }}>{brandSpec.name}</h4>
                  <p className="text-xs text-zinc-600 mt-1">{brandSpec.industry} · {brandSpec.headingFont} / {brandSpec.bodyFont}</p>
                </div>
                <div className="h-2 rounded-full" style={{ backgroundColor: brandSpec.accent }} />
              </div>
            </div>
          )}

          {/* 9. COPYWRITING STUDIO */}
          {activeApp === 'copy_studio' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2.5">
                <div className="flex flex-wrap gap-1.5">
                  {(['PAS', 'AIDA', 'Sales Email', 'WhatsApp Broadcast'] as const).map((fw) => (
                    <button key={fw} type="button" onClick={() => setCopyCfg({ ...copyCfg, framework: fw })} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${copyCfg.framework === fw ? 'bg-[#4C1D95] text-white' : 'bg-zinc-100 text-zinc-700'}`}>{fw}</button>
                  ))}
                </div>
                <input value={copyCfg.offer} onChange={(e) => setCopyCfg({ ...copyCfg, offer: e.target.value })} placeholder="Offer / Product" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                <input value={copyCfg.audience} onChange={(e) => setCopyCfg({ ...copyCfg, audience: e.target.value })} placeholder="Target Audience" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                <input value={copyCfg.pain} onChange={(e) => setCopyCfg({ ...copyCfg, pain: e.target.value })} placeholder="Main Pain Point" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                <input value={copyCfg.benefit} onChange={(e) => setCopyCfg({ ...copyCfg, benefit: e.target.value })} placeholder="Key Outcome" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                <input value={copyCfg.price} onChange={(e) => setCopyCfg({ ...copyCfg, price: e.target.value })} placeholder="Price" className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
              </div>
              <div className="space-y-2.5 flex flex-col">
                <pre className="flex-1 p-4 bg-zinc-950 text-zinc-100 rounded-xl font-mono text-[11px] whitespace-pre-wrap">{copyOutput}</pre>
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>{copyOutput.split(/\s+/).length} words · {copyOutput.length} chars</span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => copyText(copyOutput, 'copy')} className="px-3 py-1.5 border border-zinc-300 rounded font-semibold cursor-pointer">Copy</button>
                    <button type="button" onClick={() => exportPdfReport(`Copy-${copyCfg.offer}`, copyOutput)} className="px-3 py-1.5 bg-[#4C1D95] text-white rounded font-semibold cursor-pointer">PDF</button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 10. E-COMMERCE MULTI-SKU PROFIT LEDGER */}
          {activeApp === 'ecommerce' && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 bg-zinc-50 border border-zinc-200 rounded-lg"><span className="text-zinc-500 block">Monthly Orders</span><span className="font-mono text-base font-bold">{skuTotals.units}</span></div>
                <div className="p-3 bg-[#F5F3FF] border border-[#DDD6FE] rounded-lg"><span className="text-[#4C1D95] block">Portfolio Revenue</span><span className="font-mono text-base font-bold">{formatCurrency(Math.round(skuTotals.revenue), 'NGN')}</span></div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg"><span className="text-emerald-800 block">Total Net Profit</span><span className="font-mono text-base font-bold text-emerald-800">{formatCurrency(Math.round(skuTotals.profit), 'NGN')}</span></div>
              </div>
              <div className="overflow-x-auto border border-zinc-200 rounded-xl">
                <table className="w-full text-left">
                  <thead className="bg-zinc-50 text-zinc-600">
                    <tr><th className="p-2.5">SKU</th><th className="p-2.5">Price</th><th className="p-2.5">Costs+Fee</th><th className="p-2.5">Profit/Unit</th><th className="p-2.5">Margin</th><th className="p-2.5">Units</th><th className="p-2.5"></th></tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 font-mono">
                    {skus.map((s) => {
                      const fee = s.price * (s.feePct / 100);
                      const unitCostTotal = s.cost + s.shipping + s.adCost + fee;
                      const unitProfit = s.price - unitCostTotal;
                      const margin = s.price > 0 ? (unitProfit / s.price) * 100 : 0;
                      return (
                        <tr key={s.id}>
                          <td className="p-2.5 font-sans font-semibold">{s.name}</td>
                          <td className="p-2.5">{formatCurrency(s.price, 'NGN')}</td>
                          <td className="p-2.5">{formatCurrency(Math.round(unitCostTotal), 'NGN')}</td>
                          <td className={`p-2.5 font-bold ${unitProfit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{formatCurrency(Math.round(unitProfit), 'NGN')}</td>
                          <td className="p-2.5">{margin.toFixed(1)}%</td>
                          <td className="p-2.5">{s.monthlyUnits}</td>
                          <td className="p-2.5"><button type="button" onClick={() => setSkus((p) => p.filter((x) => x.id !== s.id))} className="text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <input placeholder="Product Name" value={newSku.name} onChange={(e) => setNewSku({ ...newSku, name: e.target.value })} className="px-2 py-1.5 border border-zinc-300 rounded col-span-2" />
                <input type="number" placeholder="Price" value={newSku.price} onChange={(e) => setNewSku({ ...newSku, price: e.target.value })} className="px-2 py-1.5 border border-zinc-300 rounded font-mono" />
                <input type="number" placeholder="COGS" value={newSku.cost} onChange={(e) => setNewSku({ ...newSku, cost: e.target.value })} className="px-2 py-1.5 border border-zinc-300 rounded font-mono" />
                <input type="number" placeholder="Units" value={newSku.monthlyUnits} onChange={(e) => setNewSku({ ...newSku, monthlyUnits: e.target.value })} className="px-2 py-1.5 border border-zinc-300 rounded font-mono" />
                <button type="button" onClick={() => { if (!newSku.name.trim()) return; setSkus((p) => [...p, { id: `sku-${Date.now()}`, name: newSku.name.trim(), price: Number(newSku.price) || 0, cost: Number(newSku.cost) || 0, shipping: Number(newSku.shipping) || 0, adCost: Number(newSku.adCost) || 0, feePct: Number(newSku.feePct) || 0, monthlyUnits: Number(newSku.monthlyUnits) || 0 }]); setNewSku({ ...newSku, name: '' }); }} className="px-3 py-1.5 bg-[#4C1D95] text-white font-semibold rounded cursor-pointer">+ Add SKU</button>
              </div>
            </div>
          )}

          {/* 11. COMMS, LANGUAGE & TRAINING STUDIO */}
          {activeApp === 'comms_training' && (
            <div className="space-y-4 text-xs">
              <div className="flex flex-wrap gap-1.5">
                <button type="button" onClick={() => setCommTab('clarity')} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${commTab === 'clarity' ? 'bg-[#4C1D95] text-white' : 'bg-zinc-100 text-zinc-700'}`}>English Clarity Studio</button>
                <button type="button" onClick={() => setCommTab('study')} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${commTab === 'study' ? 'bg-[#4C1D95] text-white' : 'bg-zinc-100 text-zinc-700'}`}>Tutoring &amp; Study Scheduler</button>
                <button type="button" onClick={() => setCommTab('cv')} className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${commTab === 'cv' ? 'bg-[#4C1D95] text-white' : 'bg-zinc-100 text-zinc-700'}`}>CV &amp; Career Roadmap</button>
              </div>
              {commTab === 'clarity' && (
                <div className="space-y-3">
                  <textarea rows={4} value={clarityDraft} onChange={(e) => setClarityDraft(e.target.value)} className="w-full px-3 py-2 border border-zinc-300 rounded-lg" />
                  <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg bg-zinc-50 border border-zinc-200">
                    <span className="font-bold text-[#4C1D95]">Clarity Score: {clarityScore}/100</span>
                    <span>{clarityWords} words</span>
                    <span className={clarityFound.length ? 'text-amber-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                      {clarityFound.length ? `Weak words detected: ${clarityFound.join(', ')}` : 'Clean executive tone!'}
                    </span>
                    <button type="button" onClick={() => setClarityDraft((t) => FILLER_WORDS.reduce((acc, w) => acc.replace(new RegExp(`\\b${w}\\b`, 'gi'), ''), t).replace(/\s{2,}/g, ' ').trim())} className="ml-auto px-2.5 py-1 bg-[#4C1D95] text-white font-semibold rounded inline-flex items-center gap-1 cursor-pointer">
                      <RotateCcw className="w-3 h-3" /> Auto-Clean Draft
                    </button>
                  </div>
                </div>
              )}
              {commTab === 'study' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input value={studyCfg.track} onChange={(e) => setStudyCfg({ ...studyCfg, track: e.target.value })} className="px-3 py-2 border border-zinc-300 rounded-lg" />
                    <input type="number" min={1} max={16} value={studyCfg.weeks} onChange={(e) => setStudyCfg({ ...studyCfg, weeks: Number(e.target.value) || 4 })} className="px-3 py-2 border border-zinc-300 rounded-lg" />
                    <input type="number" min={1} max={30} value={studyCfg.hoursPerWeek} onChange={(e) => setStudyCfg({ ...studyCfg, hoursPerWeek: Number(e.target.value) || 4 })} className="px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <pre className="p-4 bg-zinc-950 text-zinc-100 rounded-xl font-mono text-[11px] whitespace-pre-wrap">
                    {`STUDY PLAN: ${studyCfg.track} (${studyCfg.weeks * studyCfg.hoursPerWeek} Total Hrs)\n` +
                      Array.from({ length: Math.min(16, Math.max(1, studyCfg.weeks)) }, (_, i) => `Week ${i + 1}: ${i === 0 ? 'Foundations & setup' : i === studyCfg.weeks - 1 ? 'Capstone & assessment' : `Applied practice (${studyCfg.hoursPerWeek} hrs)`}`).join('\n')}
                  </pre>
                </div>
              )}
              {commTab === 'cv' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input value={cvCfg.role} onChange={(e) => setCvCfg({ ...cvCfg, role: e.target.value })} placeholder="Target Role" className="px-3 py-2 border border-zinc-300 rounded-lg" />
                    <input value={cvCfg.skills} onChange={(e) => setCvCfg({ ...cvCfg, skills: e.target.value })} placeholder="Skills (comma-separated)" className="px-3 py-2 border border-zinc-300 rounded-lg" />
                  </div>
                  <pre className="p-4 bg-zinc-950 text-zinc-100 rounded-xl font-mono text-[11px] whitespace-pre-wrap">
                    {`EXECUTIVE SUMMARY:\nDedicated ${cvCfg.role} proficient in ${cvCfg.skills}. Focused on dependable service delivery, measurable KPIs, and clear stakeholder communication.\n\n30-60-90 DAY PLAN:\n- Days 1-30: Core audit & 2 portfolio deliverables\n- Days 31-60: Applied client work & profile optimization\n- Days 61-90: Strategic outreach & career conversion`}
                  </pre>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
