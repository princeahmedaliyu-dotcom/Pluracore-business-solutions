import React, { useEffect, useState } from 'react';
import {
  Search,
  Globe,
  CheckCircle2,
  XCircle,
  HelpCircle,
  RefreshCw,
  ArrowLeftRight,
  ShoppingBag,
  Info,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { DomainSearchResult } from '../types/pluracore';
import { formatCurrency } from '../lib/format';

export const DomainsPage: React.FC = () => {
  const { extensions, addToCart } = usePlatform();
  const [query, setQuery] = useState('');
  const [actionMode, setActionMode] = useState<'register' | 'transfer' | 'renew'>('register');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<DomainSearchResult[] | null>(null);
  const [lookupMeta, setLookupMeta] = useState<{
    provider: string;
    liveRegistrarActive: boolean;
    notice: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  const activeExts = extensions.filter((e) => e.active);
  const filteredExts =
    categoryFilter === 'All'
      ? activeExts
      : activeExts.filter((e) => e.category === categoryFilter);

  const runSearch = async (searchText: string) => {
    const trimmed = searchText.trim();
    if (!trimmed) {
      setErrorMsg('Enter a domain name such as yourbusiness or yourbusiness.com.ng.');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    try {
      const resp = await fetch('/api/domains/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: trimmed,
          extensions: activeExts.map((e) => e.extension),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.error || 'Domain check failed.');
        return;
      }
      const enriched: DomainSearchResult[] = (data.results || []).map((r: DomainSearchResult) => {
        const match = activeExts.find((e) => e.extension === r.extension);
        const price = match
          ? actionMode === 'renew'
            ? match.renewalPrice
            : actionMode === 'transfer'
            ? match.transferPrice
            : match.registrationPrice
          : 0;
        return { ...r, price };
      });
      setResults(enriched);
      setLookupMeta({
        provider: data.provider,
        liveRegistrarActive: data.liveRegistrarActive,
        notice: data.notice,
      });
    } catch {
      setErrorMsg('Unable to reach the domain verification service right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const pending = sessionStorage.getItem('pluracore_pending_domain_query');
    const pendingExt = sessionStorage.getItem('pluracore_pending_ext');
    if (pending) {
      sessionStorage.removeItem('pluracore_pending_domain_query');
      setQuery(pending);
      runSearch(pending);
    } else if (pendingExt) {
      sessionStorage.removeItem('pluracore_pending_ext');
      setQuery(`mybrand${pendingExt}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(query);
  };

  return (
    <div className="bg-[#FAFAFC] min-h-[80vh]">
      {/* Header Search Band */}
      <section className="bg-[#2E1065] text-white py-14 border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold tracking-wide text-[#E5C97B] mb-3">
              Domain Registration Marketplace
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-balance">
              Search, register, renew, or transfer your web domain.
            </h1>
            <p className="text-sm sm:text-base text-zinc-200 mt-3 leading-relaxed">
              Supporting {activeExts.length} global, technology, and Nigerian (.ng) extensions. Every availability check queries live DNS/RDAP registries or your configured registrar reseller API.
            </p>
          </div>

          {/* Action Selector */}
          <div className="mt-7 inline-flex items-center gap-1 p-1 bg-white/10 rounded-lg">
            {[
              { id: 'register' as const, label: 'Register New', icon: Globe },
              { id: 'transfer' as const, label: 'Transfer Domain', icon: ArrowLeftRight },
              { id: 'renew' as const, label: 'Renew Existing', icon: RefreshCw },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActionMode(tab.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    actionMode === tab.id
                      ? 'bg-white text-[#2E1065]'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-3 max-w-3xl">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  actionMode === 'register'
                    ? 'Enter desired domain (e.g. pluracorebrand.com)'
                    : 'Enter existing domain name (e.g. yourcompany.com.ng)'
                }
                className="w-full pl-12 pr-4 py-3.5 bg-white text-zinc-900 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#C9A24B]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-3.5 bg-[#C9A24B] hover:bg-[#b58f3d] text-[#18122B] font-semibold text-sm rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {loading ? 'Checking Registries...' : 'Check Availability'}
            </button>
          </form>

          {errorMsg && (
            <p className="mt-3 text-xs text-amber-200">{errorMsg}</p>
          )}
        </div>
      </section>

      {/* Live Search Results */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {lookupMeta && (
          <div className="mb-6 p-4 rounded-xl bg-white border border-zinc-200 flex items-start gap-3">
            <Info className="w-5 h-5 text-[#4C1D95] shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-600 leading-relaxed">
              <span className="font-semibold text-zinc-900">
                Verification Source: {lookupMeta.provider}
              </span>{' '}
              — {lookupMeta.notice}
            </div>
          </div>
        )}

        {results && (
          <div className="mb-12 bg-white rounded-xl border border-zinc-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-zinc-200 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-zinc-900">
                Real-Time Availability Results
              </h2>
              <span className="text-xs text-zinc-500 capitalize">
                Mode: {actionMode}
              </span>
            </div>
            <div className="divide-y divide-zinc-100">
              {results.map((r) => {
                const canOrder =
                  actionMode === 'register' ? r.available === true : r.available === false || r.available === null;
                return (
                  <div
                    key={r.domain}
                    className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-zinc-50/70"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2.5 flex-wrap">
                        {r.status === 'available' && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                        {r.status === 'registered' && <XCircle className="w-4 h-4 text-red-600 shrink-0" />}
                        {r.status === 'unknown' && <HelpCircle className="w-4 h-4 text-amber-600 shrink-0" />}
                        <span className="font-display text-base font-bold text-zinc-900 break-all">
                          {r.domain}
                        </span>
                        <span
                          className={`text-xs font-semibold ${
                            r.status === 'available'
                              ? 'text-emerald-700'
                              : r.status === 'registered'
                              ? 'text-red-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {r.status === 'available'
                            ? 'Available'
                            : r.status === 'registered'
                            ? 'Registered'
                            : 'Verify Manually'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-1">
                        {r.method} · {r.details}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="text-right">
                        <p className="font-mono text-sm font-bold text-zinc-900 tabular-nums">
                          {formatCurrency(r.price || 0)}
                        </p>
                        <p className="text-[11px] text-zinc-500">per year</p>
                      </div>
                      {canOrder ? (
                        <button
                          onClick={() =>
                            addToCart({
                              id: `domain-${actionMode}-${r.domain}`,
                              kind: 'domain',
                              title: r.domain,
                              subtitle: `Domain ${actionMode} (1 year)`,
                              price: r.price || 0,
                              currency: 'NGN',
                              meta: {
                                domain: r.domain,
                                extension: r.extension,
                                action: actionMode,
                              },
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                        >
                          <ShoppingBag className="w-3.5 h-3.5" />
                          {actionMode === 'register' ? 'Add to Cart' : `Request ${actionMode}`}
                        </button>
                      ) : actionMode === 'register' && r.status === 'registered' ? (
                        <button
                          onClick={() => {
                            setActionMode('transfer');
                            addToCart({
                              id: `domain-transfer-${r.domain}`,
                              kind: 'domain',
                              title: r.domain,
                              subtitle: 'Domain transfer request',
                              price: r.price || 0,
                              currency: 'NGN',
                              meta: {
                                domain: r.domain,
                                extension: r.extension,
                                action: 'transfer',
                              },
                            });
                          }}
                          className="px-3.5 py-2 border border-zinc-300 text-zinc-700 hover:bg-zinc-100 text-xs font-medium rounded-lg cursor-pointer"
                        >
                          Transfer Instead
                        </button>
                      ) : (
                        <button
                          onClick={() =>
                            addToCart({
                              id: `domain-check-${r.domain}`,
                              kind: 'domain',
                              title: r.domain,
                              subtitle: `Domain ${actionMode} (pending registry verification)`,
                              price: r.price || 0,
                              currency: 'NGN',
                              meta: {
                                domain: r.domain,
                                extension: r.extension,
                                action: actionMode,
                              },
                            })
                          }
                          className="px-3.5 py-2 border border-amber-300 text-amber-800 hover:bg-amber-50 text-xs font-medium rounded-lg cursor-pointer"
                        >
                          Queue Check
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Complete Extension Pricing Matrix */}
        <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
          <div className="px-6 py-5 border-b border-zinc-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-zinc-900">
                Supported Domain Extensions & Pricing
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                All prices and profit margins are configurable from Management Portal → Domains.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-zinc-100 rounded-lg self-start">
              {['All', 'Global', 'Technology', 'Nigerian', 'Business'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-white text-[#4C1D95] shadow-sm font-semibold'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 border-b border-zinc-200 text-xs font-semibold text-zinc-600">
                <tr>
                  <th className="text-left px-6 py-3.5">Extension</th>
                  <th className="text-left px-6 py-3.5">Category</th>
                  <th className="text-right px-6 py-3.5">Register / Yr</th>
                  <th className="text-right px-6 py-3.5">Renewal / Yr</th>
                  <th className="text-right px-6 py-3.5">Transfer</th>
                  <th className="text-right px-6 py-3.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {filteredExts.map((ext) => (
                  <tr key={ext.id} className="hover:bg-zinc-50/70">
                    <td className="px-6 py-3.5 font-display font-bold text-[#4C1D95]">
                      {ext.extension}
                    </td>
                    <td className="px-6 py-3.5 text-zinc-600">{ext.category}</td>
                    <td className="px-6 py-3.5 text-right font-mono font-medium text-zinc-900 tabular-nums">
                      {formatCurrency(ext.registrationPrice, ext.currency)}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono text-zinc-600 tabular-nums">
                      {formatCurrency(ext.renewalPrice, ext.currency)}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono text-zinc-600 tabular-nums">
                      {formatCurrency(ext.transferPrice, ext.currency)}
                    </td>
                    <td className="px-6 py-3.5 text-right">
                      <button
                        onClick={() => {
                          setQuery(`yourbrand${ext.extension}`);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="text-xs font-semibold text-[#4C1D95] hover:underline cursor-pointer"
                      >
                        Search {ext.extension}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
