import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  Plus,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest } from '../../lib/api';
import type {
  CandidateItem,
  CandidateStage,
  JobPosting,
  OnboardingRecord,
  Role,
  Shop,
} from '../../types';

interface RecruitmentOnboardingPanelProps {
  role: Role;
  shopFilter?: string;
  shops?: Shop[];
  defaultSubTab?: 'recruitment' | 'onboarding';
  onNotify?: (msg: string) => void;
}

const STAGES: CandidateStage[] = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired', 'Rejected'];

export const RecruitmentOnboardingPanel: React.FC<RecruitmentOnboardingPanelProps> = ({
  role,
  shopFilter,
  shops = [],
  defaultSubTab = 'recruitment',
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'recruitment' | 'onboarding'>(defaultSubTab);
  const [jobs, setJobs] = useState<JobPosting[]>([]);
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [onboarding, setOnboarding] = useState<OnboardingRecord[]>([]);
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals
  const [jobModal, setJobModal] = useState(false);
  const [jobForm, setJobForm] = useState({
    title: '',
    department: 'Sales & Floor',
    shopCode: shops[0]?.shopCode || 'SHOP-05',
    employmentType: 'Full-Time',
    salaryRange: '₹26,000 – ₹34,000 / mo',
    openingsCount: 1,
    description: '',
  });

  const [canModal, setCanModal] = useState(false);
  const [canForm, setCanForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    jobId: '',
    experienceYears: 2,
    notes: '',
  });

  useEffect(() => {
    setSubTab(defaultSubTab);
  }, [defaultSubTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs =
        role === 'md' && shopFilter && shopFilter !== 'ALL'
          ? `?shop=${encodeURIComponent(shopFilter)}`
          : '';
      if (role === 'worker') {
        const onbRes = await apiRequest<{ onboardingRecords: OnboardingRecord[] }>('/onboarding');
        setOnboarding(onbRes.onboardingRecords);
        setSubTab('onboarding');
      } else {
        const [jobRes, canRes, onbRes] = await Promise.all([
          apiRequest<{ jobs: JobPosting[] }>(`/recruitment/jobs${qs}`),
          apiRequest<{ candidates: CandidateItem[] }>(`/recruitment/candidates${qs}`),
          apiRequest<{ onboardingRecords: OnboardingRecord[] }>(`/onboarding${qs}`),
        ]);
        setJobs(jobRes.jobs);
        setCandidates(canRes.candidates);
        setOnboarding(onbRes.onboardingRecords);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load talent pipeline');
    } finally {
      setLoading(false);
    }
  }, [role, shopFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/recruitment/jobs', { method: 'POST', body: JSON.stringify(jobForm) });
      setJobModal(false);
      onNotify?.('Job opening posted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create job');
    }
  };

  const handleCreateCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/recruitment/candidates', {
        method: 'POST',
        body: JSON.stringify(canForm),
      });
      setCanModal(false);
      onNotify?.('Candidate added to pipeline.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add candidate');
    }
  };

  const handleStageChange = async (candidateId: string, stage: CandidateStage) => {
    try {
      await apiRequest(`/recruitment/candidates/${candidateId}`, {
        method: 'PATCH',
        body: JSON.stringify({ stage }),
      });
      onNotify?.(`Candidate moved to ${stage}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update stage');
    }
  };

  const handleHire = async (c: CandidateItem) => {
    try {
      const res = await apiRequest<{
        onboarding: OnboardingRecord;
        createdEmployeeId: string | null;
      }>(`/recruitment/candidates/${c.id}/hire`, {
        method: 'POST',
        body: JSON.stringify({ createEmployeeAccount: true, salary: 28000 }),
      });
      onNotify?.(
        `Hired ${c.fullName}! Created onboarding ${res.onboarding.onboardingCode}${
          res.createdEmployeeId ? ` & account ${res.createdEmployeeId}` : ''
        }.`
      );
      setSubTab('onboarding');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hire failed');
    }
  };

  const handleToggleChecklist = async (onbId: string, itemId: string) => {
    try {
      await apiRequest(`/onboarding/${onbId}`, {
        method: 'PATCH',
        body: JSON.stringify({ toggleItemId: itemId }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update checklist');
    }
  };

  const visibleCandidates =
    stageFilter === 'ALL'
      ? candidates
      : candidates.filter((c) => c.stage === stageFilter);

  return (
    <div className="space-y-5">
      {error && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center gap-2">
          {role !== 'worker' && (
            <button
              type="button"
              onClick={() => setSubTab('recruitment')}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
                subTab === 'recruitment'
                  ? 'bg-emerald-300 text-emerald-950'
                  : 'border border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              <Briefcase className="h-4 w-4" />
              <span>Recruitment ATS ({candidates.length})</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setSubTab('onboarding')}
            className={`inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 text-xs font-bold transition ${
              subTab === 'onboarding'
                ? 'bg-emerald-300 text-emerald-950'
                : 'border border-slate-200 bg-slate-50 text-slate-700'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>Onboarding ({onboarding.length})</span>
          </button>
        </div>

        {role !== 'worker' && subTab === 'recruitment' && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setCanForm({
                  fullName: '',
                  email: '',
                  phone: '',
                  jobId: jobs[0]?.id || '',
                  experienceYears: 2,
                  notes: '',
                });
                setCanModal(true);
              }}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-800"
            >
              <UserPlus className="h-4 w-4 text-emerald-500" />
              <span>Add Candidate</span>
            </button>
            <button
              type="button"
              onClick={() => setJobModal(true)}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-300 px-4 text-xs font-bold text-emerald-950"
            >
              <Plus className="h-4 w-4" />
              <span>Post Job</span>
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading talent & onboarding records...
        </div>
      ) : subTab === 'recruitment' && role !== 'worker' ? (
        <>
          {/* Open Jobs Grid */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {jobs.map((j) => (
              <div key={j.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[11px] font-bold text-emerald-600">
                      {j.jobCode} • {j.shopCode}
                    </span>
                    <h4 className="mt-0.5 text-sm font-bold text-slate-900">{j.title}</h4>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      j.status === 'Open'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {j.status}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{j.description}</p>
                <div className="mt-3 flex items-center justify-between border-t border-slate-200 pt-2.5 text-[11px] text-slate-500">
                  <span>{j.salaryRange}</span>
                  <strong className="text-slate-900">
                    {j.applicantCount ?? 0} applicants • {j.openingsCount} open
                  </strong>
                </div>
              </div>
            ))}
          </div>

          {/* Candidate Pipeline */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
              <h4 className="text-sm font-bold text-slate-900">
                Candidate Pipeline ({visibleCandidates.length})
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {['ALL', ...STAGES].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStageFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      stageFilter === st
                        ? 'bg-emerald-300 text-emerald-950 font-bold'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200 md:hidden">
              {visibleCandidates.map((c) => (
                <div key={c.id} className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{c.fullName}</p>
                      <p className="text-slate-500">
                        {c.jobTitle} • {c.shopCode}
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-800">
                      {c.stage}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <select
                      value={c.stage}
                      onChange={(e) => handleStageChange(c.id, e.target.value as CandidateStage)}
                      className="min-h-[40px] flex-1 rounded-xl border border-slate-300 px-2.5 text-xs"
                    >
                      {STAGES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    {c.stage !== 'Hired' && (
                      <button
                        type="button"
                        onClick={() => handleHire(c)}
                        className="min-h-[40px] rounded-xl bg-emerald-300 px-3 text-xs font-bold text-emerald-950"
                      >
                        Hire
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-900 text-white uppercase">
                  <tr>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3">Role &amp; Shop</th>
                    <th className="px-4 py-3">Exp</th>
                    <th className="px-4 py-3">Stage</th>
                    <th className="px-4 py-3">Notes</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {visibleCandidates.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-bold text-slate-900">{c.fullName}</p>
                        <p className="text-[11px] text-slate-500">{c.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-800">{c.jobTitle}</p>
                        <p className="font-mono text-[10px] text-slate-500">{c.shopCode}</p>
                      </td>
                      <td className="px-4 py-3">{c.experienceYears} yrs</td>
                      <td className="px-4 py-3">
                        <select
                          value={c.stage}
                          onChange={(e) => handleStageChange(c.id, e.target.value as CandidateStage)}
                          className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-semibold"
                        >
                          {STAGES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 text-slate-600">{c.notes}</td>
                      <td className="px-4 py-3">
                        {c.stage === 'Hired' ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                            <Sparkles className="h-3 w-3" /> Onboarded
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleHire(c)}
                            className="rounded-lg bg-emerald-300 px-3 py-1.5 text-[11px] font-bold text-emerald-950 hover:bg-emerald-200"
                          >
                            Hire &amp; Onboard
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Onboarding View */
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {onboarding.map((rec) => (
            <div key={rec.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-bold text-emerald-600">
                    {rec.onboardingCode} • {rec.shopCode}
                  </span>
                  <h4 className="mt-0.5 text-base font-bold text-slate-900">{rec.fullName}</h4>
                  <p className="text-xs text-slate-500">
                    {rec.jobTitle} • Mentor: {rec.mentorName}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                    rec.status === 'Completed'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {rec.progressPct}% {rec.status}
                </span>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all"
                  style={{ width: `${rec.progressPct}%` }}
                />
              </div>

              <div className="mt-4 space-y-2">
                {rec.checklist.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={role === 'worker'}
                    onClick={() => handleToggleChecklist(rec.id, item.id)}
                    className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs transition hover:border-emerald-400/50 disabled:cursor-default"
                  >
                    <span className="flex items-center gap-2 font-medium text-slate-800">
                      {item.completed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span className={item.completed ? 'line-through text-slate-400' : ''}>
                        {item.title}
                      </span>
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                      {item.category}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {jobModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">Post New Job Opening</h4>
              <button type="button" onClick={() => setJobModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateJob} className="mt-4 space-y-3 text-xs">
              <input
                type="text"
                required
                placeholder="Job Title (e.g. Store Supervisor)"
                value={jobForm.title}
                onChange={(e) => setJobForm({ ...jobForm, title: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Department"
                  value={jobForm.department}
                  onChange={(e) => setJobForm({ ...jobForm, department: e.target.value })}
                  className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                />
                {role === 'md' && (
                  <select
                    value={jobForm.shopCode}
                    onChange={(e) => setJobForm({ ...jobForm, shopCode: e.target.value })}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
                  >
                    {shops.map((s) => (
                      <option key={s.shopCode} value={s.shopCode}>
                        {s.shopCode}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <input
                type="text"
                placeholder="Salary Range"
                value={jobForm.salaryRange}
                onChange={(e) => setJobForm({ ...jobForm, salaryRange: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Role responsibilities..."
                value={jobForm.description}
                onChange={(e) => setJobForm({ ...jobForm, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setJobModal(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950"
                >
                  Publish Job
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {canModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h4 className="text-base font-bold text-slate-900">Add Candidate</h4>
              <button type="button" onClick={() => setCanModal(false)} className="text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCandidate} className="mt-4 space-y-3 text-xs">
              <input
                type="text"
                required
                placeholder="Full Name"
                value={canForm.fullName}
                onChange={(e) => setCanForm({ ...canForm, fullName: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={canForm.email}
                onChange={(e) => setCanForm({ ...canForm, email: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <input
                type="text"
                placeholder="Phone"
                value={canForm.phone}
                onChange={(e) => setCanForm({ ...canForm, phone: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              />
              <select
                required
                value={canForm.jobId}
                onChange={(e) => setCanForm({ ...canForm, jobId: e.target.value })}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 px-3 text-sm"
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.jobCode} — {j.title} ({j.shopCode})
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                placeholder="Interview / screening notes"
                value={canForm.notes}
                onChange={(e) => setCanForm({ ...canForm, notes: e.target.value })}
                className="w-full rounded-xl border border-slate-300 p-3 text-sm"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCanModal(false)}
                  className="min-h-[42px] rounded-xl border border-slate-200 px-4 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-xl bg-emerald-300 px-5 font-bold text-emerald-950"
                >
                  Save Candidate
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
