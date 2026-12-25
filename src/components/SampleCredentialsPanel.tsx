import React, { useEffect, useRef, useState } from 'react';
import { Award, Eye, FileDown, FileSpreadsheet } from 'lucide-react';
import {
  SAMPLE_CERTIFICATE_NUMBER,
  SAMPLE_STUDENT_ID,
  buildSampleCertificate,
  buildSampleTranscriptEnrollment,
  downloadCertificatePdf,
  downloadTranscriptPdf,
} from '../lib/pdfGenerator';
import { Modal } from './BrandUI';
import { Course, SiteSettings } from '../types/pluracore';

interface Props {
  courses: Course[];
  settings: SiteSettings;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  title?: string;
}

export const SampleCredentialsPanel: React.FC<Props> = ({
  courses,
  settings,
  onNotify,
  title = 'Ready-Made Reference Samples (Certificates & Transcript)',
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    title: string;
    blobUrl: string;
    onDownload: () => Promise<Blob | void>;
  } | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const closePreview = () => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setPreview(null);
  };

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, []);

  const openSample = async (kind: 'completion' | 'participation' | 'transcript') => {
    setBusyId(`prev-${kind}`);
    try {
      let blob: Blob | void;
      let docTitle = '';
      let onDownload: () => Promise<Blob | void>;
      if (kind === 'transcript') {
        const { enrollment, course } = buildSampleTranscriptEnrollment(courses, settings);
        blob = await downloadTranscriptPdf(enrollment, course, settings, SAMPLE_CERTIFICATE_NUMBER, 'blob');
        docTitle = 'Sample Official Academic Transcript';
        onDownload = () => downloadTranscriptPdf(enrollment, course, settings, SAMPLE_CERTIFICATE_NUMBER, 'download');
      } else {
        const cert = buildSampleCertificate(kind, courses, settings);
        blob = await downloadCertificatePdf(cert, settings, 'blob');
        docTitle =
          kind === 'participation'
            ? 'Sample Certificate of Participation'
            : 'Sample Certificate of Completion';
        onDownload = () => downloadCertificatePdf(cert, settings, 'download');
      }
      if (blob instanceof Blob) {
        if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        setPreview({ title: docTitle, blobUrl: url, onDownload });
      }
    } catch {
      onNotify('Could not generate sample PDF preview.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const downloadSample = async (kind: 'completion' | 'participation' | 'transcript') => {
    setBusyId(`dl-${kind}`);
    try {
      if (kind === 'transcript') {
        const { enrollment, course } = buildSampleTranscriptEnrollment(courses, settings);
        await downloadTranscriptPdf(enrollment, course, settings, SAMPLE_CERTIFICATE_NUMBER, 'download');
      } else {
        const cert = buildSampleCertificate(kind, courses, settings);
        await downloadCertificatePdf(cert, settings, 'download');
      }
      onNotify('Sample reference PDF downloaded.', 'success');
    } catch {
      onNotify('Could not download sample PDF.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-[#DDD6FE] p-5 space-y-4">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
          Reference &amp; Showcase Gallery
        </p>
        <h3 className="font-display text-base font-bold text-zinc-900 mt-0.5">{title}</h3>
        <p className="text-xs text-zinc-600 mt-1">
          Inspect or print official Pluracore samples anytime with distinct{' '}
          <span className="font-mono font-semibold">Student ID: {SAMPLE_STUDENT_ID}</span> and{' '}
          <span className="font-mono font-semibold">Cert. No.: {SAMPLE_CERTIFICATE_NUMBER}</span>, stamped{' '}
          <strong>SAMPLE REFERENCE</strong>.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="rounded-xl border border-zinc-200 bg-[#FAFAFC] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <Award className="w-5 h-5 text-[#4C1D95]" />
            <p className="text-sm font-bold text-zinc-900">Sample Completion Certificate</p>
            <p className="text-xs text-zinc-500">Landscape A4 with logo, gold seal, Student ID, Cert. No., and executive signatures.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busyId === 'prev-completion'}
              onClick={() => openSample('completion')}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 border border-[#4C1D95] text-[#4C1D95] bg-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> View
            </button>
            <button
              type="button"
              disabled={busyId === 'dl-completion'}
              onClick={() => downloadSample('completion')}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" /> Print PDF
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-[#E5C97B] bg-[#FFFBEB]/50 p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <Award className="w-5 h-5 text-[#9A7422]" />
            <p className="text-sm font-bold text-zinc-900">Sample Participation Certificate</p>
            <p className="text-xs text-zinc-500">For workshops, bootcamps, and seminar cohorts ready for partner review.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busyId === 'prev-participation'}
              onClick={() => openSample('participation')}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 border border-[#C9A24B] text-[#785914] bg-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> View
            </button>
            <button
              type="button"
              disabled={busyId === 'dl-participation'}
              onClick={() => downloadSample('participation')}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-[#C9A24B] text-[#1A0A3B] text-xs font-bold rounded-lg cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" /> Print PDF
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-zinc-300 bg-[#FAFAFC] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <FileSpreadsheet className="w-5 h-5 text-[#0F172A]" />
            <p className="text-sm font-bold text-zinc-900">Sample Academic Transcript</p>
            <p className="text-xs text-zinc-500">Full 10-module score breakdown, GPA standing bar, grading key, and remarks.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busyId === 'prev-transcript'}
              onClick={() => openSample('transcript')}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 border border-zinc-400 text-zinc-800 bg-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> View
            </button>
            <button
              type="button"
              disabled={busyId === 'dl-transcript'}
              onClick={() => downloadSample('transcript')}
              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-[#0F172A] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" /> Print PDF
            </button>
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(preview)}
        onClose={closePreview}
        title={preview?.title || 'Sample Preview'}
        subtitle="Stamped SAMPLE REFERENCE for internal review and showcase"
        maxWidth="max-w-5xl"
      >
        {preview && (
          <div className="space-y-4">
            <iframe
              src={preview.blobUrl}
              title={preview.title}
              className="w-full h-[70vh] rounded-lg border border-zinc-200 bg-zinc-100"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={closePreview}
                className="px-4 py-2 border border-zinc-300 text-zinc-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => preview.onDownload()}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <FileDown className="w-4 h-4" /> Download / Print PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
