import React, { useEffect, useState } from 'react';
import {
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Film,
  Share2,
  FilePlus,
  Globe,
  ArrowUp,
  ArrowDown,
  MessageSquareQuote,
  Image as ImageIcon,
  Copy,
  Upload,
  Pencil,
  Download,
  Sliders,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import { db, makeSafeId } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import { DEFAULT_SITE_SETTINGS } from '../../data/defaults';
import { Modal } from '../../components/BrandUI';
import {
  MediaAsset,
  PromoVideoConfig,
  SitePage,
  SiteRevision,
  SiteSettings,
  TestimonialItem,
} from '../../types/pluracore';
import { formatDateTime } from '../../lib/format';

const SECTION_LABELS: Record<string, string> = {
  hero: 'Hero Banner',
  divisions: '7 Core Service Divisions',
  software: 'Software & Digital Products',
  'web-development': 'Website Design & Development',
  academy: 'Pluracore Academy Spotlight',
  career: 'CV, Portfolio & Interview Prep',
  consulting: 'Consulting & Business Analytics',
  projects: 'Selected Projects',
  faq: 'Frequently Asked Questions',
};

const EXTRA_SECTIONS: Array<{ key: string; label: string }> = [
  { key: 'portals', label: 'Portal Ecosystem Overview' },
  { key: 'contact', label: 'Direct Email & WhatsApp Desk' },
];

const MAX_INLINE_FILE_BYTES = 750 * 1024; // 750 KB safely fits Firestore 1MB document limit

export const VisualEditorTab: React.FC = () => {
  const { settings, pages, profile, refreshPublicData, logAudit, notify } = usePlatform();
  const [draft, setDraft] = useState<SiteSettings>(settings);
  const [revisions, setRevisions] = useState<SiteRevision[]>([]);
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>([]);
  const [section, setSection] = useState<
    'content' | 'layout' | 'testimonials' | 'videos' | 'social' | 'pages' | 'media' | 'control' | 'revisions' | 'settings'
  >('content');
  const [saving, setSaving] = useState(false);

  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [newPage, setNewPage] = useState({
    title: '',
    slug: '',
    summary: '',
    body: '',
    showInNav: false,
    published: true,
  });

  const [editingMediaId, setEditingMediaId] = useState<string | null>(null);
  const [newMedia, setNewMedia] = useState({
    title: '',
    type: 'image' as MediaAsset['type'],
    url: '',
    notes: '',
  });
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const loadRevisionsAndMedia = async () => {
    try {
      const [revSnap, medSnap] = await Promise.all([
        getDocs(collection(db, 'siteRevisions')),
        getDocs(collection(db, 'mediaAssets')),
      ]);
      setRevisions(
        revSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SiteRevision, 'id'>) }))
          .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
          .slice(0, 20)
      );
      setMediaAssets(
        medSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MediaAsset, 'id'>) }))
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch {
      // ignore if empty
    }
  };

  useEffect(() => {
    loadRevisionsAndMedia();
  }, []);

  const publishSettings = async (asDraft = false) => {
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const payload: SiteSettings = { ...draft, draftMode: asDraft, updatedAt: now };

      const revId = makeSafeId('rev');
      await setDoc(doc(db, 'siteRevisions', revId), {
        label: asDraft ? 'Saved Draft' : 'Published Live Update',
        savedBy: profile?.email || 'management',
        savedAt: now,
        settings: payload,
      });

      if (!asDraft) {
        await setDoc(doc(db, 'siteSettings', 'main'), payload);
        await refreshPublicData();
      }
      await logAudit(
        asDraft ? 'SITE_DRAFT_SAVED' : 'SITE_PUBLISHED',
        'siteSettings/main',
        'Updated homepage, layout order, testimonials & corporate branding.'
      );
      await loadRevisionsAndMedia();
      notify(asDraft ? 'Draft snapshot saved to revision history.' : 'Website changes published live!', 'success');
    } catch {
      notify('Failed to publish website settings. Check permissions.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const restoreRevision = async (rev: SiteRevision) => {
    setDraft(rev.settings);
    await setDoc(doc(db, 'siteSettings', 'main'), {
      ...rev.settings,
      updatedAt: new Date().toISOString(),
    });
    await refreshPublicData();
    await logAudit('SITE_REVISION_RESTORED', rev.id, `Restored snapshot from ${rev.savedAt}`);
    notify('Previous website version restored and published.', 'success');
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const order = [...(draft.heroSectionOrder?.length ? draft.heroSectionOrder : Object.keys(SECTION_LABELS))];
    const target = index + delta;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    setDraft({ ...draft, heroSectionOrder: order });
  };

  const updateTestimonial = (idx: number, patch: Partial<TestimonialItem>) => {
    const next = [...draft.testimonials];
    next[idx] = { ...next[idx], ...patch };
    setDraft({ ...draft, testimonials: next });
  };

  const addTestimonial = () => {
    setDraft({
      ...draft,
      testimonials: [
        ...draft.testimonials,
        {
          id: makeSafeId('tst'),
          name: 'Client Name',
          role: 'Role / Title',
          organization: 'Organization',
          quote: 'Share verified client or graduate feedback here.',
          outcome: 'Verified Outcome',
        },
      ],
    });
  };

  const updateVideo = (idx: number, patch: Partial<PromoVideoConfig>) => {
    const next = [...draft.promoVideos];
    next[idx] = { ...next[idx], ...patch };
    setDraft({ ...draft, promoVideos: next });
  };

  const updateSocial = (idx: number, field: 'label' | 'url' | 'active', value: string | boolean) => {
    const next = [...draft.socialLinks];
    next[idx] = { ...next[idx], [field]: value };
    setDraft({ ...draft, socialLinks: next });
  };

  const addSocial = () => {
    setDraft({
      ...draft,
      socialLinks: [
        ...draft.socialLinks,
        { id: makeSafeId('soc'), platform: 'Platform', label: 'New Platform', url: 'https://', active: true },
      ],
    });
  };

  const toggleSectionVisibility = (key: string) => {
    const current = new Set(draft.hiddenSections || []);
    if (current.has(key)) {
      current.delete(key);
    } else {
      current.add(key);
    }
    setDraft({ ...draft, hiddenSections: Array.from(current) });
  };

  const addPromoVideo = () => {
    setDraft({
      ...draft,
      promoVideos: [
        ...draft.promoVideos,
        {
          id: makeSafeId('vid'),
          title: 'New Campaign Video',
          subtitle: 'Official Pluracore Spotlight',
          description: 'Describe this promotional video.',
          thumbnailUrl: '',
          videoUrl: '',
          ctaLabel: 'Learn More',
          ctaRoute: 'services',
          displayOrder: draft.promoVideos.length + 1,
        },
      ],
    });
  };

  const removePromoVideo = (idx: number) => {
    setDraft({
      ...draft,
      promoVideos: draft.promoVideos.filter((_, i) => i !== idx),
    });
  };

  const createCmsPage = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeSlug = newPage.slug.toLowerCase().replace(/[^a-z0-9-]+/g, '-') || makeSafeId('page');
    const id = editingPageId || `pg-${safeSlug}`.slice(0, 64);
    const page: SitePage = {
      id,
      slug: safeSlug,
      title: newPage.title.trim(),
      summary: newPage.summary.trim(),
      body: newPage.body.trim(),
      published: newPage.published,
      showInNav: newPage.showInNav,
      navOrder: editingPageId ? pages.find((p) => p.id === editingPageId)?.navOrder || pages.length + 1 : pages.length + 1,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'sitePages', id), page);
    await refreshPublicData();
    await logAudit(editingPageId ? 'CMS_PAGE_UPDATED' : 'CMS_PAGE_CREATED', id, `${editingPageId ? 'Updated' : 'Created'} page: ${page.title}`);
    setEditingPageId(null);
    setNewPage({ title: '', slug: '', summary: '', body: '', showInNav: false, published: true });
    notify(`Page "${page.title}" ${editingPageId ? 'updated' : 'saved'}.`, 'success');
  };

  const startEditPage = (pg: SitePage) => {
    setEditingPageId(pg.id);
    setNewPage({
      title: pg.title,
      slug: pg.slug,
      summary: pg.summary || '',
      body: pg.body || '',
      showInNav: Boolean(pg.showInNav),
      published: Boolean(pg.published),
    });
  };

  const deleteCmsPage = async (pg: SitePage) => {
    await deleteDoc(doc(db, 'sitePages', pg.id));
    if (editingPageId === pg.id) {
      setEditingPageId(null);
      setNewPage({ title: '', slug: '', summary: '', body: '', showInNav: false, published: true });
    }
    await refreshPublicData();
    await logAudit('CMS_PAGE_DELETED', pg.id, `Deleted page: ${pg.title}`);
    notify(`Deleted page "${pg.title}".`, 'info');
  };

  const handleMediaFilePicked = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_INLINE_FILE_BYTES) {
      notify('Direct upload supports files up to 750 KB. For larger videos/PDFs, host externally and paste the HTTPS URL below.', 'error');
      e.target.value = '';
      return;
    }
    setUploadingMedia(true);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      const inferredType: MediaAsset['type'] = file.type.includes('pdf')
        ? 'pdf'
        : file.type.includes('video')
          ? 'video'
          : 'image';
      setNewMedia((prev) => ({
        ...prev,
        title: prev.title.trim() || file.name.replace(/\.[^.]+$/, ''),
        type: inferredType,
        url: dataUrl,
        notes: prev.notes.trim() || `${file.name} (${Math.round(file.size / 1024)} KB)`,
      }));
      setUploadingMedia(false);
      notify(`Loaded "${file.name}". Click Save to Library to publish.`, 'info');
    };
    reader.onerror = () => {
      setUploadingMedia(false);
      notify('Could not read file.', 'error');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const addMediaAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMedia.url.trim()) {
      notify('Upload a file or paste an HTTPS asset URL first.', 'error');
      return;
    }
    const id = editingMediaId || makeSafeId('med');
    await setDoc(doc(db, 'mediaAssets', id), {
      title: newMedia.title.trim(),
      type: newMedia.type,
      url: newMedia.url.trim(),
      notes: newMedia.notes.trim(),
      createdAt: new Date().toISOString(),
    });
    await logAudit(editingMediaId ? 'MEDIA_ASSET_REPLACED' : 'MEDIA_ASSET_UPLOADED', id, newMedia.title.trim());
    setEditingMediaId(null);
    setNewMedia({ title: '', type: 'image', url: '', notes: '' });
    await loadRevisionsAndMedia();
    notify(editingMediaId ? 'Media asset replaced.' : 'Media asset saved to library.', 'success');
  };

  const startReplaceMedia = (m: MediaAsset) => {
    setEditingMediaId(m.id);
    setNewMedia({
      title: m.title,
      type: m.type,
      url: m.url,
      notes: m.notes || '',
    });
  };

  const deleteMediaAsset = async (id: string) => {
    await deleteDoc(doc(db, 'mediaAssets', id));
    if (editingMediaId === id) {
      setEditingMediaId(null);
      setNewMedia({ title: '', type: 'image', url: '', notes: '' });
    }
    await logAudit('MEDIA_ASSET_DELETED', id, 'Removed file from media library');
    await loadRevisionsAndMedia();
    notify('Media asset removed.', 'info');
  };

  const exportSiteJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pluracore-site-settings-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported full website configuration JSON.', 'success');
  };

  const applyImportedJson = async () => {
    try {
      const parsed = JSON.parse(importJsonText) as Partial<SiteSettings>;
      if (!parsed || typeof parsed !== 'object' || !parsed.companyName) {
        notify('Invalid site configuration JSON (missing companyName).', 'error');
        return;
      }
      const next: SiteSettings = {
        ...DEFAULT_SITE_SETTINGS,
        ...parsed,
        updatedAt: new Date().toISOString(),
      };
      setDraft(next);
      await setDoc(doc(db, 'siteSettings', 'main'), next);
      await refreshPublicData();
      await logAudit('SITE_REPLACED_FROM_JSON', 'siteSettings/main', `Replaced entire website configuration (${next.companyName})`);
      setImportJsonText('');
      notify('Whole website configuration replaced and published live!', 'success');
    } catch {
      notify('Could not parse JSON. Check formatting and try again.', 'error');
    }
  };

  const handleResetWholeWebsite = async () => {
    setSaving(true);
    try {
      const fresh: SiteSettings = {
        ...DEFAULT_SITE_SETTINGS,
        updatedAt: new Date().toISOString(),
      };
      setDraft(fresh);
      await setDoc(doc(db, 'siteSettings', 'main'), fresh);
      await refreshPublicData();
      await logAudit('SITE_RESET_DEFAULTS', 'siteSettings/main', 'Reset entire website settings to official defaults');
      setResetModalOpen(false);
      notify('Website restored to official Pluracore defaults.', 'success');
    } catch {
      notify('Could not reset website settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const sectionOrderList = draft.heroSectionOrder?.length
    ? draft.heroSectionOrder
    : Object.keys(SECTION_LABELS);

  return (
    <div className="space-y-6">
      {/* Header Toolbar */}
      <div className="bg-white rounded-xl border border-zinc-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-zinc-900">Visual Website Editor & CMS</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Edit text, homepage layout order, testimonials, navigation labels, promo videos, media library, branding, SEO, and pages.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={saving}
            onClick={() => publishSettings(true)}
            className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
          >
            Save Draft
          </button>
          <button
            disabled={saving}
            onClick={() => publishSettings(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Publishing...' : 'Publish Live'}
          </button>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1 p-1 bg-zinc-200/70 rounded-lg">
        {[
          { id: 'content' as const, label: 'Homepage & Preview', icon: Eye },
          { id: 'layout' as const, label: 'Layout & Nav Labels', icon: ArrowUp },
          { id: 'testimonials' as const, label: 'Testimonials', icon: MessageSquareQuote },
          { id: 'videos' as const, label: '2 Promo Videos', icon: Film },
          { id: 'media' as const, label: 'Media & File Uploads', icon: ImageIcon },
          { id: 'social' as const, label: 'Social Media', icon: Share2 },
          { id: 'pages' as const, label: 'Pages Manager', icon: FilePlus },
          { id: 'settings' as const, label: 'Brand & SEO', icon: Globe },
          { id: 'control' as const, label: 'Whole Site Control', icon: Sliders },
          { id: 'revisions' as const, label: 'Version History', icon: RotateCcw },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setSection(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                section === t.id ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {section === 'content' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-6 bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-900">Homepage Hero & About Content</h3>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Headline</label>
              <input
                value={draft.heroHeadline}
                onChange={(e) => setDraft({ ...draft, heroHeadline: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Description</label>
              <textarea
                rows={3}
                value={draft.heroDescription}
                onChange={(e) => setDraft({ ...draft, heroDescription: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Hero Banner Image URL</label>
              <input
                value={draft.heroImageUrl}
                onChange={(e) => setDraft({ ...draft, heroImageUrl: e.target.value })}
                className="w-full px-3 py-2 text-xs border border-zinc-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">About Company Overview</label>
              <textarea
                rows={3}
                value={draft.aboutOverview}
                onChange={(e) => setDraft({ ...draft, aboutOverview: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Mission</label>
                <textarea
                  rows={3}
                  value={draft.aboutMission}
                  onChange={(e) => setDraft({ ...draft, aboutMission: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Vision</label>
                <textarea
                  rows={3}
                  value={draft.aboutVision}
                  onChange={(e) => setDraft({ ...draft, aboutVision: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Core Values (one per line)</label>
              <textarea
                rows={3}
                value={(draft.aboutValues || []).join('\n')}
                onChange={(e) => setDraft({ ...draft, aboutValues: e.target.value.split('\n').filter(Boolean) })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Why Choose Pluracore (one per line)</label>
              <textarea
                rows={3}
                value={(draft.whyChooseUs || []).join('\n')}
                onChange={(e) => setDraft({ ...draft, whyChooseUs: e.target.value.split('\n').filter(Boolean) })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Footer Copyright Text</label>
              <input
                value={draft.footerNote}
                onChange={(e) => setDraft({ ...draft, footerNote: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
              />
            </div>
          </div>

          <div className="xl:col-span-6 bg-white rounded-xl border border-zinc-200 overflow-hidden h-fit">
            <div className="px-4 py-2.5 bg-zinc-100 border-b border-zinc-200 text-xs font-semibold text-zinc-600 flex items-center justify-between">
              <span>Live Hero Preview</span>
              <span>{draft.companyName}</span>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs font-semibold" style={{ color: draft.primaryColor }}>
                {draft.tagline}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-900 leading-tight">
                {draft.heroHeadline}
              </h1>
              <p className="text-sm text-zinc-600 leading-relaxed">{draft.heroDescription}</p>
              <div className="flex flex-wrap gap-2">
                <span
                  className="px-3.5 py-2 text-xs font-semibold text-white rounded-lg"
                  style={{ backgroundColor: draft.primaryColor }}
                >
                  Register a Domain
                </span>
                <span className="px-3.5 py-2 text-xs font-medium border border-zinc-300 rounded-lg">
                  Explore Our Services
                </span>
              </div>
              {draft.heroImageUrl && (
                <img
                  src={draft.heroImageUrl}
                  alt="Hero preview"
                  className="w-full h-52 object-cover rounded-lg border border-zinc-200 mt-4"
                />
              )}
              <div className="pt-4 border-t border-zinc-100 text-xs text-zinc-500">
                {draft.footerNote}
              </div>
            </div>
          </div>
        </div>
      )}

      {section === 'layout' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-900">Homepage Sections (Reorder, Hide or Remove)</h3>
            <p className="text-xs text-zinc-500">Reorder, remove/hide, or restore any whole section of the homepage, then click Publish Live.</p>
            <div className="space-y-2 pt-2">
              {sectionOrderList.map((key, idx) => {
                const isHidden = (draft.hiddenSections || []).includes(key);
                return (
                  <div
                    key={key}
                    className={`flex items-center justify-between gap-3 px-4 py-3 border rounded-lg ${
                      isHidden ? 'bg-red-50/50 border-red-200' : 'bg-zinc-50 border-zinc-200'
                    }`}
                  >
                    <span className={`text-sm font-medium ${isHidden ? 'line-through text-zinc-500' : 'text-zinc-900'}`}>
                      {idx + 1}. {SECTION_LABELS[key] || key}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleSectionVisibility(key)}
                        className={`px-2 py-1 text-[11px] font-semibold rounded-md cursor-pointer inline-flex items-center gap-1 ${
                          isHidden
                            ? 'bg-emerald-700 text-white'
                            : 'bg-white border border-zinc-300 text-zinc-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200'
                        }`}
                      >
                        {isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        {isHidden ? 'Restore' : 'Hide'}
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        className="p-1.5 border border-zinc-300 bg-white rounded-md disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sectionOrderList.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        className="p-1.5 border border-zinc-300 bg-white rounded-md disabled:opacity-40 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
              {EXTRA_SECTIONS.map((extra) => {
                const isHidden = (draft.hiddenSections || []).includes(extra.key);
                return (
                  <div
                    key={extra.key}
                    className={`flex items-center justify-between gap-3 px-4 py-3 border rounded-lg ${
                      isHidden ? 'bg-red-50/50 border-red-200' : 'bg-zinc-50 border-zinc-200'
                    }`}
                  >
                    <span className={`text-sm font-medium ${isHidden ? 'line-through text-zinc-500' : 'text-zinc-900'}`}>
                      {extra.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSectionVisibility(extra.key)}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer inline-flex items-center gap-1 ${
                        isHidden
                          ? 'bg-emerald-700 text-white'
                          : 'bg-white border border-zinc-300 text-zinc-700 hover:bg-red-50 hover:text-red-700 hover:border-red-200'
                      }`}
                    >
                      {isHidden ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      {isHidden ? 'Restore' : 'Hide'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-900">Navigation Menu Labels</h3>
            <p className="text-xs text-zinc-500">Rename top header menu items without touching code.</p>
            {(['services', 'academy', 'portfolio', 'insights', 'about', 'contact'] as const).map((k) => (
              <div key={k}>
                <label className="block text-xs font-medium text-zinc-700 capitalize mb-1">{k} Link Label</label>
                <input
                  value={draft.navLabels[k] || ''}
                  onChange={(e) => setDraft({ ...draft, navLabels: { ...draft.navLabels, [k]: e.target.value } })}
                  className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'testimonials' && (
        <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-zinc-900">Client & Graduate Testimonials</h3>
            <button
              type="button"
              onClick={addTestimonial}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Testimonial
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {draft.testimonials.map((t, idx) => (
              <div key={t.id} className="p-4 rounded-lg bg-zinc-50 border border-zinc-200 space-y-2.5">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-[#4C1D95]">Testimonial #{idx + 1}</span>
                  <button
                    type="button"
                    onClick={() => setDraft({ ...draft, testimonials: draft.testimonials.filter((_, i) => i !== idx) })}
                    className="text-red-600 hover:text-red-800 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <input placeholder="Name" value={t.name} onChange={(e) => updateTestimonial(idx, { name: e.target.value })} className="w-full px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-md" />
                <div className="grid grid-cols-2 gap-2">
                  <input placeholder="Role" value={t.role} onChange={(e) => updateTestimonial(idx, { role: e.target.value })} className="px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-md" />
                  <input placeholder="Organization" value={t.organization} onChange={(e) => updateTestimonial(idx, { organization: e.target.value })} className="px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-md" />
                </div>
                <input placeholder="Outcome headline" value={t.outcome} onChange={(e) => updateTestimonial(idx, { outcome: e.target.value })} className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-md" />
                <textarea rows={2} placeholder="Quote..." value={t.quote} onChange={(e) => updateTestimonial(idx, { quote: e.target.value })} className="w-full px-3 py-1.5 text-xs bg-white border border-zinc-300 rounded-md" />
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'videos' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-zinc-900">Promotional Videos ({draft.promoVideos.length})</h3>
            <button
              type="button"
              onClick={addPromoVideo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Video
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {draft.promoVideos.map((vid, idx) => (
              <div key={vid.id} className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#4C1D95]">
                    Promotional Video #{idx + 1}
                  </h3>
                  <button
                    type="button"
                    onClick={() => removePromoVideo(idx)}
                    className="text-red-600 hover:text-red-800 cursor-pointer inline-flex items-center gap-1 text-xs font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Title</label>
                  <input value={vid.title} onChange={(e) => updateVideo(idx, { title: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Description</label>
                  <textarea rows={2} value={vid.description} onChange={(e) => updateVideo(idx, { description: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Video File URL (MP4 or YouTube URL)</label>
                  <input value={vid.videoUrl} onChange={(e) => updateVideo(idx, { videoUrl: e.target.value })} placeholder="https://... or YouTube watch link" className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Thumbnail Image URL</label>
                  <input value={vid.thumbnailUrl} onChange={(e) => updateVideo(idx, { thumbnailUrl: e.target.value })} className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">CTA Label</label>
                    <input value={vid.ctaLabel} onChange={(e) => updateVideo(idx, { ctaLabel: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">Display Order</label>
                    <input type="number" value={vid.displayOrder} onChange={(e) => updateVideo(idx, { displayOrder: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'media' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={addMediaAsset} className="lg:col-span-4 bg-white rounded-xl border border-zinc-200 p-6 space-y-3 h-fit">
            <h3 className="font-display text-base font-bold text-zinc-900">
              {editingMediaId ? 'Replace Media / File' : 'Upload File or Register URL'}
            </h3>
            <label className="flex flex-col items-center justify-center gap-1.5 p-4 border-2 border-dashed border-[#4C1D95]/30 rounded-lg bg-[#F5F3FF]/50 hover:bg-[#F5F3FF] cursor-pointer text-center">
              <Upload className="w-5 h-5 text-[#4C1D95]" />
              <span className="text-xs font-semibold text-[#4C1D95]">
                {uploadingMedia ? 'Reading file...' : 'Choose File from Device (≤ 750 KB)'}
              </span>
              <span className="text-[11px] text-zinc-500">Images, PDFs, banners, or documents</span>
              <input
                type="file"
                accept="image/*,application/pdf,video/mp4,.doc,.docx,.txt"
                onChange={handleMediaFilePicked}
                className="sr-only"
              />
            </label>
            <input required placeholder="Asset title" value={newMedia.title} onChange={(e) => setNewMedia({ ...newMedia, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <select value={newMedia.type} onChange={(e) => setNewMedia({ ...newMedia, type: e.target.value as MediaAsset['type'] })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg bg-white">
              <option value="image">Image</option>
              <option value="video">Video</option>
              <option value="banner">Banner</option>
              <option value="pdf">PDF Document</option>
            </select>
            <input
              required
              type="text"
              placeholder="https://... (auto-filled when uploading a file)"
              value={newMedia.url.startsWith('data:') ? `[Uploaded File — ${Math.round(newMedia.url.length / 1024)} KB]` : newMedia.url}
              onChange={(e) => setNewMedia({ ...newMedia, url: e.target.value })}
              readOnly={newMedia.url.startsWith('data:')}
              className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg bg-zinc-50"
            />
            {newMedia.url.startsWith('data:') && (
              <button
                type="button"
                onClick={() => setNewMedia({ ...newMedia, url: '' })}
                className="text-[11px] text-red-600 font-semibold cursor-pointer"
              >
                Clear uploaded file
              </button>
            )}
            <input placeholder="Notes (optional)" value={newMedia.notes} onChange={(e) => setNewMedia({ ...newMedia, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <div className="flex gap-2">
              <button type="submit" className="flex-1 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                {editingMediaId ? 'Replace Asset' : 'Save to Library'}
              </button>
              {editingMediaId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingMediaId(null);
                    setNewMedia({ title: '', type: 'image', url: '', notes: '' });
                  }}
                  className="px-3 py-2.5 border border-zinc-300 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-8 bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            <div className="px-6 py-4 border-b border-zinc-200 font-display text-base font-bold text-zinc-900">
              Media &amp; Website Files Library ({mediaAssets.length})
            </div>
            {mediaAssets.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No files uploaded yet. Upload images, PDFs, banners, or register external URLs.</p>
            ) : (
              mediaAssets.map((m) => (
                <div key={m.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {m.type === 'image' || m.type === 'banner' ? (
                      <img src={m.url} alt={m.title} className="w-11 h-11 rounded-md object-cover border border-zinc-200 shrink-0 bg-zinc-50" />
                    ) : (
                      <div className="w-11 h-11 rounded-md bg-[#F5F3FF] text-[#4C1D95] flex items-center justify-center shrink-0 text-[10px] font-bold uppercase">
                        {m.type}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-zinc-900 truncate">{m.title}</p>
                      <p className="text-xs text-zinc-500 truncate">
                        {m.type.toUpperCase()} · {m.url.startsWith('data:') ? 'Uploaded File' : m.url}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(m.url);
                        notify('Asset URL copied.', 'success');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-zinc-300 text-xs rounded-md cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> Copy
                    </button>
                    <button
                      type="button"
                      onClick={() => startReplaceMedia(m)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#DDD6FE] text-[#4C1D95] text-xs font-semibold rounded-md cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" /> Replace
                    </button>
                    <button type="button" onClick={() => deleteMediaAsset(m.id)} className="text-red-600 cursor-pointer p-1.5">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {section === 'social' && (
        <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-zinc-900">Social Media Links Manager</h3>
            <button
              type="button"
              onClick={addSocial}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Platform
            </button>
          </div>
          <div className="space-y-3">
            {draft.socialLinks.map((soc, idx) => (
              <div key={soc.id} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded-lg bg-zinc-50 border border-zinc-200">
                <input value={soc.label} onChange={(e) => updateSocial(idx, 'label', e.target.value)} className="sm:col-span-3 px-3 py-1.5 text-sm bg-white border border-zinc-300 rounded-md" />
                <input value={soc.url} onChange={(e) => updateSocial(idx, 'url', e.target.value)} placeholder="https://..." className="sm:col-span-6 px-3 py-1.5 text-xs font-mono bg-white border border-zinc-300 rounded-md" />
                <label className="sm:col-span-2 flex items-center gap-2 text-xs text-zinc-700 cursor-pointer">
                  <input type="checkbox" checked={soc.active} onChange={(e) => updateSocial(idx, 'active', e.target.checked)} />
                  Visible
                </label>
                <button
                  type="button"
                  onClick={() => setDraft({ ...draft, socialLinks: draft.socialLinks.filter((_, i) => i !== idx) })}
                  className="sm:col-span-1 text-red-600 hover:text-red-800 justify-self-end cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'pages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={createCmsPage} className="lg:col-span-5 bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-zinc-900">
              {editingPageId ? 'Edit / Replace Page' : 'Create New Website Page'}
            </h3>
            <input required placeholder="Page Title" value={newPage.title} onChange={(e) => setNewPage({ ...newPage, title: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <input required placeholder="URL Slug (e.g. careers or privacy)" value={newPage.slug} onChange={(e) => setNewPage({ ...newPage, slug: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
            <input placeholder="Short Summary" value={newPage.summary} onChange={(e) => setNewPage({ ...newPage, summary: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <textarea required rows={5} placeholder="Page Body Content..." value={newPage.body} onChange={(e) => setNewPage({ ...newPage, body: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
            <div className="flex items-center gap-5 text-xs text-zinc-700">
              <label className="flex items-center gap-2"><input type="checkbox" checked={newPage.showInNav} onChange={(e) => setNewPage({ ...newPage, showInNav: e.target.checked })} /> Show in Top Nav</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={newPage.published} onChange={(e) => setNewPage({ ...newPage, published: e.target.checked })} /> Published</label>
            </div>
            <div className="flex gap-2">
              <button type="submit" className="flex-1 py-2.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer">
                {editingPageId ? 'Update / Replace Page' : 'Save CMS Page'}
              </button>
              {editingPageId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPageId(null);
                    setNewPage({ title: '', slug: '', summary: '', body: '', showInNav: false, published: true });
                  }}
                  className="px-3 py-2.5 border border-zinc-300 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            <div className="px-6 py-4 border-b border-zinc-200 font-display text-base font-bold text-zinc-900">
              Custom CMS Pages ({pages.length})
            </div>
            {pages.length === 0 ? (
              <p className="p-6 text-sm text-zinc-500">No custom pages created yet.</p>
            ) : (
              pages.map((pg) => (
                <div key={pg.id} className="p-5 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-zinc-900">{pg.title}</p>
                    <p className="text-xs text-zinc-500 font-mono">/#/page/{pg.slug} · {pg.published ? 'Published' : 'Draft'}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditPage(pg)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-[#DDD6FE] text-[#4C1D95] text-xs font-semibold rounded-md cursor-pointer"
                    >
                      <Pencil className="w-3 h-3" /> Edit / Replace
                    </button>
                    <button type="button" onClick={() => deleteCmsPage(pg)} className="text-red-600 hover:text-red-800 cursor-pointer p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {section === 'settings' && (
        <div className="bg-white rounded-xl border border-zinc-200 p-6 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Company Name</label>
            <input value={draft.companyName} onChange={(e) => setDraft({ ...draft, companyName: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Tagline</label>
            <input value={draft.tagline} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Official Email</label>
            <input value={draft.officialEmail} onChange={(e) => setDraft({ ...draft, officialEmail: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Official WhatsApp Number</label>
            <input value={draft.whatsappNumber} onChange={(e) => setDraft({ ...draft, whatsappNumber: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg font-mono" />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Logo URL</label>
            <input value={draft.logoUrl} onChange={(e) => setDraft({ ...draft, logoUrl: e.target.value })} className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Primary Color</label>
              <input type="color" value={draft.primaryColor} onChange={(e) => setDraft({ ...draft, primaryColor: e.target.value })} className="w-full h-10 border border-zinc-300 rounded-lg cursor-pointer" />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Accent Color</label>
              <input type="color" value={draft.accentColor} onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })} className="w-full h-10 border border-zinc-300 rounded-lg cursor-pointer" />
            </div>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-zinc-700 mb-1">SEO Title</label>
            <input value={draft.seoTitle} onChange={(e) => setDraft({ ...draft, seoTitle: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-zinc-700 mb-1">SEO Description</label>
            <textarea rows={2} value={draft.seoDescription} onChange={(e) => setDraft({ ...draft, seoDescription: e.target.value })} className="w-full px-3 py-2 text-sm border border-zinc-300 rounded-lg" />
          </div>
        </div>
      )}

      {section === 'control' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-900">
              Super Admin Full Website Edit, Replace &amp; Reset Control
            </h3>
            <p className="text-xs text-zinc-600">
              Backup, replace, or reset the entire Pluracore website configuration (all homepage text, layout order, hidden sections, branding, social media, promo videos, testimonials, nav labels, SEO, and templates).
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={exportSiteJson}
                className="px-4 py-2.5 bg-[#0F172A] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" /> Export Whole Website JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft({ ...draft, hiddenSections: [] });
                  notify('All sections restored in draft. Click Publish Live to apply.', 'info');
                }}
                className="px-4 py-2.5 border border-[#4C1D95] text-[#4C1D95] text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-4 h-4" /> Restore All Sections
              </button>
              <button
                type="button"
                onClick={() => setResetModalOpen(true)}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" /> Reset Whole Website to Defaults
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-zinc-200 p-6 space-y-3">
            <h4 className="font-display text-sm font-bold text-zinc-900">Replace Whole Website From JSON Backup</h4>
            <p className="text-xs text-zinc-500">
              Paste a previously exported website JSON configuration below to replace the entire live site immediately.
            </p>
            <textarea
              rows={8}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='{"companyName": "PLURACORE BUSINESS SOLUTIONS", ...}'
              className="w-full px-3 py-2 text-xs font-mono border border-zinc-300 rounded-lg"
            />
            <button
              type="button"
              disabled={!importJsonText.trim()}
              onClick={applyImportedJson}
              className="px-5 py-2.5 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
            >
              Replace &amp; Publish Entire Website
            </button>
          </div>
        </div>
      )}

      {section === 'revisions' && (
        <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
          {revisions.length === 0 ? (
            <p className="p-6 text-sm text-zinc-500">Save a draft or publish changes to begin recording website version history.</p>
          ) : (
            revisions.map((rev) => (
              <div key={rev.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-zinc-900">{rev.label}</p>
                  <p className="text-xs text-zinc-500">{formatDateTime(rev.savedAt)} · by {rev.savedBy}</p>
                </div>
                <button
                  onClick={() => restoreRevision(rev)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-zinc-300 text-xs font-semibold rounded-lg hover:bg-zinc-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Restore Version
                </button>
              </div>
            ))
          )}
        </div>
      )}

      <Modal
        open={resetModalOpen}
        onClose={() => setResetModalOpen(false)}
        title="Reset Whole Website to Defaults?"
        subtitle="This replaces all live homepage copy, layout order, branding, social links, videos, and testimonials."
      >
        <div className="space-y-4">
          <p className="text-sm text-zinc-700">
            Your previous snapshot remains recoverable inside <strong>Version History</strong>. Are you sure you want to reset the live site settings to official Pluracore defaults?
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setResetModalOpen(false)}
              className="px-4 py-2 border border-zinc-300 text-xs font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleResetWholeWebsite}
              className="px-4 py-2 bg-red-600 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Resetting...' : 'Yes, Reset Website'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
