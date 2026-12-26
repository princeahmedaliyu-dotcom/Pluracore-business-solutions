import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Copy,
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { db, makeSafeId } from '../../lib/firebase';
import { usePlatform } from '../../context/PlatformContext';
import { DEFAULT_BOOK_AUTHOR } from '../../data/defaults';
import { formatDate, safeExternalUrl } from '../../lib/format';
import { Modal } from '../../components/BrandUI';
import { LibraryResource, MediaAsset } from '../../types/pluracore';

interface Props {
  mediaAssets: MediaAsset[];
  libraryResources: LibraryResource[];
  onRefresh: () => Promise<void>;
}

const emptyMediaForm = {
  id: '',
  title: '',
  type: 'image' as MediaAsset['type'],
  url: '',
  notes: '',
};

const emptyLibForm = {
  id: '',
  title: '',
  category: 'Reference Books' as LibraryResource['category'],
  author: DEFAULT_BOOK_AUTHOR,
  courseId: '',
  description: '',
  resourceUrl: '',
  fileType: 'PDF' as NonNullable<LibraryResource['fileType']>,
  pages: '20',
  published: true,
  restricted: false,
};

export const MediaContentHubTab: React.FC<Props> = ({
  mediaAssets,
  libraryResources,
  onRefresh,
}) => {
  const { settings, refreshPublicData, courses, profile, logAudit, notify } = usePlatform();
  const [sub, setSub] = useState<'media' | 'library'>('media');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | MediaAsset['type']>('all');

  const [mediaForm, setMediaForm] = useState(emptyMediaForm);
  const [savingMedia, setSavingMedia] = useState(false);

  const [libForm, setLibForm] = useState(emptyLibForm);
  const [savingLib, setSavingLib] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'media'; item: MediaAsset }
    | { kind: 'library'; item: LibraryResource }
    | null
  >(null);
  const [deleting, setDeleting] = useState(false);

  const handleFileAttach = (
    file: File | undefined,
    target: 'media' | 'library'
  ) => {
    if (!file) return;
    if (file.size > 700 * 1024) {
      notify('Direct uploads must be 700 KB or smaller. For large videos/PDFs, paste an HTTPS link instead.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const dataUrl = reader.result;
      if (target === 'media') {
        const inferred: MediaAsset['type'] = file.type.includes('pdf')
          ? 'pdf'
          : file.type.startsWith('video/')
          ? 'video'
          : 'image';
        setMediaForm((prev) => ({
          ...prev,
          url: dataUrl,
          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
          type: inferred,
        }));
      } else {
        const inferred: NonNullable<LibraryResource['fileType']> = file.type.includes('pdf')
          ? 'PDF'
          : file.type.startsWith('video/')
          ? 'Video'
          : 'Document';
        setLibForm((prev) => ({
          ...prev,
          resourceUrl: dataUrl,
          title: prev.title || file.name.replace(/\.[^.]+$/, ''),
          fileType: inferred,
        }));
      }
      notify(`Loaded "${file.name}". Click Save to publish.`, 'success');
    };
    reader.readAsDataURL(file);
  };

  const saveMedia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mediaForm.title.trim() || !mediaForm.url.trim()) {
      notify('Provide both a title and a file / URL.', 'error');
      return;
    }
    setSavingMedia(true);
    try {
      const id = mediaForm.id || makeSafeId('med');
      const now = new Date().toISOString();
      const existing = mediaAssets.find((m) => m.id === id);
      const payload: MediaAsset = {
        id,
        title: mediaForm.title.trim(),
        type: mediaForm.type,
        url: mediaForm.url.trim(),
        notes: mediaForm.notes.trim(),
        createdAt: existing?.createdAt || now,
      };
      await setDoc(doc(db, 'mediaAssets', id), payload, { merge: true });
      await logAudit(existing ? 'MEDIA_ASSET_UPDATED' : 'MEDIA_ASSET_CREATED', payload.title, payload.type);
      setMediaForm(emptyMediaForm);
      await onRefresh();
      notify(existing ? 'Website file updated.' : 'File uploaded to Website Media Hub.', 'success');
    } catch {
      notify('Could not save media asset. Confirm Super Admin sign-in.', 'error');
    } finally {
      setSavingMedia(false);
    }
  };

  const saveLibraryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!libForm.title.trim() || !libForm.resourceUrl.trim()) {
      notify('Provide both a title and a PDF / file / video URL.', 'error');
      return;
    }
    setSavingLib(true);
    try {
      const id = libForm.id || makeSafeId('lib');
      const now = new Date().toISOString();
      const existing = libraryResources.find((r) => r.id === id);
      const course = courses.find((c) => c.id === libForm.courseId);
      const payload: LibraryResource = {
        id,
        title: libForm.title.trim(),
        category: libForm.category,
        author: libForm.author.trim() || DEFAULT_BOOK_AUTHOR,
        courseId: libForm.courseId || '',
        courseTitle: course?.title || '',
        description: libForm.description.trim(),
        resourceUrl: libForm.resourceUrl.trim(),
        fileType: libForm.fileType,
        pages: Number(libForm.pages) > 0 ? Number(libForm.pages) : undefined,
        published: libForm.published,
        restricted: libForm.restricted,
        uploadedBy: profile?.email || 'management',
        createdAt: existing?.createdAt || now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'libraryResources', id), payload, { merge: true });
      await logAudit(existing ? 'LIBRARY_RESOURCE_UPDATED' : 'LIBRARY_RESOURCE_CREATED', payload.title, payload.category);
      setLibForm(emptyLibForm);
      await onRefresh();
      notify(existing ? 'Library item updated.' : 'Uploaded directly to Student Portal Library.', 'success');
    } catch {
      notify('Could not save library item.', 'error');
    } finally {
      setSavingLib(false);
    }
  };

  const applyToWebsite = async (
    asset: MediaAsset,
    slot: 'hero' | 'logo' | 'video1' | 'video2'
  ) => {
    try {
      const now = new Date().toISOString();
      if (slot === 'hero') {
        await setDoc(doc(db, 'siteSettings', 'main'), { heroImageUrl: asset.url, updatedAt: now }, { merge: true });
        await refreshPublicData();
        notify(`Applied "${asset.title}" as Website Hero Banner.`, 'success');
      } else if (slot === 'logo') {
        await setDoc(doc(db, 'siteSettings', 'main'), { logoUrl: asset.url, updatedAt: now }, { merge: true });
        await refreshPublicData();
        notify(`Applied "${asset.title}" as Company Logo.`, 'success');
      } else {
        const idx = slot === 'video1' ? 0 : 1;
        const videos = [...(settings.promoVideos || [])];
        if (!videos[idx]) {
          videos[idx] = {
            id: `promo-${idx + 1}`,
            title: asset.title,
            subtitle: `Featured Campaign 0${idx + 1}`,
            description: asset.notes || 'Official Pluracore showcase video.',
            videoUrl: asset.type === 'video' ? asset.url : '',
            thumbnailUrl: asset.type !== 'video' ? asset.url : '',
            ctaLabel: 'Explore More',
            ctaRoute: 'services',
            displayOrder: idx + 1,
          };
        } else {
          videos[idx] = {
            ...videos[idx],
            ...(asset.type === 'video' ? { videoUrl: asset.url } : { thumbnailUrl: asset.url }),
          };
        }
        await setDoc(doc(db, 'siteSettings', 'main'), { promoVideos: videos, updatedAt: now }, { merge: true });
        await refreshPublicData();
        notify(`Applied "${asset.title}" to Promo Video Slot #${idx + 1}.`, 'success');
      }
      await logAudit('MEDIA_APPLIED_TO_SITE', slot, asset.title);
    } catch {
      notify('Could not apply asset to live website.', 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'media') {
        await deleteDoc(doc(db, 'mediaAssets', deleteTarget.item.id));
        await logAudit('MEDIA_ASSET_DELETED', deleteTarget.item.title, deleteTarget.item.type);
      } else {
        await deleteDoc(doc(db, 'libraryResources', deleteTarget.item.id));
        await logAudit('LIBRARY_RESOURCE_DELETED', deleteTarget.item.title, deleteTarget.item.category);
      }
      setDeleteTarget(null);
      await onRefresh();
      notify('Item permanently deleted.', 'info');
    } catch {
      notify('Could not delete item.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const copyUrl = (url: string) => {
    navigator.clipboard?.writeText(url);
    notify('Asset URL copied to clipboard.', 'success');
  };

  const filteredMedia = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mediaAssets.filter((m) => {
      if (typeFilter !== 'all' && m.type !== typeFilter) return false;
      if (!q) return true;
      return `${m.title} ${m.type} ${m.notes || ''}`.toLowerCase().includes(q);
    });
  }, [mediaAssets, search, typeFilter]);

  const filteredLib = useMemo(() => {
    const q = search.trim().toLowerCase();
    return libraryResources.filter((r) => {
      if (!q) return true;
      return `${r.title} ${r.author} ${r.category} ${r.courseTitle || ''} ${r.description || ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [libraryResources, search]);

  const mediaIcon = (type: MediaAsset['type']) => {
    switch (type) {
      case 'video':
        return Video;
      case 'pdf':
        return FileText;
      default:
        return ImageIcon;
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-xl border border-zinc-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
            Universal Website File Manager
          </p>
          <h2 className="font-display text-lg font-bold text-zinc-900">
            Media, Pictures, Videos, PDFs &amp; Library Content Hub
          </h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Upload, create, edit, replace, or delete any file across the entire website — and apply banners, logos, or videos live with one click.
          </p>
        </div>
        <div className="flex gap-1.5 bg-zinc-100 p-1 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setSub('media')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              sub === 'media' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
            }`}
          >
            Site Files &amp; Media ({mediaAssets.length})
          </button>
          <button
            type="button"
            onClick={() => setSub('library')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
              sub === 'library' ? 'bg-white text-[#4C1D95] shadow-sm' : 'text-zinc-600'
            }`}
          >
            Student Library Books ({libraryResources.length})
          </button>
        </div>
      </div>

      {sub === 'media' ? (
        <div className="space-y-5">
          {/* Upload / Edit Form */}
          <form onSubmit={saveMedia} className="bg-white rounded-xl border border-[#DDD6FE] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold text-[#2E1065] inline-flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#C9A24B]" />
                {mediaForm.id ? 'Edit / Replace Media Asset' : 'Upload or Add Any File, Picture, Video or PDF'}
              </p>
              {mediaForm.id && (
                <button
                  type="button"
                  onClick={() => setMediaForm(emptyMediaForm)}
                  className="text-zinc-500 hover:text-zinc-800 cursor-pointer font-semibold"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="Title (e.g. Homepage Hero Banner)"
                value={mediaForm.title}
                onChange={(e) => setMediaForm({ ...mediaForm, title: e.target.value })}
                className="sm:col-span-2 px-3 py-2 border border-zinc-300 rounded-lg"
              />
              <select
                value={mediaForm.type}
                onChange={(e) => setMediaForm({ ...mediaForm, type: e.target.value as MediaAsset['type'] })}
                className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              >
                <option value="image">Picture / Image</option>
                <option value="banner">Hero / Section Banner</option>
                <option value="video">Video</option>
                <option value="pdf">PDF / Document</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                required
                type="text"
                placeholder="Paste HTTPS URL or click Upload File (≤ 700 KB)"
                value={mediaForm.url}
                onChange={(e) => setMediaForm({ ...mediaForm, url: e.target.value })}
                className="flex-1 px-3 py-2 border border-zinc-300 rounded-lg"
              />
              <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#4C1D95] text-[#4C1D95] bg-[#F5F3FF] hover:bg-[#EDE9FE] font-semibold rounded-lg cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                Choose File
                <input
                  type="file"
                  accept="image/*,video/*,.pdf,.doc,.docx,.ppt,.pptx"
                  className="sr-only"
                  onChange={(e) => handleFileAttach(e.target.files?.[0], 'media')}
                />
              </label>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 items-center">
              <input
                placeholder="Optional notes / where this file is used on the website"
                value={mediaForm.notes}
                onChange={(e) => setMediaForm({ ...mediaForm, notes: e.target.value })}
                className="flex-1 w-full px-3 py-2 border border-zinc-300 rounded-lg"
              />
              <button
                type="submit"
                disabled={savingMedia}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white font-semibold rounded-lg cursor-pointer shrink-0 disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5" />
                {savingMedia ? 'Saving...' : mediaForm.id ? 'Save Changes' : 'Save to Hub'}
              </button>
            </div>
          </form>

          {/* Search & Filter */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                placeholder="Search pictures, banners, videos, or PDFs..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {(['all', 'image', 'banner', 'video', 'pdf'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-3 py-1.5 text-[11px] font-semibold uppercase rounded-md border cursor-pointer ${
                    typeFilter === t
                      ? 'bg-[#4C1D95] text-white border-[#4C1D95]'
                      : 'bg-white text-zinc-700 border-zinc-200'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Grid */}
          {filteredMedia.length === 0 ? (
            <div className="bg-white rounded-xl border border-zinc-200 p-10 text-center text-sm text-zinc-500">
              <FolderOpen className="w-9 h-9 text-zinc-300 mx-auto mb-2" />
              No media assets uploaded yet. Add any picture, banner, video, or PDF above.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredMedia.map((asset) => {
                const Icon = mediaIcon(asset.type);
                const isImg = asset.type === 'image' || asset.type === 'banner';
                return (
                  <div key={asset.id} className="bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col">
                    <div className="h-36 bg-zinc-100 flex items-center justify-center relative overflow-hidden">
                      {isImg ? (
                        <img
                          src={asset.url}
                          alt={asset.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Icon className="w-10 h-10 text-[#4C1D95]/70" />
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-white text-[10px] font-bold uppercase">
                        {asset.type}
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-xs">
                      <div>
                        <p className="font-bold text-zinc-900 truncate">{asset.title}</p>
                        {asset.notes && <p className="text-zinc-500 line-clamp-2 mt-0.5">{asset.notes}</p>}
                        <p className="text-[11px] text-zinc-400 mt-1">{formatDate(asset.createdAt)}</p>
                      </div>

                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          {isImg && (
                            <>
                              <button
                                type="button"
                                onClick={() => applyToWebsite(asset, 'hero')}
                                className="px-2 py-1 rounded border border-[#DDD6FE] bg-[#F5F3FF] text-[#4C1D95] font-semibold cursor-pointer"
                              >
                                Use as Hero
                              </button>
                              <button
                                type="button"
                                onClick={() => applyToWebsite(asset, 'logo')}
                                className="px-2 py-1 rounded border border-zinc-200 bg-zinc-50 text-zinc-700 font-semibold cursor-pointer"
                              >
                                Use as Logo
                              </button>
                            </>
                          )}
                          {(asset.type === 'video' || isImg) && (
                            <>
                              <button
                                type="button"
                                onClick={() => applyToWebsite(asset, 'video1')}
                                className="px-2 py-1 rounded border border-amber-200 bg-amber-50 text-amber-900 font-semibold cursor-pointer"
                              >
                                Promo #1
                              </button>
                              <button
                                type="button"
                                onClick={() => applyToWebsite(asset, 'video2')}
                                className="px-2 py-1 rounded border border-amber-200 bg-amber-50 text-amber-900 font-semibold cursor-pointer"
                              >
                                Promo #2
                              </button>
                            </>
                          )}
                        </div>
                        <div className="flex items-center justify-between pt-2 border-t border-zinc-100">
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyUrl(asset.url)}
                              title="Copy URL"
                              className="p-1.5 rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <a
                              href={safeExternalUrl(asset.url)}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Open file"
                              className="p-1.5 rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setMediaForm({
                                  id: asset.id,
                                  title: asset.title,
                                  type: asset.type,
                                  url: asset.url,
                                  notes: asset.notes || '',
                                })
                              }
                              className="p-1.5 rounded border border-zinc-200 text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget({ kind: 'media', item: asset })}
                              className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {/* Student Library Upload / Edit */}
          <form onSubmit={saveLibraryItem} className="bg-white rounded-xl border border-[#DDD6FE] p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-display text-sm font-bold text-[#2E1065] inline-flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#4C1D95]" />
                {libForm.id ? 'Edit Library Book / Material' : 'Add Book, PDF or Video to Student Portal Library'}
              </p>
              {libForm.id && (
                <button
                  type="button"
                  onClick={() => setLibForm(emptyLibForm)}
                  className="text-zinc-500 hover:text-zinc-800 cursor-pointer font-semibold"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                required
                placeholder="Book / Material Title"
                value={libForm.title}
                onChange={(e) => setLibForm({ ...libForm, title: e.target.value })}
                className="sm:col-span-2 px-3 py-2 border border-zinc-300 rounded-lg"
              />
              <input
                required
                placeholder="Author"
                value={libForm.author}
                onChange={(e) => setLibForm({ ...libForm, author: e.target.value })}
                className="px-3 py-2 border border-zinc-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={libForm.category}
                onChange={(e) => setLibForm({ ...libForm, category: e.target.value as LibraryResource['category'] })}
                className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              >
                <option>Course Textbooks</option>
                <option>Reference Books</option>
                <option>Study Guides</option>
                <option>Lecture Notes</option>
                <option>Video Lessons</option>
                <option>Templates & Worksheets</option>
              </select>
              <select
                value={libForm.courseId}
                onChange={(e) => setLibForm({ ...libForm, courseId: e.target.value })}
                className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              >
                <option value="">All Approved Students (General)</option>
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
              <select
                value={libForm.fileType}
                onChange={(e) => setLibForm({ ...libForm, fileType: e.target.value as NonNullable<LibraryResource['fileType']> })}
                className="px-3 py-2 border border-zinc-300 rounded-lg bg-white"
              >
                <option value="PDF">PDF</option>
                <option value="Document">Document</option>
                <option value="Slides">Slides</option>
                <option value="Video">Video</option>
                <option value="Link">Link</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                required
                type="text"
                placeholder="Paste HTTPS URL or Upload File (≤ 700 KB)"
                value={libForm.resourceUrl}
                onChange={(e) => setLibForm({ ...libForm, resourceUrl: e.target.value })}
                className="flex-1 px-3 py-2 border border-zinc-300 rounded-lg"
              />
              <label className="inline-flex items-center justify-center gap-1.5 px-4 py-2 border border-[#4C1D95] text-[#4C1D95] bg-[#F5F3FF] hover:bg-[#EDE9FE] font-semibold rounded-lg cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                Upload File
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,image/*,video/*"
                  className="sr-only"
                  onChange={(e) => handleFileAttach(e.target.files?.[0], 'library')}
                />
              </label>
            </div>
            <textarea
              rows={2}
              placeholder="Short description / reading instructions..."
              value={libForm.description}
              onChange={(e) => setLibForm({ ...libForm, description: e.target.value })}
              className="w-full px-3 py-2 border border-zinc-300 rounded-lg"
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <input
                  type="number"
                  min={1}
                  placeholder="Pages"
                  value={libForm.pages}
                  onChange={(e) => setLibForm({ ...libForm, pages: e.target.value })}
                  className="w-24 px-3 py-1.5 border border-zinc-300 rounded-lg"
                />
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={libForm.published}
                    onChange={(e) => setLibForm({ ...libForm, published: e.target.checked })}
                  />
                  Published
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={libForm.restricted}
                    onChange={(e) => setLibForm({ ...libForm, restricted: e.target.checked })}
                  />
                  Restrict
                </label>
              </div>
              <button
                type="submit"
                disabled={savingLib}
                className="px-5 py-2 bg-[#4C1D95] text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
              >
                {savingLib ? 'Saving...' : libForm.id ? 'Save Changes' : 'Publish to Student Library'}
              </button>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-zinc-200 divide-y divide-zinc-100">
            {filteredLib.length === 0 ? (
              <p className="p-8 text-center text-sm text-zinc-500">
                No custom uploaded library books yet. All {courses.length} course textbooks authored by {DEFAULT_BOOK_AUTHOR} are automatically available inside the Approved Student Portal Library.
              </p>
            ) : (
              filteredLib.map((res) => (
                <div key={res.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-zinc-900 truncate">{res.title}</p>
                    <p className="text-zinc-500">
                      Author: <strong>{res.author || DEFAULT_BOOK_AUTHOR}</strong> · {res.category}
                      {res.courseTitle ? ` · ${res.courseTitle}` : ''} · {res.published ? 'Published' : 'Draft'}
                      {res.restricted ? ' · Restricted' : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={safeExternalUrl(res.resourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-50 font-semibold"
                    >
                      Open
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        setLibForm({
                          id: res.id,
                          title: res.title,
                          category: res.category,
                          author: res.author || DEFAULT_BOOK_AUTHOR,
                          courseId: res.courseId || '',
                          description: res.description || '',
                          resourceUrl: res.resourceUrl || '',
                          fileType: res.fileType || 'PDF',
                          pages: res.pages ? String(res.pages) : '',
                          published: res.published,
                          restricted: Boolean(res.restricted),
                        })
                      }
                      className="p-1.5 border border-zinc-200 rounded-lg text-zinc-700 hover:bg-zinc-50 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'library', item: res })}
                      className="p-1.5 border border-red-200 rounded-lg text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete File Permanently?"
        subtitle={deleteTarget?.item.title || ''}
        maxWidth="max-w-md"
      >
        <div className="space-y-4 text-xs text-zinc-700">
          <p>
            Are you sure you want to delete <strong>{deleteTarget?.item.title}</strong>? This cannot be undone.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="px-4 py-2 border border-zinc-300 text-zinc-700 font-semibold rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={confirmDelete}
              className="px-4 py-2 bg-red-600 text-white font-semibold rounded-lg cursor-pointer disabled:opacity-60"
            >
              {deleting ? 'Deleting...' : 'Delete Permanently'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
