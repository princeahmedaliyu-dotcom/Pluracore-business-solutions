import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Mail,
  MessageSquare,
} from 'lucide-react';
import { addDoc, collection } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { PLURACORE_ASSETS } from '../data/defaults';
import {
  AUTHORSHIP_LINE,
  BRAND_SUPPORTING_STATEMENT,
  BRAND_TAGLINE,
  CORE_DIVISIONS,
  CV_INTERNATIONAL_FORMATS,
  HOME_FAQS,
  SELECTED_PROJECTS,
  SOFTWARE_PRODUCTS,
  SoftwareStatus,
} from '../data/divisions';

const STATUS_STYLE: Record<SoftwareStatus, { label: string; className: string }> = {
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

export const HomePage: React.FC = () => {
  const { settings, courses, profile: user, navigate, notify: showToast } = usePlatform();
  const [openFaq, setOpenFaq] = useState<string>(HOME_FAQS[0].id);

  // Consultation / enquiry form state
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [topic, setTopic] = useState('Business Solutions & Consulting');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState('');

  const featuredCourses = courses.filter((c) => c.published).slice(0, 4);

  const handleEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !email.trim() || !message.trim()) {
      showToast('Please provide your name, email address, and enquiry message.', 'error');
      return;
    }
    setSubmitting(true);
    setSubmittedNotice('');
    try {
      await addDoc(collection(db, 'supportTickets'), {
        userId: user?.uid || '',
        name: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        category: topic,
        subject: `Consultation Enquiry: ${topic}`,
        message: message.trim(),
        channel: 'contact_form',
        recipientEmail: settings.officialEmail,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
      await fetch('/api/contact/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          category: topic,
          subject: `Consultation Enquiry: ${topic}`,
          message: message.trim(),
          channel: 'contact_form',
        }),
      }).catch(() => null);

      setSubmittedNotice(
        `Thank you. Your consultation request has been received and logged for ${settings.officialEmail}.`
      );
      setMessage('');
      showToast('Consultation request submitted.', 'success');
    } catch {
      showToast('Unable to submit enquiry right now. Please reach us by email or WhatsApp.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#FAFAFC] text-[#18122B]">
      {/* 1. HERO SECTION */}
      <section className="relative bg-[#18122B] text-white overflow-hidden">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-25"
          style={{ backgroundImage: `url(${settings.heroImageUrl || PLURACORE_ASSETS.hero})` }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#18122B]/95 via-[#2E1065]/90 to-[#18122B]/95"
          aria-hidden="true"
        />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28">
          <div className="max-w-3xl space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E5C97B]">
              Pluracore Business Solutions
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              {BRAND_TAGLINE}
            </h1>
            <p className="text-base sm:text-lg text-zinc-200 leading-relaxed max-w-2xl">
              {BRAND_SUPPORTING_STATEMENT}
            </p>
            <div className="flex flex-wrap gap-3.5 pt-2">
              <button
                onClick={() => navigate('services')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#C9A24B] text-[#18122B] text-sm font-bold rounded-lg hover:bg-[#E5C97B] transition-colors cursor-pointer"
              >
                Explore Our Services
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => navigate('contact')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-white text-[#18122B] text-sm font-bold rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                Get a Business Consultation
              </button>
              <button
                onClick={() => navigate('academy')}
                className="inline-flex items-center gap-2 px-6 py-3 border border-white/30 text-white text-sm font-semibold rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
              >
                Discover Our Academy
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. BRIEF INTRO */}
      <section className="bg-white border-b border-zinc-200/80 py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95] mb-2">
              Who We Are
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18122B]">
              One practical partner for skills, software, strategy, and growth.
            </h2>
          </div>
          <div className="lg:col-span-7 space-y-4 text-sm sm:text-base text-zinc-600 leading-relaxed">
            <p>
              Pluracore Business Solutions serves individuals, entrepreneurs, startups, established
              businesses, and organizations across Nigeria and international markets. Directed by{' '}
              <span className="font-semibold text-[#18122B]">{AUTHORSHIP_LINE}</span>, we focus on
              dependable execution, honest status reporting, and practical outcomes.
            </p>
            <div className="pt-1">
              <button
                onClick={() => navigate('about')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4C1D95] hover:underline cursor-pointer"
              >
                Read more about Pluracore
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 3. SEVEN CORE SERVICE DIVISIONS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
              Our 7 Core Divisions
            </p>
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#18122B]">
              Built around the capabilities individuals and businesses actually need.
            </h2>
          </div>
          <button
            onClick={() => navigate('services')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4C1D95] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            View All Services
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {CORE_DIVISIONS.map((div) => (
            <button
              key={div.id}
              onClick={() => navigate(div.route)}
              className="group text-left bg-white border border-zinc-200 hover:border-[#4C1D95]/50 rounded-xl p-6 flex flex-col space-y-4 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-[#4C1D95]">
                <span>Division {div.code}</span>
                <ArrowRight className="w-4 h-4 text-zinc-400 group-hover:text-[#4C1D95] group-hover:translate-x-0.5 transition-all" />
              </div>
              <h3 className="text-lg font-bold text-[#18122B]">{div.title}</h3>
              <p className="text-sm text-zinc-600 leading-relaxed flex-1">{div.summary}</p>
            </button>
          ))}
        </div>
      </section>

      {/* 4. FEATURED SOFTWARE & DIGITAL PRODUCTS */}
      <section className="bg-white border-y border-zinc-200/80 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
                Software & Digital Products
              </p>
              <h2 className="text-3xl font-bold tracking-tight text-[#18122B]">
                Practical software with transparent availability.
              </h2>
              <p className="text-sm text-zinc-600">
                Every item clearly shows whether it is already Developed, In Development, or
                Available on Request.
              </p>
            </div>
            <button
              onClick={() => navigate('software')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4C1D95] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Explore Software Catalog
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {SOFTWARE_PRODUCTS.slice(0, 6).map((item) => {
              const st = STATUS_STYLE[item.status];
              return (
                <article
                  key={item.id}
                  className="bg-[#FAFAFC] border border-zinc-200 rounded-xl p-6 flex flex-col space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-zinc-500 font-medium">{item.category}</span>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold border rounded-md whitespace-nowrap ${st.className}`}
                    >
                      {st.label}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#18122B]">{item.title}</h3>
                  <p className="text-xs text-zinc-600 leading-relaxed flex-1">{item.summary}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. WEBSITE DEVELOPMENT & PORTFOLIO */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6">
            <div className="aspect-[16/10] rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100">
              <img
                src={PLURACORE_ASSETS.webStudio}
                alt="Responsive website design and development showcase"
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
          </div>
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
              Website Design & Development
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-[#18122B]">
              Clean, responsive, and accessible websites built for real business credibility.
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
              We build corporate websites, e-commerce stores, portfolios, academy sites, landing
              pages, and web application interfaces—and redesign or maintain existing websites with
              SEO and security fundamentals.
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm text-zinc-700">
              {[
                'Business & corporate sites',
                'E-commerce & booking flows',
                'Mobile-first responsive builds',
                'Performance & accessibility',
                'Technical SEO foundations',
                'Ongoing updates & maintenance',
              ].map((pt) => (
                <li key={pt} className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#4C1D95] shrink-0" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={() => navigate('web-development')}
                className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg hover:bg-[#3B0764] transition-colors cursor-pointer"
              >
                Explore Web Development
              </button>
              <button
                onClick={() => navigate('portfolio')}
                className="px-5 py-2.5 border border-zinc-300 text-[#18122B] text-sm font-semibold rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                View Portfolio
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 6. ACADEMY & TRAINING HIGHLIGHT */}
      <section className="bg-[#18122B] text-white py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#E5C97B]">
                Pluracore Academy
              </p>
              <h2 className="text-3xl font-bold tracking-tight">
                Practical skills training & structured learning resources.
              </h2>
              <p className="text-sm text-zinc-300">
                Authored and facilitated by {AUTHORSHIP_LINE}.
              </p>
            </div>
            <button
              onClick={() => navigate('academy')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#E5C97B] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Discover Our Academy
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {featuredCourses.map((course) => (
              <div
                key={course.id}
                className="bg-white/5 border border-white/15 rounded-xl p-5 flex flex-col space-y-3"
              >
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#E5C97B]">
                  {course.category}
                </span>
                <h3 className="text-base font-bold text-white leading-snug">{course.title}</h3>
                <p className="text-xs text-zinc-300 leading-relaxed flex-1">{course.summary}</p>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs text-zinc-300">
                  <span>{course.duration}</span>
                  <span>{course.level}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7. CV, PORTFOLIO & INTERVIEW PREPARATION */}
      <section className="bg-white border-b border-zinc-200/80 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
              Career Services
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-[#18122B]">
              CV, Résumé, Portfolio & Interview Preparation
            </h2>
            <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
              We craft clear, ATS-ready CVs, executive and academic formats, LinkedIn profiles,
              cover letters, and online portfolios aligned with employer conventions across key
              international markets—paired with focused mock interview coaching.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
              {CV_INTERNATIONAL_FORMATS.map((fmt) => (
                <div
                  key={fmt.id}
                  className="px-3 py-2 bg-[#FAFAFC] border border-zinc-200 rounded-lg text-xs font-semibold text-[#18122B]"
                >
                  {fmt.region}
                </div>
              ))}
            </div>
            <p className="text-xs text-zinc-500 leading-relaxed">
              Note: CV and résumé formats vary by country and employer. Professional career
              services improve clarity and presentation, but do not guarantee employment.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <button
                onClick={() => navigate('cv-services')}
                className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg hover:bg-[#3B0764] transition-colors cursor-pointer"
              >
                CV & Portfolio Services
              </button>
              <button
                onClick={() => navigate('interview-training')}
                className="px-5 py-2.5 border border-zinc-300 text-[#18122B] text-sm font-semibold rounded-lg hover:bg-zinc-100 transition-colors cursor-pointer"
              >
                Interview Training
              </button>
            </div>
          </div>
          <div className="lg:col-span-6">
            <div className="aspect-[16/10] rounded-xl overflow-hidden border border-zinc-200 bg-zinc-100">
              <img
                src={PLURACORE_ASSETS.careerHq}
                alt="Executive career coaching and interview preparation"
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 8. BUSINESS CONSULTING & ANALYTICS HIGHLIGHT */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[16/9] bg-zinc-100 overflow-hidden">
              <img
                src={PLURACORE_ASSETS.consultingHq}
                alt="Business consulting and strategy team"
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
                Division B
              </p>
              <h3 className="text-xl font-bold text-[#18122B]">Business Solutions & Consulting</h3>
              <p className="text-sm text-zinc-600 leading-relaxed flex-1">
                Growth strategy, business plans, startup support, SOP documentation, customer
                service workflows, CRM systems, and digital transformation guidance.
              </p>
              <button
                onClick={() => navigate('business-solutions')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4C1D95] hover:underline pt-1 cursor-pointer"
              >
                Explore Consulting
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="bg-white border border-zinc-200 rounded-xl overflow-hidden flex flex-col">
            <div className="aspect-[16/9] bg-zinc-100 overflow-hidden">
              <img
                src={PLURACORE_ASSETS.softwareHq}
                alt="Business analytics and executive reporting studio"
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
            <div className="p-6 sm:p-8 flex-1 flex flex-col space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
                Division G
              </p>
              <h3 className="text-xl font-bold text-[#18122B]">
                Business Analytics & Data Intelligence
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed flex-1">
                Performance dashboards, sales and revenue analysis, customer satisfaction reporting,
                KPI monitoring, forecasting support, and spreadsheet automation.
              </p>
              <button
                onClick={() => navigate('business-analytics')}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4C1D95] hover:underline pt-1 cursor-pointer"
              >
                Explore Business Analytics
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 9. SELECTED PROJECTS (HONESTLY FRAMED) */}
      <section className="bg-white border-y border-zinc-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
                Selected Projects
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18122B]">
                Verifiable systems we operate and build.
              </h2>
            </div>
            <button
              onClick={() => navigate('portfolio')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#4C1D95] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Portfolio
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {SELECTED_PROJECTS.map((proj) => (
              <div
                key={proj.id}
                className="bg-[#FAFAFC] border border-zinc-200 rounded-xl p-6 space-y-3"
              >
                <span className="inline-block text-[11px] font-semibold px-2 py-0.5 bg-white border border-zinc-200 rounded text-zinc-700">
                  {proj.status}
                </span>
                <h3 className="text-base font-bold text-[#18122B]">{proj.title}</h3>
                <p className="text-xs text-zinc-600 leading-relaxed">{proj.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 10. CONSULTATION / ENQUIRY FORM */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
              Consultation & Enquiries
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-[#18122B]">
              Let us discuss how Pluracore can support your goals.
            </h2>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Send a message directly to our management desk for consulting, software development,
              websites, analytics, CV services, interview coaching, or academy enrollment.
            </p>
            <div className="pt-2 space-y-2.5 text-sm text-zinc-700">
              <a
                href={`mailto:${settings.officialEmail}`}
                className="flex items-center gap-2.5 hover:text-[#4C1D95]"
              >
                <Mail className="w-4 h-4 text-[#C9A24B]" />
                <span>{settings.officialEmail}</span>
              </a>
              <a
                href={`https://wa.me/${settings.whatsappNumber.replace(/[^\d]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2.5 hover:text-[#4C1D95]"
              >
                <MessageSquare className="w-4 h-4 text-[#C9A24B]" />
                <span>{settings.whatsappNumber}</span>
              </a>
            </div>
          </div>

          <form
            onSubmit={handleEnquiry}
            className="lg:col-span-7 bg-white border border-zinc-200 rounded-xl p-6 sm:p-8 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Your full name"
                  className="w-full px-3.5 py-2.5 border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Phone / WhatsApp (Optional)
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+234..."
                  className="w-full px-3.5 py-2.5 border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Service Division
                </label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-zinc-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
                >
                  <option>Business Solutions & Consulting</option>
                  <option>Software Development & Digital Products</option>
                  <option>Website Design & Development</option>
                  <option>Pluracore Academy</option>
                  <option>CV, Résumé & Portfolio Services</option>
                  <option>Interview Training & Career Preparation</option>
                  <option>Business Analytics & Data Intelligence</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-700 mb-1.5">Message</label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us about your project, goals, or training interest..."
                className="w-full px-3.5 py-2.5 border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]/30 focus:border-[#4C1D95]"
              />
            </div>
            {submittedNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                {submittedNotice}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg hover:bg-[#3B0764] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting ? 'Submitting...' : 'Get a Business Consultation'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>
      </section>

      {/* 11. FAQ ACCORDION */}
      <section className="bg-white border-t border-zinc-200/80 py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="space-y-2 text-center">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4C1D95]">
              Frequently Asked Questions
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#18122B]">
              Clear answers before you begin.
            </h2>
          </div>

          <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl bg-[#FAFAFC]">
            {HOME_FAQS.map((faq) => {
              const isOpen = openFaq === faq.id;
              return (
                <div key={faq.id}>
                  <button
                    onClick={() => setOpenFaq(isOpen ? '' : faq.id)}
                    className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-[#18122B] hover:text-[#4C1D95] cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 shrink-0 text-[#4C1D95]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 shrink-0 text-zinc-400" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 text-sm text-zinc-600 leading-relaxed">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
};
