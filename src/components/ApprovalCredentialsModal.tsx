import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Mail, ExternalLink, Info } from 'lucide-react';
import { Modal } from './BrandUI';
import { ApprovalEmailResult } from '../lib/studentAdmin';

export interface ApprovalCredentialPayload {
  studentName: string;
  studentEmail: string;
  courseTitle: string;
  studentIdCode: string;
  studentUsername: string;
  defaultPassword: string;
  emailResult: ApprovalEmailResult;
}

interface Props {
  data: ApprovalCredentialPayload | null;
  onClose: () => void;
}

export const ApprovalCredentialsModal: React.FC<Props> = ({ data, onClose }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => null);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
  };

  if (!data) return null;

  const fullSummary = [
    `Student: ${data.studentName}`,
    `Course: ${data.courseTitle}`,
    `Email: ${data.studentEmail}`,
    `Student ID: ${data.studentIdCode}`,
    `Username: ${data.studentUsername}`,
    `Default Access Code / Temp Password: ${data.defaultPassword}`,
  ].join('\n');

  const rows = [
    { key: 'id', label: 'Generated Student ID', value: data.studentIdCode },
    { key: 'username', label: 'Generated Username', value: data.studentUsername },
    { key: 'password', label: 'Default Access Code / Password', value: data.defaultPassword },
    { key: 'email', label: 'Registered Email', value: data.studentEmail },
  ];

  return (
    <Modal
      open={Boolean(data)}
      onClose={onClose}
      title="Student Approved — Credentials Ready"
      subtitle={`${data.studentName} · ${data.courseTitle}`}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4 text-sm">
        <div
          className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs leading-relaxed ${
            data.emailResult.sent
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          {data.emailResult.sent ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          ) : (
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          )}
          <span>{data.emailResult.message}</span>
        </div>

        <div className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl bg-zinc-50 overflow-hidden">
          {rows.map((row) => (
            <div key={row.key} className="px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-zinc-500">{row.label}</p>
                <p className="font-mono text-sm font-bold text-[#2E1065] break-all">{row.value}</p>
              </div>
              <button
                type="button"
                onClick={() => copyText(row.key, row.value)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100 cursor-pointer shrink-0"
              >
                {copiedKey === row.key ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </>
                )}
              </button>
            </div>
          ))}
        </div>

        <p className="text-[11px] text-zinc-500 leading-relaxed">
          The student signs in inside the <strong>Academy &rarr; Student Portal</strong> tab using their registered email, generated Student ID, or username with the password created during registration. The Default Access Code above is included in the email as their official onboarding reference.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-200">
          <button
            type="button"
            onClick={() => copyText('all', fullSummary)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-zinc-300 text-zinc-800 text-xs font-semibold rounded-lg hover:bg-zinc-50 cursor-pointer"
          >
            {copiedKey === 'all' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            Copy All Details
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={data.emailResult.mailtoUrl}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#4C1D95] hover:bg-[#3B0764] text-white text-xs font-semibold rounded-lg"
            >
              <Mail className="w-3.5 h-3.5" />
              Open in Email App
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-zinc-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
