import React, { useState } from 'react';
import {
  Search,
  ArrowRight,
  Play,
  Globe,
  CheckCircle2,
  BookOpen,
  FileText,
  Layers,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { Modal, SafeImage } from '../components/BrandUI';
import { DirectContactDesk } from '../components/DirectContactDesk';
import { formatCurrency, safeExternalUrl } from '../lib/format';
import { PromoVideoConfig } from '../types/pluracore';

export const HomePage: React.FC = () => {
  const {
    settings,
    extensions,
    services,
    products,
    courses,
    navigate,
    openAuthModal,
    addToCart,
  } = usePlatform();

  const [domainInput, setDomainInput] = useState('');
  const [activeVideo, setActiveVideo] = useState<PromoVideoConfig | null>(null);
  const [activeFlyer, setActiveFlyer] = useState<{ title: string; subtitle: string; src: string } | null>(null);

  const promotionalFlyers = [
    {
      title: 'Pluracore Business Solutions — Brand Campaign',
      subtitle: 'Empowering Businesses. Connecting Talent. Delivering Excellence.',
      src: '/assets/aistudio/Screenshot_20261208_095934_a5355b59.jpg',
    },
    {
      title: 'Smart Solutions. Exceptional People. Stronger Businesses.',
      subtitle: 'Official Corporate Promotional Flyer',
      src: '/assets/aistudio/FB_IMG_1796713296091_64293412.jpg',
    },
  ];

  const featuredExts = extensions.filter((e) => e.active && e.featured).slice(0, 6);
  const featuredServices = services.filter((s) => s.published && s.featured).slice(0, 6);
  const featuredProducts = products.filter((p) => p.published).slice(0, 4);
  const featuredCourses = courses.filter((c) => c.published).slice(0, 6);
  const sortedVideos = [...settings.promoVideos].sort((a, b) => a.displayOrder - b.displayOrder);

  const handleQuickDomainSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (domainInput.trim()) {
      sessionStorage.setItem('pluracore_pending_domain_query', domainInput.trim());
    }
    navigate('domains');
  };

  const heroSection = (
    <section key="hero" className="bg-white border-b border-zinc-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wide text-[#4C1D95] mb-4">
              {settings.tagline}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-zinc-900 leading-[1.08] text-balance">
              {settings.heroHeadline}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-zinc-600 leading-relaxed max-w-xl">
              {settings.heroDescription}
            </p>

            {/* Inline Domain Search Bar */}
            <form
              onSubmit={handleQuickDomainSearch}
              className="mt-8 flex flex-col sm:flex-row gap-2.5 max-w-xl"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder="Find your domain name (e.g. yourcompany.com.ng)"
                  className="w-full pl-10 pr-4 py-3 text-sm bg-white border border-zinc-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4C1D95] text-zinc-900"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-3 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Check Domain
              </button>
            </form>

            {/* 4 Required Hero CTAs with clear single primary hierarchy */}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                onClick={() => navigate('domains')}
                className="px-4 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Register a Domain
              </button>
              <button
                onClick={() => navigate('services')}
                className="px-4 py-2.5 bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-300 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Explore Our Services
              </button>
              <button
                onClick={() => navigate('academy')}
                className="px-4 py-2.5 bg-white hover:bg-zinc-50 text-zinc-900 border border-zinc-300 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                Join Our Academy
              </button>
              <button
                onClick={() => openAuthModal('customer')}
                className="px-3 py-2.5 text-sm font-semibold text-[#4C1D95] hover:text-[#3B0764] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                Create an Account
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-zinc-200">
              <SafeImage
                src={settings.heroImageUrl}
                alt="Pluracore Business Solutions headquarters"
                className="w-full h-full object-cover"
                fallbackLabel={settings.companyName}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#2E1065]/75 via-transparent to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <p className="text-xs font-medium text-white/85">
                  Domains · Corporate Services · Digital Academy · Executive Portals
                </p>
                <p className="font-display text-lg font-semibold mt-1">
                  One integrated digital headquarters built for sustainable growth.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );

  const domainsSection = (
    <section key="domains" className="bg-white border-b border-zinc-200/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {featuredExts.map((ext) => (
            <button
              key={ext.id}
              onClick={() => {
                sessionStorage.setItem('pluracore_pending_ext', ext.extension);
                navigate('domains');
              }}
              className="text-left p-3.5 rounded-lg border border-zinc-200 bg-[#FAFAFC] hover:border-[#4C1D95] transition-colors cursor-pointer"
            >
              <div className="font-display text-lg font-bold text-[#4C1D95]">
                {ext.extension}
              </div>
              <div className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                {formatCurrency(ext.registrationPrice, ext.currency)} / yr
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );

  const videosSection = (
    <section key="videos" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight">
            Featured Campaigns
          </h2>
          <p className="text-sm text-zinc-600 mt-1">
            Explore our domain identity and digital business service spotlights.
          </p>
        </div>
        <p className="text-xs text-zinc-500">
          Campaign media editable from the Management Portal
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {sortedVideos.map((vid) => (
          <div
            key={vid.id}
            className="bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col"
          >
            <div className="relative aspect-video bg-zinc-900 group overflow-hidden">
              <SafeImage
                src={vid.thumbnailUrl}
                alt={vid.title}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                fallbackLabel={vid.title}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
              <button
                onClick={() => setActiveVideo(vid)}
                aria-label={`Play ${vid.title}`}
                className="absolute inset-0 flex items-center justify-center cursor-pointer"
              >
                <span className="w-16 h-16 rounded-full bg-white/95 text-[#4C1D95] flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
                  <Play className="w-6 h-6 fill-current ml-0.5" />
                </span>
              </button>
              <div className="absolute bottom-4 left-5 right-5 text-white">
                <p className="text-xs font-medium text-white/80">{vid.subtitle}</p>
                <h3 className="font-display text-lg font-bold mt-0.5">{vid.title}</h3>
              </div>
            </div>
            <div className="p-6 flex-1 flex flex-col justify-between gap-4">
              <p className="text-sm text-zinc-600 leading-relaxed">{vid.description}</p>
              <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                <button
                  onClick={() => setActiveVideo(vid)}
                  className="text-sm font-medium text-zinc-700 hover:text-zinc-900 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-4 h-4 text-[#4C1D95]" />
                  {vid.videoUrl ? 'Watch Video' : 'Preview Campaign'}
                </button>
                <button
                  onClick={() => navigate(vid.ctaRoute)}
                  className="text-sm font-semibold text-[#4C1D95] hover:text-[#3B0764] inline-flex items-center gap-1 cursor-pointer"
                >
                  {vid.ctaLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Promotional Brand Flyers */}
      <div className="mt-10 pt-10 border-t border-zinc-200/80">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
          <div>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-zinc-900 tracking-tight">
              Official Promotional Flyers
            </h3>
            <p className="text-sm text-zinc-600 mt-1">
              Click any campaign flyer to view it in full resolution.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {promotionalFlyers.map((flyer) => (
            <button
              key={flyer.src}
              type="button"
              onClick={() => setActiveFlyer(flyer)}
              className="group bg-white rounded-xl border border-zinc-200 hover:border-[#4C1D95]/60 overflow-hidden text-left flex flex-col transition-colors cursor-pointer"
            >
              <div className="w-full h-[460px] bg-zinc-50 flex items-center justify-center p-3 overflow-hidden">
                <SafeImage
                  src={flyer.src}
                  alt={flyer.title}
                  className="max-w-full max-h-full w-auto h-auto object-contain rounded-lg transition-transform duration-300 group-hover:scale-[1.015]"
                  fallbackLabel={flyer.title}
                />
              </div>
              <div className="px-5 py-4 border-t border-zinc-100 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-zinc-900 truncate">{flyer.title}</p>
                  <p className="text-xs text-zinc-500 truncate mt-0.5">{flyer.subtitle}</p>
                </div>
                <span className="text-xs font-semibold text-[#4C1D95] whitespace-nowrap shrink-0">
                  View Full Flyer
                </span>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );

  const servicesSection = (
    <section key="services" className="bg-white border-y border-zinc-200/80 py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight">
              Business, Digital & Educational Services
            </h2>
            <p className="text-sm text-zinc-600 mt-1 max-w-2xl">
              {services.filter((s) => s.published).length} specialized capabilities spanning incorporation support, website engineering, digital marketing, outsourcing, and communication training.
            </p>
          </div>
          <button
            onClick={() => navigate('services')}
            className="text-sm font-semibold text-[#4C1D95] hover:text-[#3B0764] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            View all services
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featuredServices.map((srv, idx) => (
            <div
              key={srv.id}
              className="rounded-xl border border-zinc-200 bg-[#FAFAFC] p-6 flex flex-col justify-between hover:border-[#4C1D95]/50 transition-colors"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-zinc-500 mb-3">
                  <span>{`0${idx + 1}. ${srv.category}`}</span>
                  <span className="tabular-nums">{srv.deliveryTime}</span>
                </div>
                <h3 className="font-display text-lg font-bold text-zinc-900">{srv.title}</h3>
                <p className="text-sm text-zinc-600 mt-2 leading-relaxed">{srv.shortDescription}</p>
              </div>
              <div className="mt-6 pt-4 border-t border-zinc-200 flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                  {formatCurrency(srv.price, srv.currency)}
                </span>
                <button
                  onClick={() =>
                    addToCart({
                      id: `service-${srv.id}`,
                      kind: 'service',
                      title: srv.title,
                      subtitle: srv.category,
                      price: srv.price,
                      currency: srv.currency,
                    })
                  }
                  className="text-sm font-semibold text-[#4C1D95] hover:text-[#3B0764] cursor-pointer"
                >
                  Order Service
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );

  const productsSection = (
    <section key="products" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight">
            Digital Products & Business Kits
          </h2>
          <p className="text-sm text-zinc-600 mt-1">
            Ready-to-use corporate templates, planners, and launch handbooks downloadable from your Customer Portal.
          </p>
        </div>
        <button
          onClick={() => navigate('services')}
          className="text-sm font-semibold text-[#4C1D95] inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
        >
          Browse products
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {featuredProducts.map((prod) => (
          <div
            key={prod.id}
            className="bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col"
          >
            <div className="aspect-[4/3] bg-zinc-100">
              <SafeImage
                src={prod.imageUrl}
                alt={prod.title}
                className="w-full h-full object-cover"
                fallbackLabel={prod.title}
              />
            </div>
            <div className="p-5 flex-1 flex flex-col justify-between">
              <div>
                <p className="text-xs text-zinc-500">
                  {prod.category} · {prod.fileLabel}
                </p>
                <h3 className="font-display text-base font-bold text-zinc-900 mt-1.5">
                  {prod.title}
                </h3>
                <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">
                  {prod.description}
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between">
                <span className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                  {formatCurrency(prod.price, prod.currency)}
                </span>
                <button
                  onClick={() =>
                    addToCart({
                      id: `product-${prod.id}`,
                      kind: 'product',
                      title: prod.title,
                      subtitle: prod.fileLabel,
                      price: prod.price,
                      currency: prod.currency,
                    })
                  }
                  className="text-xs font-semibold text-[#4C1D95] hover:underline cursor-pointer"
                >
                  Add to Cart
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  const academySection = (
    <section key="academy" className="bg-[#2E1065] text-white py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold tracking-wide text-[#E5C97B] mb-3">
              Pluracore Digital Academy
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              Practical training backed by 50-page structured textbooks.
            </h2>
            <p className="text-sm sm:text-base text-zinc-200 mt-4 leading-relaxed">
              Choose from {courses.filter((c) => c.published).length} career-focused tracks spanning programming, web development, digital marketing, AI, data analysis, business administration, and English communication.
            </p>
            <div className="mt-6 space-y-2.5 text-sm text-zinc-200">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 text-[#C9A24B] shrink-0" />
                <span>Substantive 50-page branded PDF textbooks per course</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Layers className="w-4 h-4 text-[#C9A24B] shrink-0" />
                <span>Live Jitsi / Google Meet / Zoom online classrooms</span>
              </div>
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-[#C9A24B] shrink-0" />
                <span>Student forum, assignments, and verifiable certificates</span>
              </div>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <button
                onClick={() => navigate('academy')}
                className="px-5 py-2.5 bg-white text-[#2E1065] hover:bg-zinc-100 text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Explore All Courses
              </button>
              <button
                onClick={() => openAuthModal('student')}
                className="px-5 py-2.5 border border-white/30 text-white hover:bg-white/10 text-sm font-medium rounded-lg transition-colors cursor-pointer"
              >
                Student Portal Login
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {featuredCourses.map((crs) => (
              <button
                key={crs.id}
                onClick={() => navigate('academy')}
                className="text-left p-5 rounded-xl bg-white/[0.07] border border-white/15 hover:bg-white/[0.12] transition-colors cursor-pointer"
              >
                <p className="text-xs text-[#E5C97B]">
                  {crs.category} · {crs.duration}
                </p>
                <h3 className="font-display text-base font-bold text-white mt-1.5">
                  {crs.title}
                </h3>
                <p className="text-xs text-zinc-300 mt-2 line-clamp-2">{crs.summary}</p>
                <div className="mt-4 flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-white tabular-nums">
                    {formatCurrency(crs.fee, crs.currency)}
                  </span>
                  <span className="text-zinc-300">{crs.textbookPages}-page PDF</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );

  const testimonialsSection = (
    <section key="testimonials" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
      <div className="mb-10">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 tracking-tight">
          Client & Graduate Outcomes
        </h2>
        <p className="text-sm text-zinc-600 mt-1">
          Verified perspectives from businesses and students partnering with Pluracore.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {settings.testimonials.map((t) => (
          <div
            key={t.id}
            className="bg-white rounded-xl border border-zinc-200 p-6 flex flex-col justify-between"
          >
            <div>
              <p className="text-xs font-semibold text-[#4C1D95] mb-3">{t.outcome}</p>
              <p className="text-sm text-zinc-700 leading-relaxed">“{t.quote}”</p>
            </div>
            <div className="mt-6 pt-4 border-t border-zinc-100">
              <p className="font-display text-sm font-bold text-zinc-900">{t.name}</p>
              <p className="text-xs text-zinc-500">
                {t.role} · {t.organization}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );

  const sectionMap: Record<string, React.ReactNode> = {
    hero: heroSection,
    domains: domainsSection,
    videos: videosSection,
    services: servicesSection,
    products: productsSection,
    academy: academySection,
    testimonials: testimonialsSection,
  };

  const defaultOrder = ['hero', 'domains', 'videos', 'services', 'products', 'academy', 'testimonials'];
  const hiddenSet = new Set(settings.hiddenSections || []);
  const configuredOrder = (settings.heroSectionOrder && settings.heroSectionOrder.length > 0)
    ? settings.heroSectionOrder
    : defaultOrder;
  const fullOrder = Array.from(new Set([...configuredOrder, ...defaultOrder]))
    .filter((k) => Boolean(sectionMap[k]) && !hiddenSet.has(k));

  return (
    <div className="bg-[#FAFAFC]">
      {fullOrder.map((key) => sectionMap[key])}

      {/* Portal Ecosystem Overview */}
      {!hiddenSet.has('portals') && (
      <section className="bg-white border-t border-zinc-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              {
                title: 'Customer Portal',
                desc: 'Orders, domain history, invoices, bank transfer proof uploads, receipts, and support tickets.',
                portal: 'customer' as const,
              },
              {
                title: 'Student Portal',
                desc: 'Approved courses, 50-page PDFs, live classroom links, student forum, messaging, and certificates.',
                portal: 'student' as const,
              },
              {
                title: 'Staff Portal',
                desc: 'Assigned duties, project tasks, reports, internal messaging, and authorized student communication.',
                portal: 'staff' as const,
              },
              {
                title: 'Management Portal',
                desc: 'Visual site editor, payment verification, domain pricing, academy approvals, and business tools.',
                portal: 'management' as const,
              },
            ].map((p) => (
              <div
                key={p.portal}
                className="p-5 rounded-xl border border-zinc-200 bg-[#FAFAFC] flex flex-col justify-between"
              >
                <div>
                  <h3 className="font-display text-base font-bold text-zinc-900">{p.title}</h3>
                  <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">{p.desc}</p>
                </div>
                <button
                  onClick={() => openAuthModal(p.portal)}
                  className="mt-4 text-xs font-semibold text-[#4C1D95] inline-flex items-center gap-1 cursor-pointer"
                >
                  Open {p.title}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>
      )}

      {/* Visitors Direct Email & WhatsApp Desk */}
      {!hiddenSet.has('contact') && (
      <section className="py-16 bg-[#FAFAFC] border-t border-zinc-200/80">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <DirectContactDesk
            heading="Direct Email & WhatsApp Desk"
            subtitle={`Reach Pluracore directly at ${settings.officialEmail}, send a customized message to ${settings.whatsappNumber} right here without opening WhatsApp, or launch WhatsApp anytime.`}
            defaultCategory="General Enquiry"
            contextTag="Visitors Dashboard"
          />
        </div>
      </section>
      )}

      {/* Promotional Video Modal */}
      <Modal
        open={Boolean(activeVideo)}
        onClose={() => setActiveVideo(null)}
        title={activeVideo?.title || ''}
        subtitle={activeVideo?.subtitle}
        maxWidth="max-w-3xl"
      >
        {activeVideo && (
          <div className="space-y-4">
            {activeVideo.videoUrl ? (
              activeVideo.videoUrl.includes('youtube.com') || activeVideo.videoUrl.includes('youtu.be') ? (
                (() => {
                  const match = activeVideo.videoUrl.match(/(?:v=|youtu\.be\/|embed\/)([a-zA-Z0-9_-]{11})/);
                  const safeYtId = match ? match[1] : null;
                  return safeYtId ? (
                    <div className="aspect-video rounded-lg overflow-hidden bg-black">
                      <iframe
                        src={`https://www.youtube.com/embed/${safeYtId}`}
                        title={activeVideo.title}
                        className="w-full h-full"
                        allowFullScreen
                      />
                    </div>
                  ) : (
                    <p className="text-sm text-red-600">Invalid YouTube video URL configured.</p>
                  );
                })()
              ) : (
                <video
                  src={safeExternalUrl(activeVideo.videoUrl)}
                  controls
                  autoPlay
                  poster={activeVideo.thumbnailUrl}
                  className="w-full aspect-video rounded-lg bg-black object-cover"
                />
              )
            ) : (
              <div className="relative aspect-video rounded-lg overflow-hidden bg-zinc-900">
                <SafeImage
                  src={activeVideo.thumbnailUrl}
                  alt={activeVideo.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent flex flex-col justify-end p-6 text-white">
                  <p className="text-sm font-medium text-[#E5C97B] flex items-center gap-2">
                    <Globe className="w-4 h-4" />
                    Official Campaign Spotlight
                  </p>
                  <p className="text-sm text-zinc-200 mt-1.5 leading-relaxed">
                    Management can upload or link an MP4 / YouTube promotional video directly inside Management Portal → Media & Visual Editor.
                  </p>
                </div>
              </div>
            )}
            <p className="text-sm text-zinc-600 leading-relaxed">{activeVideo.description}</p>
            <div className="flex items-center justify-between pt-3 border-t border-zinc-200">
              <div className="flex items-center gap-2 text-xs text-zinc-500">
                <CheckCircle2 className="w-4 h-4 text-[#4C1D95]" />
                <span>{settings.companyName}</span>
              </div>
              <button
                onClick={() => {
                  const target = activeVideo.ctaRoute;
                  setActiveVideo(null);
                  navigate(target);
                }}
                className="px-4 py-2 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                {activeVideo.ctaLabel}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Promotional Flyer Full-View Modal */}
      <Modal
        open={Boolean(activeFlyer)}
        onClose={() => setActiveFlyer(null)}
        title={activeFlyer?.title || ''}
        subtitle={activeFlyer?.subtitle}
        maxWidth="max-w-4xl"
      >
        {activeFlyer && (
          <div className="space-y-4">
            <div className="bg-zinc-50 rounded-lg border border-zinc-200 p-2 flex items-center justify-center">
              <img
                src={activeFlyer.src}
                alt={activeFlyer.title}
                className="max-h-[72vh] w-auto max-w-full object-contain rounded"
              />
            </div>
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-zinc-100">
              <span className="text-xs text-zinc-500">{settings.companyName}</span>
              <button
                type="button"
                onClick={() => {
                  setActiveFlyer(null);
                  navigate('contact');
                }}
                className="px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Contact Us
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
