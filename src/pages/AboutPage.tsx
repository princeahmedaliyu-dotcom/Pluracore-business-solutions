import React from 'react';
import { CheckCircle2, Mail, MessageCircle, ArrowUpRight } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { SafeImage } from '../components/BrandUI';
import { buildWhatsAppLink, safeExternalUrl } from '../lib/format';

export const AboutPage: React.FC = () => {
  const { settings, navigate } = usePlatform();

  return (
    <div className="bg-[#FAFAFC] py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch bg-white rounded-xl border border-zinc-200 p-6 sm:p-10">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-[#4C1D95] mb-2">About Pluracore</p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-zinc-900 tracking-tight">
              {settings.companyName}
            </h1>
            <p className="text-sm font-medium text-zinc-500 mt-2">{settings.tagline}</p>
            <p className="text-base text-zinc-700 leading-relaxed mt-5">
              {settings.aboutOverview}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                onClick={() => navigate('services')}
                className="px-5 py-2.5 bg-[#4C1D95] text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Explore Services
              </button>
              <button
                onClick={() => navigate('contact')}
                className="px-5 py-2.5 border border-zinc-300 text-zinc-800 text-sm font-medium rounded-lg cursor-pointer"
              >
                Contact Our Team
              </button>
            </div>
          </div>
          <div className="lg:col-span-6">
            <SafeImage
              src={settings.heroImageUrl}
              alt="Pluracore Business Solutions corporate team"
              className="w-full h-72 lg:h-full object-cover rounded-lg"
            />
          </div>
        </div>

        {/* Executive Leadership */}
        <div className="bg-white rounded-xl border border-[#DDD6FE] p-6 sm:p-8 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div className="md:col-span-2 space-y-1.5">
            <p className="text-xs font-bold uppercase tracking-wider text-[#4C1D95]">Executive Leadership &amp; Authorship</p>
            <h2 className="font-display text-2xl font-bold text-zinc-900">Aliyu Gentle Ahmed</h2>
            <p className="text-sm font-semibold text-[#9A7422]">
              Main Owner &amp; Founder, Pluracore Business Solutions · Director, Pluracore Digital Academy
            </p>
            <p className="text-sm text-zinc-600 leading-relaxed pt-1">
              Aliyu Gentle Ahmed oversees all corporate operations, technology delivery, academic curriculum, and official certification authentication across Pluracore, and is the author of every textbook and course publication in the Pluracore Digital Academy Library.
            </p>
          </div>
          <div className="rounded-xl bg-[#F5F3FF] border border-[#DDD6FE] p-4 text-xs space-y-2 text-[#2E1065]">
            <p className="font-bold text-sm">Official Roles</p>
            <p>• Company Owner &amp; Founder</p>
            <p>• Director of Pluracore Digital Academy</p>
            <p>• Author of All Academy Textbooks &amp; Guides</p>
          </div>
        </div>

        {/* Mission & Vision */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-zinc-200 p-8">
            <h2 className="font-display text-xl font-bold text-[#4C1D95] mb-3">Our Mission</h2>
            <p className="text-sm sm:text-base text-zinc-700 leading-relaxed">
              {settings.aboutMission}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-zinc-200 p-8">
            <h2 className="font-display text-xl font-bold text-[#4C1D95] mb-3">Our Vision</h2>
            <p className="text-sm sm:text-base text-zinc-700 leading-relaxed">
              {settings.aboutVision}
            </p>
          </div>
        </div>

        {/* Core Values & Why Choose Us */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-xl border border-zinc-200 p-8">
            <h2 className="font-display text-xl font-bold text-zinc-900 mb-5">Core Values</h2>
            <ul className="space-y-3">
              {settings.aboutValues.map((val, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-zinc-700">
                  <CheckCircle2 className="w-4 h-4 text-[#4C1D95] shrink-0 mt-0.5" />
                  <span>{val}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="bg-white rounded-xl border border-zinc-200 p-8">
            <h2 className="font-display text-xl font-bold text-zinc-900 mb-5">Why Choose Pluracore</h2>
            <ul className="space-y-3">
              {settings.whyChooseUs.map((item, i) => (
                <li key={i} className="flex items-start gap-3 text-sm text-zinc-700">
                  <CheckCircle2 className="w-4 h-4 text-[#C9A24B] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Direct Contact & Social Strip */}
        <div className="bg-[#2E1065] text-white rounded-xl p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <h2 className="font-display text-2xl font-bold">Official Channels</h2>
            <p className="text-sm text-zinc-200 mt-1">{settings.officeAddress}</p>
            <div className="mt-4 flex flex-wrap gap-6 text-sm">
              <a href={`mailto:${settings.officialEmail}`} className="inline-flex items-center gap-2 hover:underline">
                <Mail className="w-4 h-4 text-[#C9A24B]" /> {settings.officialEmail}
              </a>
              <a
                href={buildWhatsAppLink(settings.whatsappNumber)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 hover:underline tabular-nums"
              >
                <MessageCircle className="w-4 h-4 text-[#C9A24B]" /> {settings.whatsappNumber}
              </a>
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            {settings.socialLinks
              .filter((s) => s.active && s.url)
              .map((s) => (
                <a
                  key={s.id}
                  href={safeExternalUrl(s.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium"
                >
                  {s.label}
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </a>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};
