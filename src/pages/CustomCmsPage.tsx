import React from 'react';
import { usePlatform } from '../context/PlatformContext';
import { SafeImage } from '../components/BrandUI';
import { formatDate } from '../lib/format';

export const CustomCmsPage: React.FC = () => {
  const { pages, activePageSlug, navigate } = usePlatform();
  const page = pages.find((p) => p.slug === activePageSlug && p.published);

  if (!page) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-zinc-900">Page Not Found</h1>
        <p className="text-sm text-zinc-600 mt-2 mb-6">
          This CMS page does not exist or has not been published yet.
        </p>
        <button
          onClick={() => navigate('home')}
          className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Return Home
        </button>
      </div>
    );
  }

  return (
    <article className="bg-[#FAFAFC] py-12 min-h-[70vh]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
          {page.bannerUrl && (
            <SafeImage src={page.bannerUrl} alt={page.title} className="w-full h-64 object-cover" />
          )}
          <div className="p-8 sm:p-12">
            <p className="text-xs text-zinc-500">Updated {formatDate(page.updatedAt)}</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-zinc-900 mt-2">
              {page.title}
            </h1>
            {page.summary && (
              <p className="text-base text-zinc-600 mt-3 leading-relaxed">{page.summary}</p>
            )}
            <div className="mt-8 pt-6 border-t border-zinc-200 space-y-4 text-sm sm:text-base text-zinc-700 leading-relaxed whitespace-pre-line">
              {page.body}
            </div>
          </div>
        </div>
      </div>
    </article>
  );
};
