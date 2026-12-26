import React, { useEffect, useRef, useState } from 'react';
import { Award, Eye, FileDown, FileSpreadsheet, Pencil, RotateCcw } from 'lucide-react';
import {
  BOOK_AUTHOR_NAME,
  SAMPLE_CERTIFICATE_NUMBER,
  SAMPLE_STUDENT_ID,
  buildSampleCertificate,
  buildSampleTranscriptEnrollment,
  downloadCertificatePdf,
  downloadTranscriptPdf,
} from '../lib/pdfGenerator';
import { Modal } from './BrandUI';
import { PdfCanvasViewer } from './PdfCanvasViewer';
import { Certificate, Course, Enrollment, SiteSettings } from '../types/pluracore';

interface Props {
  courses: Course[];
  settings: SiteSettings;
  onNotify: (message: string, tone?: 'success' | 'error' | 'info') => void;
  title?: string;
  allowEdit?: boolean;
}

export const SampleCredentialsPanel: React.FC<Props> = ({
  courses,
  settings,
  onNotify,
  title = 'Ready-Made Reference Samples (Certificates & Transcript)',
  allowEdit = true,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState<{
    title: string;
    blobUrl: string;
    blob?: Blob;
    onDownload: () => Promise<Blob | void>;
  } | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const defaultCourse = courses[0];
  const [sampleDraft, setSampleDraft] = useState({
    recipientName: 'Amina Bello',
    studentIdCode: SAMPLE_STUDENT_ID,
    certificateNumber: SAMPLE_CERTIFICATE_NUMBER,
    courseId: defaultCourse?.id || '',
    courseTitle: defaultCourse?.title || 'Website Design and Development',
    duration: defaultCourse?.duration || '10 Weeks',
    grade: 'Distinction (92%)',
    scorePercent: '92',
    issuedBy: settings.certificateTemplate?.signatory2Name || BOOK_AUTHOR_NAME,
    remarks: 'Exemplary academic mastery, consistent coursework quality, and strong practical capstone execution.',
  });

  useEffect(() => {
    if (!sampleDraft.courseId && courses[0]) {
      setSampleDraft((prev) => ({
        ...prev,
        courseId: courses[0].id,
        courseTitle: courses[0].title,
        duration: courses[0].duration,
      }));
    }
  }, [courses, sampleDraft.courseId]);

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

  const resetSample = () => {
    const c = courses[0];
    setSampleDraft({
      recipientName: 'Amina Bello',
      studentIdCode: SAMPLE_STUDENT_ID,
      certificateNumber: SAMPLE_CERTIFICATE_NUMBER,
      courseId: c?.id || '',
      courseTitle: c?.title || 'Website Design and Development',
      duration: c?.duration || '10 Weeks',
      grade: 'Distinction (92%)',
      scorePercent: '92',
      issuedBy: settings.certificateTemplate?.signatory2Name || BOOK_AUTHOR_NAME,
      remarks: 'Exemplary academic mastery, consistent coursework quality, and strong practical capstone execution.',
    });
    onNotify('Sample fields reset to official defaults.', 'info');
  };

  const buildEditedCert = (kind: 'completion' | 'participation'): Certificate => {
    const base = buildSampleCertificate(kind, courses, settings);
    return {
      ...base,
      certificateNumber: sampleDraft.certificateNumber.trim() || SAMPLE_CERTIFICATE_NUMBER,
      studentIdCode: sampleDraft.studentIdCode.trim() || SAMPLE_STUDENT_ID,
      studentName: sampleDraft.recipientName.trim() || 'Amina Bello',
      courseId: sampleDraft.courseId || base.courseId,
      courseTitle: sampleDraft.courseTitle.trim() || base.courseTitle,
      duration: sampleDraft.duration.trim() || base.duration,
      grade: kind === 'participation' ? 'Active Participant' : sampleDraft.grade.trim() || 'Distinction (92%)',
      issuedBy: sampleDraft.issuedBy.trim() || BOOK_AUTHOR_NAME,
      issuedAt: new Date().toISOString(),
    };
  };

  const buildEditedTranscript = (): { enrollment: Enrollment; course: Course | undefined } => {
    const base = buildSampleTranscriptEnrollment(courses, settings);
    const matchedCourse = courses.find((c) => c.id === sampleDraft.courseId) || base.course;
    const score = Math.min(100, Math.max(0, Number(sampleDraft.scorePercent) || 92));
    const moduleScores: Record<string, number> = {};
    (matchedCourse?.modules || []).forEach((m, i) => {
      moduleScores[m.id] = Math.min(100, Math.max(50, score + ((i % 3) - 1) * 3));
    });
    return {
      course: matchedCourse,
      enrollment: {
        ...base.enrollment,
        studentName: sampleDraft.recipientName.trim() || 'Amina Bello',
        studentIdCode: sampleDraft.studentIdCode.trim() || SAMPLE_STUDENT_ID,
        courseId: matchedCourse?.id || base.enrollment.courseId,
        courseTitle: sampleDraft.courseTitle.trim() || matchedCourse?.title || base.enrollment.courseTitle,
        progressPercent: 100,
        examScore: score,
        moduleScores,
        instructorFeedback: sampleDraft.remarks.trim(),
        certificateId: sampleDraft.certificateNumber.trim() || SAMPLE_CERTIFICATE_NUMBER,
      },
    };
  };

  const openSample = async (kind: 'completion' | 'participation' | 'transcript') => {
    setBusyId(`prev-${kind}`);
    try {
      let blob: Blob | void;
      let docTitle = '';
      let onDownload: () => Promise<Blob | void>;
      if (kind === 'transcript') {
        const { enrollment, course } = buildEditedTranscript();
        const code = sampleDraft.certificateNumber.trim() || SAMPLE_CERTIFICATE_NUMBER;
        blob = await downloadTranscriptPdf(enrollment, course, settings, code, 'blob');
        docTitle = 'Editable Sample Academic Transcript';
        onDownload = () => downloadTranscriptPdf(enrollment, course, settings, code, 'download');
      } else {
        const cert = buildEditedCert(kind);
        blob = await downloadCertificatePdf(cert, settings, 'blob');
        docTitle =
          kind === 'participation'
            ? 'Editable Sample Certificate of Participation'
            : 'Editable Sample Certificate of Completion';
        onDownload = () => downloadCertificatePdf(cert, settings, 'download');
      }
      if (blob instanceof Blob) {
        if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        setPreview({ title: docTitle, blobUrl: url, blob, onDownload });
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
        const { enrollment, course } = buildEditedTranscript();
        await downloadTranscriptPdf(
          enrollment,
          course,
          settings,
          sampleDraft.certificateNumber.trim() || SAMPLE_CERTIFICATE_NUMBER,
          'download'
        );
      } else {
        const cert = buildEditedCert(kind);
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
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#4C1D95]">
            Editable Reference &amp; Showcase Gallery
          </p>
          <h3 className="font-display text-base font-bold text-zinc-900 mt-0.5">{title}</h3>
          <p className="text-xs text-zinc-600 mt-1">
            Ready-made editable samples for review before issuing official credentials. Signed by{' '}
            <strong>{sampleDraft.issuedBy || BOOK_AUTHOR_NAME}</strong> with QR authentication barcode.
          </p>
        </div>
        {allowEdit && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#4C1D95] bg-[#F5F3FF] text-[#4C1D95] hover:bg-[#EDE9FE] text-xs font-semibold cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              {editing ? 'Hide Sample Editor' : 'Edit Sample Details'}
            </button>
            {editing && (
              <button
                type="button"
                onClick={resetSample}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 text-zinc-700 hover:bg-zinc-50 text-xs font-medium cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            )}
          </div>
        )}
      </div>

      {editing && allowEdit && (
        <div className="rounded-xl border border-[#DDD6FE] bg-[#F5F3FF]/60 p-4 space-y-3 text-xs">
          <p className="font-bold text-[#2E1065]">Customize Sample Fields (updates View &amp; Print PDF immediately)</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Recipient Name</span>
              <input
                value={sampleDraft.recipientName}
                onChange={(e) => setSampleDraft({ ...sampleDraft, recipientName: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Student ID</span>
              <input
                value={sampleDraft.studentIdCode}
                onChange={(e) => setSampleDraft({ ...sampleDraft, studentIdCode: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Certificate / Ref No.</span>
              <input
                value={sampleDraft.certificateNumber}
                onChange={(e) => setSampleDraft({ ...sampleDraft, certificateNumber: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Select Course Template</span>
              <select
                value={sampleDraft.courseId}
                onChange={(e) => {
                  const chosen = courses.find((c) => c.id === e.target.value);
                  setSampleDraft({
                    ...sampleDraft,
                    courseId: e.target.value,
                    courseTitle: chosen?.title || sampleDraft.courseTitle,
                    duration: chosen?.duration || sampleDraft.duration,
                  });
                }}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>{c.title}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Course Title (Editable)</span>
              <input
                value={sampleDraft.courseTitle}
                onChange={(e) => setSampleDraft({ ...sampleDraft, courseTitle: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Duration</span>
              <input
                value={sampleDraft.duration}
                onChange={(e) => setSampleDraft({ ...sampleDraft, duration: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Completion Grade / Standing</span>
              <input
                value={sampleDraft.grade}
                onChange={(e) => setSampleDraft({ ...sampleDraft, grade: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Transcript Exam Score (%)</span>
              <input
                type="number"
                min={0}
                max={100}
                value={sampleDraft.scorePercent}
                onChange={(e) => setSampleDraft({ ...sampleDraft, scorePercent: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-semibold text-zinc-700">Director / Signatory</span>
              <input
                value={sampleDraft.issuedBy}
                onChange={(e) => setSampleDraft({ ...sampleDraft, issuedBy: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg"
              />
            </label>
          </div>
          <label className="block space-y-1">
            <span className="font-semibold text-zinc-700">Transcript Remarks</span>
            <input
              value={sampleDraft.remarks}
              onChange={(e) => setSampleDraft({ ...sampleDraft, remarks: e.target.value })}
              className="w-full px-2.5 py-1.5 bg-white border border-zinc-300 rounded-lg"
            />
          </label>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="rounded-xl border border-zinc-200 bg-[#FAFAFC] p-4 flex flex-col justify-between gap-3">
          <div className="space-y-1">
            <Award className="w-5 h-5 text-[#4C1D95]" />
            <p className="text-sm font-bold text-zinc-900">Sample Completion Certificate</p>
            <p className="text-xs text-zinc-500">Landscape A4 with logo, gold seal, Student ID, Cert. No., and QR barcode.</p>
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
            <p className="text-xs text-zinc-500">Editable layout for workshops, bootcamps, and seminar cohorts with QR code.</p>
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
            <p className="text-xs text-zinc-500">Editable 10-module score breakdown, GPA standing bar, remarks &amp; QR code.</p>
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
        subtitle="Editable SAMPLE REFERENCE preview before issuing official documents"
        maxWidth="max-w-5xl"
      >
        {preview && (
          <div className="space-y-4">
            <PdfCanvasViewer
              src={preview.blobUrl}
              blob={preview.blob}
              title={preview.title}
              onDownload={preview.onDownload}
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
