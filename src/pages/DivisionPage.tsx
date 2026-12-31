import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Mail,
  MessageSquare,
  Calendar,
  BookOpen,
  FileText,
  Globe,
  ShieldCheck,
  Briefcase,
  Layers,
  BarChart3,
} from 'lucide-react';
import { addDoc, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import {
  AUTHORSHIP_LINE,
  CORE_DIVISIONS,
  CV_INTERNATIONAL_FORMATS,
  CV_SPECIALTY_TYPES,
  INSIGHT_ARTICLES,
  PRIVACY_POLICY_SECTIONS,
  SELECTED_PROJECTS,
  SOFTWARE_PRODUCTS,
  SoftwareStatus,
  TERMS_OF_SERVICE_SECTIONS,
} from '../data/divisions';
import { AppRoute } from '../types/pluracore';

interface DivisionPageProps {
  route: AppRoute;
}

const SOFTWARE_STATUS_META: Record<SoftwareStatus, { label: string; className: string }> = {
  developed: {
    label: 'Developed',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  in_development: {
    label: 'In Development',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  available_on_request: {
    label: 'Available on Request',
    className: 'bg-purple-50 text-[#4C1D95] border-purple-200',
  },
};

const EnquiryBlock: React.FC<{ defaultTopic: string; heading: string; subheading: string }> = ({
  defaultTopic,
  heading,
  subheading,
}) => {
  const { profile: user, settings, notify: showToast } = usePlatform();
  const [name, setName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [preferredDate, setPreferredDate] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      showToast('Please enter your name, email address, and project or enquiry details.', 'error');
      return;
    }
    setSubmitting(true);
    setSubmittedMsg('');
    try {
      const fullMessage = preferredDate
        ? `Preferred Session/Timeline: ${preferredDate}\n\n${message.trim()}`
        : message.trim();

      await addDoc(collection(db, 'supportTickets'), {
        userId: user?.uid || '',
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        category: defaultTopic,
        subject: `${defaultTopic} Enquiry`,
        message: fullMessage,
        channel: 'contact_form',
        recipientEmail: settings.officialEmail,
        status: 'open',
        createdAt: new Date().toISOString(),
      });

      const res = await fetch('/api/contact/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          category: defaultTopic,
          subject: `${defaultTopic} Enquiry`,
          message: fullMessage,
          channel: 'contact_form',
        }),
      }).catch(() => null);

      const data = res ? await res.json().catch(() => ({})) : {};
      setSubmittedMsg(
        data?.message ||
          `Thank you. Your enquiry has been logged in Pluracore's Desk for ${settings.officialEmail}.`
      );
      setMessage('');
      setPreferredDate('');
      showToast('Enquiry submitted successfully.', 'success');
    } catch {
      showToast('Unable to submit enquiry right now. Please try emailing or WhatsApp.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="py-16 bg-white border-t border-zinc-200/80">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-5 space-y-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
            Start A Conversation
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18122B]">
            {heading}
          </h2>
          <p className="text-sm text-zinc-600 leading-relaxed">{subheading}</p>
          <div className="pt-2 space-y-2.5 text-sm text-zinc-700">
            <a
              href={`mailto:${settings.officialEmail}`}
              className="flex items-center gap-2.5 hover:text-[#4C1D95] transition-colors"
            >
              <Mail className="w-4 h-4 text-[#C9A24B]" />
              <span>{settings.officialEmail}</span>
            </a>
            <a
              href={`https://wa.me/${settings.whatsappNumber.replace(/[^\d]/g, '')}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-2.5 hover:text-[#4C1D95] transition-colors"
            >
              <MessageSquare className="w-4 h-4 text-[#C9A24B]" />
              <span>{settings.whatsappNumber}</span>
            </a>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-[#FAFAFC] border border-zinc-200 rounded-xl p-6 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Full Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Your full name"
                className="w-full px-3.5 py-2.5 bg-white border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Email Address</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 bg-white border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Phone / WhatsApp (Optional)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+234..."
                className="w-full px-3.5 py-2.5 bg-white border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                Preferred Date / Timeline (Optional)
              </label>
              <input
                type="text"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                placeholder="e.g. Next week, Q2 launch"
                className="w-full px-3.5 py-2.5 bg-white border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-700 mb-1.5">How can we help?</label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              required
              placeholder={`Share your goals for ${defaultTopic.toLowerCase()}...`}
              className="w-full px-3.5 py-2.5 bg-white border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
            />
          </div>
          {submittedMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
              {submittedMsg}
            </div>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg hover:bg-[#3B0764] transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Sending...' : 'Submit Enquiry'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </section>
  );
};

export const DivisionPage: React.FC<DivisionPageProps> = ({ route }) => {
  const { navigate, services, addToCart } = usePlatform();

  // Privacy Policy
  if (route === 'privacy') {
    return (
      <div className="bg-[#FAFAFC] min-h-screen py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-3 border-b border-zinc-200 pb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">Legal</p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#18122B]">
              Privacy Policy
            </h1>
            <p className="text-sm text-zinc-600">
              How Pluracore Business Solutions collects, uses, and protects your information.
            </p>
          </div>
          <div className="space-y-6 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
            {PRIVACY_POLICY_SECTIONS.map((sec) => (
              <div key={sec.title} className="space-y-2">
                <h2 className="text-lg font-bold text-[#18122B]">{sec.title}</h2>
                <p className="text-sm text-zinc-600 leading-relaxed">{sec.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Terms of Service
  if (route === 'terms') {
    return (
      <div className="bg-[#FAFAFC] min-h-screen py-16">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-3 border-b border-zinc-200 pb-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">Legal</p>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#18122B]">
              Terms of Service
            </h1>
            <p className="text-sm text-zinc-600">
              Service scope, career service disclaimers, academy usage, and payment guidelines.
            </p>
          </div>
          <div className="space-y-6 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8">
            {TERMS_OF_SERVICE_SECTIONS.map((sec) => (
              <div key={sec.title} className="space-y-2">
                <h2 className="text-lg font-bold text-[#18122B]">{sec.title}</h2>
                <p className="text-sm text-zinc-600 leading-relaxed">{sec.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Projects / Portfolio
  if (route === 'portfolio') {
    return (
      <div className="bg-[#FAFAFC] min-h-screen">
        <section className="bg-[#18122B] text-white py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 max-w-3xl space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E5C97B]">
              Selected Work & Capabilities
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              Honest Portfolio & Active Platforms
            </h1>
            <p className="text-base text-zinc-300 leading-relaxed">
              We showcase only genuine, verifiable platforms built by Pluracore Business Solutions.
              Client websites and software case studies are added exclusively with client consent after handover.
            </p>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {SELECTED_PROJECTS.map((proj) => (
              <article
                key={proj.id}
                className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[16/10] bg-zinc-100 overflow-hidden">
                  <img
                    src={proj.imageUrl}
                    alt={proj.title}
                    className="w-full h-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#4C1D95]">{proj.division}</span>
                      <span className="px-2 py-0.5 bg-zinc-100 text-zinc-700 rounded border border-zinc-200 font-medium whitespace-nowrap">
                        {proj.status}
                      </span>
                    </div>
                    <h2 className="text-lg font-bold text-[#18122B]">{proj.title}</h2>
                  </div>
                  <p className="text-sm text-zinc-600 leading-relaxed flex-1">{proj.summary}</p>
                  <ul className="space-y-1.5 pt-2 border-t border-zinc-100">
                    {proj.scope.map((s) => (
                      <li key={s} className="flex items-center gap-2 text-xs text-zinc-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#4C1D95] shrink-0" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>

        <EnquiryBlock
          defaultTopic="Website or Software Project"
          heading="Discuss Your Next Website or Software Build"
          subheading="Tell us what you are building, your audience, and your preferred launch timeline."
        />
      </div>
    );
  }

  // Insights / Resources
  if (route === 'insights') {
    return (
      <div className="bg-[#FAFAFC] min-h-screen">
        <section className="bg-[#18122B] text-white py-16 sm:py-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#E5C97B]">
              Insights & Practical Resources
            </p>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight max-w-3xl leading-[1.1]">
              Guides for Career Growth, Operations & Digital Decisions
            </h1>
            <p className="text-base text-zinc-300 max-w-2xl leading-relaxed">
              Practical reading prepared by {AUTHORSHIP_LINE}.
            </p>
          </div>
        </section>

        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {INSIGHT_ARTICLES.map((article) => (
              <article
                key={article.id}
                className="bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 flex flex-col space-y-4"
              >
                <div className="flex items-center justify-between gap-3 text-xs text-zinc-500">
                  <span className="font-semibold text-[#4C1D95]">{article.category}</span>
                  <span>{article.readTime}</span>
                </div>
                <h2 className="text-xl font-bold text-[#18122B] leading-snug">{article.title}</h2>
                <p className="text-sm text-zinc-600 leading-relaxed">{article.summary}</p>
                <div className="pt-3 border-t border-zinc-100 space-y-2 flex-1">
                  <p className="text-xs font-semibold text-zinc-800 uppercase tracking-wider">
                    Key Takeaways
                  </p>
                  <ul className="space-y-1.5">
                    {article.keyTakeaways.map((tip) => (
                      <li key={tip} className="flex items-start gap-2 text-sm text-zinc-600">
                        <CheckCircle2 className="w-4 h-4 text-[#C9A24B] shrink-0 mt-0.5" />
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="pt-2 text-xs text-zinc-500">By {article.author}</div>
              </article>
            ))}
          </div>
        </section>

        <EnquiryBlock
          defaultTopic="Academy & Learning Resources"
          heading="Need Guidance on a Specific Topic?"
          subheading="Reach out for a consultation, workshop, or structured learning recommendation."
        />
      </div>
    );
  }

  // Match one of the 6 non-Academy division routes
  const division = CORE_DIVISIONS.find((d) => d.route === route);
  if (!division) {
    return null;
  }

  const matchingServices = services.filter((s) => {
    if (!s.published) return false;
    const text = `${s.title} ${s.shortDescription} ${s.category}`.toLowerCase();
    if (route === 'business-solutions') return s.category === 'Business Services';
    if (route === 'software') return text.includes('software') || text.includes('automation') || text.includes('crm');
    if (route === 'web-development') return text.includes('website') || text.includes('e-commerce');
    if (route === 'cv-services') return text.includes('cv') || text.includes('résumé') || text.includes('portfolio');
    if (route === 'interview-training') return text.includes('interview') || text.includes('communication');
    if (route === 'business-analytics') return text.includes('analytics') || text.includes('data');
    return false;
  });

  const DivisionIcon =
    route === 'business-solutions'
      ? Briefcase
      : route === 'software'
      ? Layers
      : route === 'web-development'
      ? Globe
      : route === 'cv-services'
      ? FileText
      : route === 'interview-training'
      ? Calendar
      : BarChart3;

  return (
    <div className="bg-[#FAFAFC] min-h-screen">
      {/* Division Hero */}
      <section className="bg-[#18122B] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-[#E5C97B]">
              <DivisionIcon className="w-4 h-4" />
              <span>Division {division.code} · {division.shortTitle}</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.1]">
              {division.title}
            </h1>
            <p className="text-base sm:text-lg text-zinc-200 leading-relaxed max-w-2xl">
              {division.summary}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={() => navigate('contact')}
                className="px-5 py-2.5 bg-[#C9A24B] text-[#18122B] text-sm font-bold rounded-lg hover:bg-[#E5C97B] transition-colors cursor-pointer"
              >
                Request Consultation
              </button>
              <button
                onClick={() => navigate('services')}
                className="px-5 py-2.5 border border-white/25 text-white text-sm font-semibold rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                View All Services
              </button>
            </div>
          </div>
          <div className="lg:col-span-5">
            <div className="aspect-[16/10] rounded-xl overflow-hidden border border-white/15 bg-[#2E1065]">
              <img
                src={division.imageUrl}
                alt={division.title}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Core Offerings Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
            What We Deliver
          </p>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18122B]">
            {division.headline}
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {division.offerings.map((item) => (
            <div
              key={item.title}
              className="bg-white border border-zinc-200 rounded-xl p-6 space-y-2.5"
            >
              <h3 className="text-lg font-bold text-[#18122B]">{item.title}</h3>
              <p className="text-sm text-zinc-600 leading-relaxed">{item.description}</p>
            </div>
          ))}
        </div>

        {division.disclaimer && (
          <div className="flex items-start gap-3 p-4 bg-purple-50/70 border border-purple-200 rounded-xl text-xs text-zinc-700 leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-[#4C1D95] shrink-0 mt-0.5" />
            <span>{division.disclaimer}</span>
          </div>
        )}
      </section>

      {/* Division-Specific Software Catalog */}
      {route === 'software' && (
        <section className="bg-white border-y border-zinc-200/80 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
                Transparent Product Status
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18122B]">
                Software & Digital Products Catalog
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {SOFTWARE_PRODUCTS.map((product) => {
                const st = SOFTWARE_STATUS_META[product.status];
                return (
                  <article
                    key={product.id}
                    className="bg-[#FAFAFC] border border-zinc-200 rounded-xl p-6 flex flex-col space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-zinc-500">{product.category}</span>
                      <span
                        className={`px-2.5 py-0.5 text-[11px] font-semibold border rounded-md whitespace-nowrap ${st.className}`}
                      >
                        {st.label}
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-[#18122B]">{product.title}</h3>
                    <p className="text-sm text-zinc-600 leading-relaxed flex-1">{product.summary}</p>
                    <ul className="space-y-1.5 pt-2 border-t border-zinc-200/70">
                      {product.capabilities.map((cap) => (
                        <li key={cap} className="flex items-start gap-2 text-xs text-zinc-700">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#4C1D95] shrink-0 mt-0.5" />
                          <span>{cap}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="text-xs text-zinc-500 pt-1">
                      <span className="font-semibold text-zinc-700">Ideal for:</span> {product.idealFor}
                    </p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Division-Specific CV International Formats */}
      {route === 'cv-services' && (
        <section className="bg-white border-y border-zinc-200/80 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
                International Alignment
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18122B]">
                Country-Aware CV & Résumé Formats
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {CV_INTERNATIONAL_FORMATS.map((fmt) => (
                <div
                  key={fmt.id}
                  className="bg-[#FAFAFC] border border-zinc-200 rounded-xl p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#18122B]">{fmt.region}</h3>
                    <span className="text-xs font-medium text-[#4C1D95]">{fmt.length}</span>
                  </div>
                  <p className="text-xs font-semibold text-zinc-700">{fmt.style}</p>
                  <p className="text-xs text-zinc-600 leading-relaxed">{fmt.notes}</p>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#18122B] uppercase tracking-wider">
                Specialized CV & Portfolio Types
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {CV_SPECIALTY_TYPES.map((specialty) => (
                  <div
                    key={specialty}
                    className="flex items-center gap-2 px-3.5 py-2.5 bg-[#FAFAFC] border border-zinc-200 rounded-lg text-xs font-medium text-zinc-800"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-[#C9A24B] shrink-0" />
                    <span>{specialty}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Related Bookable Services from Live Catalog */}
      {matchingServices.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl sm:text-2xl font-bold text-[#18122B]">
              Related Service Packages
            </h2>
            <button
              onClick={() => navigate('services')}
              className="text-xs font-semibold text-[#4C1D95] hover:underline cursor-pointer"
            >
              Browse Full Catalog
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {matchingServices.slice(0, 6).map((srv) => (
              <div
                key={srv.id}
                className="bg-white border border-zinc-200 rounded-xl p-5 flex flex-col space-y-3"
              >
                <h3 className="text-base font-bold text-[#18122B]">{srv.title}</h3>
                <p className="text-xs text-zinc-600 leading-relaxed flex-1">
                  {srv.shortDescription}
                </p>
                <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#18122B] tabular-nums">
                      {srv.currency} {srv.price.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-zinc-500">{srv.deliveryTime}</p>
                  </div>
                  <button
                    onClick={() =>
                      addToCart({
                        id: srv.id,
                        kind: 'service',
                        title: srv.title,
                        subtitle: srv.category,
                        price: srv.price,
                        currency: srv.currency,
                      })
                    }
                    className="px-3.5 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg hover:bg-[#3B0764] transition-colors cursor-pointer"
                  >
                    Add Service
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Division Enquiry / Booking Block */}
      <EnquiryBlock
        defaultTopic={division.title}
        heading={
          route === 'interview-training'
            ? 'Book Interview Preparation or Mock Session'
            : `Enquire About ${division.title}`
        }
        subheading={
          route === 'interview-training'
            ? 'Share your target role, country, and preferred date so our team can schedule your preparation.'
            : 'Share your goals, timeline, or requirements and our team will respond with clear next steps.'
        }
      />
    </div>
  );
};
