import React, { useState } from 'react';
import { CheckCircle2, Search, ShoppingBag, MessageSquare, Mail, ExternalLink, Wrench, Lock, ArrowRight } from 'lucide-react';
import { doc, setDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../lib/firebase';
import { usePlatform } from '../context/PlatformContext';
import { Modal, SafeImage } from '../components/BrandUI';
import { DirectContactDesk } from '../components/DirectContactDesk';
import { ServiceAutomationModal, getToolMeta, resolveToolKind } from '../components/ServiceAutomationModal';
import { buildMailtoLink, buildWhatsAppLink, formatCurrency } from '../lib/format';
import { ServiceItem } from '../types/pluracore';

export const ServicesPage: React.FC = () => {
  const { services, products, addToCart, profile, isApprovedStaff, isManagement, navigate, settings, notify } = usePlatform();
  const [category, setCategory] = useState<'All' | 'Business Services' | 'Digital Services' | 'Educational Services' | 'Products'>('All');
  const [search, setSearch] = useState('');
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [enquiryService, setEnquiryService] = useState<ServiceItem | null>(null);
  const [automationService, setAutomationService] = useState<ServiceItem | null>(null);
  const [enqForm, setEnqForm] = useState({
    name: profile?.fullName || '',
    email: profile?.email || '',
    phone: profile?.phone || '',
    message: '',
  });
  const [sending, setSending] = useState(false);

  const visibleServices = services.filter((s) => {
    if (!s.published) return false;
    if (category === 'Products') return false;
    if (category !== 'All' && s.category !== category) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.shortDescription.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const visibleProducts = products.filter((p) => {
    if (!p.published) return false;
    if (category !== 'All' && category !== 'Products') return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q);
    }
    return true;
  });

  const submitEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enquiryService) return;
    setSending(true);
    try {
      const id = makeSafeId('tkt');
      await setDoc(doc(db, 'supportTickets', id), {
        userId: profile?.uid || '',
        name: enqForm.name.trim(),
        email: enqForm.email.trim(),
        phone: enqForm.phone.trim(),
        category: enquiryService.category,
        subject: `Service Enquiry: ${enquiryService.title}`,
        message: enqForm.message.trim(),
        channel: 'direct_email',
        recipientEmail: settings.officialEmail,
        status: 'open',
        createdAt: new Date().toISOString(),
      });
      await fetch('/api/contact/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...enqForm,
          category: enquiryService.category,
          subject: `Service Enquiry: ${enquiryService.title}`,
        }),
      });
      notify(`Enquiry for ${enquiryService.title} submitted successfully.`, 'success');
      setEnquiryService(null);
      setEnqForm((prev) => ({ ...prev, message: '' }));
    } catch {
      notify('Unable to submit enquiry right now. Please try WhatsApp support.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="bg-[#FAFAFC] min-h-[80vh] py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mb-6">
          <p className="text-xs font-semibold text-[#4C1D95] mb-2">
            Marketplace &amp; Capabilities
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-zinc-900 tracking-tight">
            Products &amp; Business Services
          </h1>
          <p className="text-sm sm:text-base text-zinc-600 mt-2 leading-relaxed">
            Every business, digital, and educational service offered by Pluracore Business Solutions—priced transparently with clear deliverables and order tracking.
          </p>
        </div>

        {/* Automated Service Tools Workbench — Strictly Management & Approved Staff */}
        {isApprovedStaff ? (
          <div className="bg-white rounded-xl border border-[#DDD6FE] p-4 sm:p-5 mb-8 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="font-display text-sm font-bold text-[#2E1065] inline-flex items-center gap-1.5">
                  <Wrench className="w-4 h-4 text-[#4C1D95]" /> Authorized Staff &amp; Management Software Workbench
                </h2>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Unlocked for your approved account. Launch quick tools below or open the full built-in software suite.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate(isManagement ? 'management-portal' : 'staff-portal')}
                className="px-3.5 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                Open Full Software Suite <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                'srv-cs-outsource',
                'srv-company-reg',
                'srv-biz-docs',
                'srv-domain-setup',
                'srv-digital-mkt',
                'srv-copywriting',
                'srv-data-analysis',
                'srv-prof-dev',
              ]
                .map((id) => services.find((s) => s.id === id))
                .filter((s): s is ServiceItem => Boolean(s))
                .map((srv) => {
                  const meta = getToolMeta(resolveToolKind(srv));
                  const ToolIcon = meta.icon;
                  return (
                    <button
                      key={srv.id}
                      type="button"
                      onClick={() => setAutomationService(srv)}
                      className="text-left p-2.5 rounded-lg border border-zinc-200 hover:border-[#4C1D95] hover:bg-[#F5F3FF] transition-colors cursor-pointer flex items-center gap-2.5"
                    >
                      <span className="w-7 h-7 rounded-md bg-[#F5F3FF] text-[#4C1D95] flex items-center justify-center shrink-0">
                        <ToolIcon className="w-3.5 h-3.5" />
                      </span>
                      <span className="text-[11px] font-semibold text-zinc-800 leading-tight line-clamp-2">
                        {meta.label.replace(' Tool', '').replace(' Generator', '')}
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        ) : (
          <div className="bg-[#F5F3FF] border border-[#DDD6FE] rounded-xl px-4 py-3 mb-8 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <p className="text-[#2E1065] inline-flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#4C1D95] shrink-0" />
              <span>
                Internal service delivery software and automated execution tools are restricted to <strong>Management &amp; approved registered Staff</strong>.
              </span>
            </p>
            <button
              type="button"
              onClick={() => navigate('staff-portal')}
              className="text-[#4C1D95] font-semibold hover:underline cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Staff Portal Sign-In →
            </button>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-8">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-200/70 rounded-lg self-start">
            {(['All', 'Business Services', 'Digital Services', 'Educational Services', 'Products'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  category === cat
                    ? 'bg-white text-[#4C1D95] shadow-sm font-semibold'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {cat === 'Products' ? 'Digital Products' : cat}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search services or products..."
              className="w-full pl-9 pr-3 py-2 bg-white border border-zinc-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#4C1D95]"
            />
          </div>
        </div>

        {/* Services Grid */}
        {visibleServices.length > 0 && (
          <div className="mb-14">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display text-xl font-bold text-zinc-900">
                Services ({visibleServices.length})
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {visibleServices.map((srv) => (
                <div
                  key={srv.id}
                  className="bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col"
                >
                  <div className="aspect-[16/9] bg-zinc-100">
                    <SafeImage
                      src={srv.imageUrl}
                      alt={srv.title}
                      className="w-full h-full object-cover"
                      fallbackLabel={srv.title}
                    />
                  </div>
                  <div className="p-6 flex-1 flex flex-col justify-between">
                    <div>
                      <p className="text-xs text-zinc-500">
                        {srv.category} · {srv.deliveryTime}
                      </p>
                      <h3 className="font-display text-lg font-bold text-zinc-900 mt-1.5">
                        {srv.title}
                      </h3>
                      <p className="text-sm text-zinc-600 mt-2 leading-relaxed">
                        {srv.shortDescription}
                      </p>
                    </div>
                    <div className="mt-6 pt-4 border-t border-zinc-100 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-base font-bold text-zinc-900 tabular-nums">
                          {formatCurrency(srv.price, srv.currency)}
                        </span>
                        <button
                          onClick={() => setSelectedService(srv)}
                          className="text-xs font-medium text-zinc-600 hover:text-[#4C1D95] cursor-pointer"
                        >
                          View Details
                        </button>
                      </div>
                      {isApprovedStaff && (
                        <button
                          type="button"
                          onClick={() => setAutomationService(srv)}
                          className="w-full py-2 px-3 bg-[#F5F3FF] hover:bg-[#EDE9FE] border border-[#DDD6FE] text-[#4C1D95] text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          Run Automated Tool
                        </button>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => {
                            setEnqForm({
                              name: profile?.fullName || '',
                              email: profile?.email || '',
                              phone: profile?.phone || '',
                              message: `I would like to enquire about ${srv.title}.`,
                            });
                            setEnquiryService(srv);
                          }}
                          className="py-2 px-3 border border-zinc-300 text-zinc-700 hover:bg-zinc-50 text-xs font-medium rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Enquire
                        </button>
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
                          className="py-2 px-3 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          Order
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Digital Products Grid */}
        {visibleProducts.length > 0 && (
          <div>
            <h2 className="font-display text-xl font-bold text-zinc-900 mb-5">
              Downloadable Digital Products ({visibleProducts.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {visibleProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3]">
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
                      <h3 className="font-display text-base font-bold text-zinc-900 mt-1">
                        {prod.title}
                      </h3>
                      <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">
                        {prod.description}
                      </p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-zinc-100 flex items-center justify-between">
                      <span className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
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
                        className="px-3 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Buy Kit
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Services Direct Email & WhatsApp Desk */}
        <div className="mt-16">
          <DirectContactDesk
            heading="Services Direct Email & WhatsApp Desk"
            subtitle={`Need a custom scope or quote? Email ${settings.officialEmail} directly or send a customized WhatsApp message to ${settings.whatsappNumber} right from the Services Dashboard.`}
            defaultCategory="Business Services"
            contextTag="Services Dashboard"
          />
        </div>
      </div>

      {/* Service Details Modal */}
      <Modal
        open={Boolean(selectedService)}
        onClose={() => setSelectedService(null)}
        title={selectedService?.title || ''}
        subtitle={selectedService ? `${selectedService.category} · ${selectedService.deliveryTime}` : ''}
      >
        {selectedService && (
          <div className="space-y-4">
            <SafeImage
              src={selectedService.imageUrl}
              alt={selectedService.title}
              className="w-full h-48 object-cover rounded-lg"
            />
            <p className="text-sm text-zinc-700 leading-relaxed">{selectedService.fullDescription}</p>
            <div>
              <h4 className="font-display text-sm font-bold text-zinc-900 mb-2">Included Deliverables</h4>
              <ul className="space-y-1.5">
                {selectedService.deliverables.map((d, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-zinc-600">
                    <CheckCircle2 className="w-4 h-4 text-[#4C1D95] shrink-0 mt-0.5" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="pt-4 border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xl font-bold text-zinc-900 tabular-nums">
                {formatCurrency(selectedService.price, selectedService.currency)}
              </span>
              <div className="flex flex-wrap gap-2">
                {isApprovedStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedService;
                      setSelectedService(null);
                      setAutomationService(target);
                    }}
                    className="px-4 py-2.5 bg-[#F5F3FF] border border-[#DDD6FE] text-[#4C1D95] text-sm font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Wrench className="w-4 h-4" /> Run Automated Tool
                  </button>
                )}
                <button
                  onClick={() => {
                    addToCart({
                      id: `service-${selectedService.id}`,
                      kind: 'service',
                      title: selectedService.title,
                      subtitle: selectedService.category,
                      price: selectedService.price,
                      currency: selectedService.currency,
                    });
                    setSelectedService(null);
                  }}
                  className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Order Service
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Enquiry Form Modal */}
      <Modal
        open={Boolean(enquiryService)}
        onClose={() => setEnquiryService(null)}
        title={`Enquire: ${enquiryService?.title || ''}`}
        subtitle="Routed directly to Pluracorebusinesssolutions@gmail.com and Management queue."
      >
        <form onSubmit={submitEnquiry} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name</label>
              <input
                required
                type="text"
                value={enqForm.name}
                onChange={(e) => setEnqForm({ ...enqForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Phone / WhatsApp</label>
              <input
                type="tel"
                value={enqForm.phone}
                onChange={(e) => setEnqForm({ ...enqForm, phone: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Email</label>
            <input
              required
              type="email"
              value={enqForm.email}
              onChange={(e) => setEnqForm({ ...enqForm, email: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Project Requirements</label>
            <textarea
              required
              rows={4}
              value={enqForm.message}
              onChange={(e) => setEnqForm({ ...enqForm, message: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="w-full py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer disabled:opacity-60"
          >
            {sending ? 'Sending...' : 'Send Direct Email Enquiry'}
          </button>
          {enquiryService && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <a
                href={buildMailtoLink(
                  settings.officialEmail,
                  `Service Enquiry: ${enquiryService.title}`,
                  `${enqForm.message}\n\nName: ${enqForm.name}\nPhone: ${enqForm.phone}`
                )}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg hover:bg-[#F5F3FF]"
              >
                <Mail className="w-3.5 h-3.5" /> Open Email App
              </a>
              <a
                href={buildWhatsAppLink(
                  settings.whatsappNumber,
                  `Hello Pluracore, I would like to enquire about ${enquiryService.title}.\n${enqForm.message}\n— ${enqForm.name}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold rounded-lg"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Move to WhatsApp
              </a>
            </div>
          )}
        </form>
      </Modal>

      {/* Automated Service Execution Tool Modal */}
      <ServiceAutomationModal
        open={Boolean(automationService)}
        service={automationService}
        onClose={() => setAutomationService(null)}
      />
    </div>
  );
};
