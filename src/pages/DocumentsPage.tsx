import React, { useState } from 'react';
import { ExternalLink, FileText, Trash2, Upload } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { deleteDocument, saveDocument, uploadFileToStorage } from '../services/db';
import type { VaultDocument } from '../types';
import { formatDateShort, uid } from '../utils/format';

const DOC_TYPES: VaultDocument['docType'][] = [
  'RC Book',
  'Driving License',
  'Insurance Policy',
  'PUC Certificate',
  'FIR Copy',
  'KYC (Aadhaar/PAN)',
  'Invoice',
];

export const DocumentsPage: React.FC = () => {
  const { authUser, documents, notify } = useApp();
  const [docType, setDocType] = useState<VaultDocument['docType']>('RC Book');
  const [title, setTitle] = useState('');
  const [number, setNumber] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser || !file) {
      notify('Select a file', 'Choose a PDF or image to upload.', 'warning');
      return;
    }
    setUploading(true);
    try {
      const id = uid('doc');
      const path = `users/${authUser.uid}/documents/${id}/${file.name}`;
      const url = await uploadFileToStorage(path, file);
      await saveDocument(authUser.uid, {
        id,
        ownerId: authUser.uid,
        docType,
        title: title.trim() || `${docType} — ${file.name}`,
        number: number.trim() || undefined,
        expiryDate: expiryDate || undefined,
        url,
        storagePath: path,
        uploadedAt: new Date().toISOString(),
      });
      setTitle('');
      setNumber('');
      setExpiryDate('');
      setFile(null);
      notify('Document saved', 'Added to your KYC Vault.', 'success');
    } catch (err) {
      notify('Upload failed', err instanceof Error ? err.message : 'Unable to save', 'error');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-onyx-900 dark:text-white">My Documents & KYC Vault</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Keep RC Book, Driving License, Insurance Policy PDF, PUC & FIR copies ready for instant claims.
        </p>
      </div>

      <form onSubmit={handleUpload} className="panel-card grid grid-cols-1 gap-3 rounded-2xl p-5 sm:grid-cols-2 lg:grid-cols-5">
        <select value={docType} onChange={(e) => setDocType(e.target.value as VaultDocument['docType'])} className="app-input rounded-xl px-3 py-2.5 text-sm">
          {DOC_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Document title" className="app-input rounded-xl px-3 py-2.5 text-sm" />
        <input value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Doc / Policy No." className="app-input rounded-xl px-3 py-2.5 text-sm" />
        <input type="date" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} className="app-input rounded-xl px-3 py-2.5 text-sm" />
        <div className="flex gap-2">
          <label className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#DDD0B5] bg-white px-3 text-xs font-bold text-slate-700 hover:bg-[#FCF9F2]">
            <Upload className="h-3.5 w-3.5" />
            <span className="truncate">{file ? file.name.slice(0, 10) : 'File'}</span>
            <input type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => setFile(e.target.files?.[0] || null)} />
          </label>
          <button type="submit" disabled={uploading} className="cobalt-gradient rounded-xl px-4 text-xs font-bold text-white disabled:opacity-50">
            {uploading ? '…' : 'Save'}
          </button>
        </div>
      </form>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {documents.map((d) => (
          <div key={d.id} className="panel-card flex items-start justify-between gap-3 rounded-2xl p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-100 text-gold-600">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-gold-600">{d.docType}</span>
                <p className="text-sm font-bold text-onyx-900 dark:text-white">{d.title}</p>
                {d.number && <p className="font-mono text-[11px] text-slate-500">{d.number}</p>}
                {d.expiryDate && <p className="mt-1 text-[11px] font-semibold text-amber-600">Expires: {formatDateShort(d.expiryDate)}</p>}
              </div>
            </div>
            <div className="flex gap-1">
              <a href={d.url} target="_blank" rel="noreferrer" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><ExternalLink className="h-4 w-4" /></a>
              <button onClick={() => authUser && deleteDocument(authUser.uid, d.id)} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
        {documents.length === 0 && (
          <div className="panel-card col-span-full rounded-2xl p-10 text-center text-sm text-slate-500">
            No documents uploaded yet. Add your RC, DL, Insurance PDF & PUC above.
          </div>
        )}
      </div>
    </div>
  );
};
