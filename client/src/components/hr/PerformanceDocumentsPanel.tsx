import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  FileText,
  FolderOpen,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest, apiUploadDocument } from '../../lib/api';
import type { HrDocument, PerformanceReview, Role, User } from '../../types';

interface PerformanceDocumentsPanelProps {
  role: Role;
  shopFilter?: string;
  staffList?: User[];
  defaultSubTab?: 'performance' | 'documents';
  onNotify?: (msg: string) => void;
}

export const PerformanceDocumentsPanel: React.FC<PerformanceDocumentsPanelProps> = ({
  role,
  shopFilter,
  staffList = [],
  defaultSubTab = 'performance',
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'performance' | 'documents'>(defaultSubTab);
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [documents, setDocuments] = useState<HrDocument[]>([]);
  const [docCategory, setDocCategory] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Review edit modal
  const [editingReview, setEditingReview] = useState<PerformanceReview | null>(null);
  const [ratingInput, setRatingInput] = useState(5);
  const [feedbackInput, setFeedbackInput] = useState('');

  // Document create/upload modal
  const [docModal, setDocModal] = useState(false);
  const [docForm, setDocForm] = useState({
    title: '',
    category: 'ID Proof / KYC',
    ownerUserId: '',
    notes: '',
  });
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    setSubTab(defaultSubTab);
  }, [defaultSubTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs =
        role === 'md' && shopFilter && shopFilter !== 'ALL'
          ? `?shop=${encodeURIComponent(shopFilter)}`
          : '';
      const [perfRes, docRes] = await Promise.all([
        apiRequest<{ reviews: PerformanceReview[] }>(`/performance${qs}`),
        apiRequest<{ documents: HrDocument[] }>(`/documents${qs}`),
      ]);
      setReviews(perfRes.reviews);
      setDocuments(docRes.documents);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load performance & documents');
    } finally {
      setLoading(false);
    }
  }, [role, shopFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReview) return;
    setError('');
    try {
      const payload =
        role === 'worker'
          ? { selfRating: ratingInput, selfComments: feedbackInput }
          : {
              managerRating: ratingInput,
              managerFeedback: feedbackInput,
              status: 'Finalized',
            };
      await apiRequest(`/performance/${editingReview.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setEditingReview(null);
      onNotify?.('Performance review saved.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save review');
    }
  };

  const handleCreateReview = async (employeeId: string) => {
    if (!employeeId) return;
    try {
      await apiRequest('/performance', {
        method: 'POST',
        body: JSON.stringify({ employeeId, cycle: 'Q4 2026' }),
      });
      onNotify?.('Review cycle initiated.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create review');
    }
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploading(true);
    setError('');
    try {
      if (docFile) {
        const fd = new FormData();
        fd.append('file', docFile);
        fd.append('title', docForm.title || docFile.name);
        fd.append('category', docForm.category);
        if (docForm.ownerUserId) fd.append('ownerUserId', docForm.ownerUserId);
        fd.append('notes', docForm.notes);
        await apiUploadDocument(fd);
      } else {
        await apiRequest('/documents', {
          method: 'POST',
          body: JSON.stringify(docForm),
        });
      }
      setDocModal(false);
      setDocFile(null);
      setDocForm({ title: '', category: 'ID Proof / KYC', ownerUserId: '', notes: '' });
      onNotify?.('Document added to vault.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleVerifyDoc = async (docId: string, status: 'Verified' | 'Rejected') => {
    try {
      await apiRequest(`/documents/${docId}`, {
        method: 'PATCH',
        body: JSON.stringify({ verificationStatus: status }),
      });
      onNotify?.(`Document marked ${status}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification update failed');
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    try {
      await apiRequest(`/documents/${docId}`, { method: 'DELETE' });
      onNotify?.('Document deleted.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const filteredDocs =
    docCategory === 'ALL' ? documents : documents.filter((d) => d.category === docCategory);

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('performance')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
              subTab === 'performance'
                ? 'bg-emerald-300 text-emerald-950'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <Award className="h-4 w-4" />
            <span>Performance KPIs ({reviews.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('documents')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
              subTab === 'documents'
                ? 'bg-emerald-300 text-emerald-950'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <FolderOpen className="h-4 w-4" />
            <span>Document Vault ({documents.length})</span>
          </button>
        </div>

        {subTab === 'documents' ? (
          <button
            type="button"
            onClick={() => setDocModal(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-300 px-4 text-xs font-bold text-emerald-950"
          >
            <Upload className="h-4 w-4" />
            <span>Upload Document</span>
          </button>
        ) : (
          role !== 'worker' &&
          staffList.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) {
                  handleCreateReview(e.target.value);
                  e.target.value = '';
                }
              }}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-semibold"
            >
              <option value="">+ Start Q4 Review for Staff...</option>
              {staffList
                .filter((u) => u.role === 'worker')
                .map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.fullName} ({w.employeeId})
                  </option>
                ))}
            </select>
          )
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading records...
        </div>
      ) : subTab === 'performance' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {reviews.map((r) => (
            <div key={r.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-bold text-emerald-600">
                    {r.reviewCode} • {r.cycle} • {r.shopCode}
                  </span>
                  <h4 className="mt-0.5 text-base font-bold text-slate-900">{r.employeeName}</h4>
                  <p className="text-xs text-slate-500">
                    {r.employeeCode} • {r.department}
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-800">
                  {r.status}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-xs">
                <div className="rounded-xl bg-slate-50 p-2.5 text-center">
                  <p className="text-[10px] text-slate-500">Attendance</p>
                  <p className="mt-0.5 text-base font-extrabold text-emerald-600">
                    {r.kpiSummary.attendanceScore}%
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 text-center">
                  <p className="text-[10px] text-slate-500">Task Score</p>
                  <p className="mt-0.5 text-base font-extrabold text-blue-600">
                    {r.kpiSummary.taskCompletionScore}%
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5 text-center">
                  <p className="text-[10px] text-slate-500">Manager Rating</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-base font-extrabold text-amber-500">
                    <Star className="h-4 w-4 fill-amber-400" />
                    {r.managerRating ? `${r.managerRating}/5` : 'Pending'}
                  </p>
                </div>
              </div>

              {r.selfComments && (
                <p className="mt-3 rounded-xl bg-slate-50 p-2.5 text-xs text-slate-600">
                  <strong>Self:</strong> {r.selfComments} ({r.selfRating}/5)
                </p>
              )}
              {r.managerFeedback && (
                <p className="mt-2 rounded-xl bg-emerald-50 p-2.5 text-xs text-emerald-900">
                  <strong>Manager ({r.reviewerName}):</strong> {r.managerFeedback}
                </p>
              )}

              <div className="mt-4 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setEditingReview(r);
                    setRatingInput(
                      role === 'worker' ? r.selfRating || 5 : r.managerRating || 5
                    );
                    setFeedbackInput(
                      role === 'worker' ? r.selfComments || '' : r.managerFeedback || ''
                    );
                  }}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-emerald-300 px-4 text-xs font-bold text-emerald-950"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{role === 'worker' ? 'Submit Self-Review' : 'Evaluate & Rate'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* Document Vault */
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
            <h4 className="text-sm font-bold text-slate-900">
              HR &amp; Compliance Documents ({filteredDocs.length})
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {['ALL', 'Policy Handbook', 'ID Proof / KYC', 'Offer Letter', 'Bank & Payroll', 'Training'].map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDocCategory(cat)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      docCategory === cat
                        ? 'bg-emerald-300 text-emerald-950 font-bold'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {cat}
                  </button>
                )
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {filteredDocs.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-emerald-500">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900">{doc.title}</p>
                    <p className="text-slate-500">
                      {doc.docCode} • {doc.category} • {doc.ownerName} •{' '}
                      {doc.shopCode || 'Org-Wide'} ({doc.fileSizeKb} KB)
                    </p>
                    {doc.notes && <p className="mt-0.5 text-slate-600">{doc.notes}</p>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      doc.verificationStatus === 'Verified'
                        ? 'bg-emerald-100 text-emerald-800'
                        : doc.verificationStatus === 'Rejected'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {doc.verificationStatus}
                  </span>

                  {doc.fileUrl && (
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Open File
                    </a>
                  )}

                  {role !== 'worker' && doc.verificationStatus === 'Pending Review' && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleVerifyDoc(doc.id, 'Verified')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-300 px-2.5 py-1.5 font-bold text-emerald-950"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVerifyDoc(doc.id, 'Rejected')}
                        className="rounded-lg bg-rose-100 px-2.5 py-1.5 font-bold text-rose-700"
                      >
                        Reject
                      </button>
                    </>
                  )}

                  {(role !== 'worker' || doc.verificationStatus !== 'Verified') && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(doc.id)}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
                      title="Delete document"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {editingReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">
                {role === 'worker' ? 'Self-Assessment' : `Review: ${editingReview.employeeName}`}
              </h4>
              <button
                type="button"
                onClick={() => setEditingReview(null)}
                className="text-slate-400"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveReview} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-600">Rating (1 to 5)</label>
                <select
                  value={ratingInput}
                  onChange={(e) => setRatingInput(Number(e.target.value))}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                >
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>
                      {n} Star{n > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  {role === 'worker' ? 'Self Comments' : 'Manager Feedback'}
                </label>
                <textarea
                  rows={3}
                  required
                  value={feedbackInput}
                  onChange={(e) => setFeedbackInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-3 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingReview(null)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950"
                >
                  Save Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {docModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">Upload / Register Document</h4>
              <button type="button" onClick={() => setDocModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDocument} className="mt-4 space-y-3 text-xs">
              <input
                type="text"
                required
                placeholder="Document Title (e.g. Aadhaar Card KYC)"
                value={docForm.title}
                onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <select
                value={docForm.category}
                onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              >
                <option value="ID Proof / KYC">ID Proof / KYC</option>
                <option value="Offer Letter">Offer Letter</option>
                <option value="Bank & Payroll">Bank &amp; Payroll</option>
                <option value="Training">Training</option>
                <option value="Policy Handbook">Policy Handbook</option>
              </select>
              {role !== 'worker' && staffList.length > 0 && (
                <select
                  value={docForm.ownerUserId}
                  onChange={(e) => setDocForm({ ...docForm, ownerUserId: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                >
                  <option value="">Self / Organization</option>
                  {staffList.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.fullName} ({u.employeeId})
                    </option>
                  ))}
                </select>
              )}
              <div>
                <label className="mb-1 block font-semibold text-slate-600">
                  Attach File (PDF / Image / TXT, optional)
                </label>
                <input
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                  onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                  className="w-full rounded-xl border border-slate-300 p-2 text-xs"
                />
              </div>
              <textarea
                rows={2}
                placeholder="Notes..."
                value={docForm.notes}
                onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDocModal(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="min-h-[42px] rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950"
                >
                  {uploading ? 'Uploading...' : 'Save Document'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
