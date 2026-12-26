import { useEffect, useMemo, useState } from "react";
import {
  UserCheck,
  CheckCircle2,
  Clock,
  Calendar,
  Search,
  Filter,
  FileCheck2,
  Briefcase,
  ShieldCheck,
  Building2,
  Sparkles,
} from "lucide-react";

import postHiringApi from "../../api/postHiring";
import type { RecruiterPostHiringCandidateItem } from "../../types/postHiring";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { formatDate } from "../../utils/dateTime";

export function RecruiterPostHiringTracker() {
  const [candidates, setCandidates] = useState<RecruiterPostHiringCandidateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [offerFilter, setOfferFilter] = useState<string>("all");
  const [docFilter, setDocFilter] = useState<string>("all");

  useEffect(() => {
    let mounted = true;
    async function fetchTracker() {
      try {
        setLoading(true);
        setError(null);
        const data = await postHiringApi.getRecruiterTracker();
        if (mounted) {
          setCandidates(data || []);
        }
      } catch (err: unknown) {
        if (mounted) {
          console.error("Failed to load recruiter post-hiring tracker:", err);
          setError("Unable to load post-hiring candidate tracker. Please try again.");
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }
    fetchTracker();
    return () => {
      mounted = false;
    };
  }, []);

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      // Search
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        c.candidate_name.toLowerCase().includes(q) ||
        c.candidate_email.toLowerCase().includes(q) ||
        c.job_title.toLowerCase().includes(q) ||
        c.department.toLowerCase().includes(q);

      // Offer status
      const matchesOffer =
        offerFilter === "all" ||
        (c.offer_status || "not_created").toLowerCase() === offerFilter.toLowerCase();

      // Doc status
      const matchesDoc =
        docFilter === "all" ||
        c.document_submission_status.toLowerCase() === docFilter.toLowerCase();

      return matchesSearch && matchesOffer && matchesDoc;
    });
  }, [candidates, searchQuery, offerFilter, docFilter]);

  // Aggregate Metrics
  const metrics = useMemo(() => {
    const total = candidates.length;
    const accepted = candidates.filter((c) => c.offer_status === "accepted").length;
    const allDocsVerified = candidates.filter(
      (c) => c.documents_total > 0 && c.documents_verified === c.documents_total
    ).length;
    const onboardingCompleted = candidates.filter(
      (c) => c.onboarding_progress_percent >= 100 || c.onboarding_status === "completed"
    ).length;
    return { total, accepted, allDocsVerified, onboardingCompleted };
  }, [candidates]);

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">Post-Hiring & Onboarding Tracker</h1>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
              <Sparkles className="h-3 w-3" /> Phase 5
            </span>
          </div>
          <p className="mt-1 text-sm text-gray-600">
            Monitor candidates through final HR selection, offer acceptance, document verification,
            and employee onboarding.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
              Total in Post-Hiring
            </p>
            <UserCheck className="h-5 w-5 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{metrics.total}</p>
          <p className="mt-1 text-xs text-gray-500">Candidates approved by HR</p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
              Offers Accepted
            </p>
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{metrics.accepted}</p>
          <p className="mt-1 text-xs text-gray-500">Confirmed candidates</p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
              Docs Fully Verified
            </p>
            <FileCheck2 className="h-5 w-5 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{metrics.allDocsVerified}</p>
          <p className="mt-1 text-xs text-gray-500">All required documents cleared</p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
              Onboarding Complete
            </p>
            <ShieldCheck className="h-5 w-5 text-purple-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-gray-900">{metrics.onboardingCompleted}</p>
          <p className="mt-1 text-xs text-gray-500">Ready for joining / Active</p>
        </div>
      </div>

      {/* Security Banner */}
      <div className="mt-6 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-800">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div>
          <span className="font-semibold">Privacy & Confidentiality Notice: </span>
          In adherence to role-based access control and candidate data privacy, recruiters track
          verification status, completion counts, and onboarding progress. Direct access to
          confidential identification, financial, and employment documents is restricted to
          authorized HR Compliance Officers.
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search by candidate name, email, job title, or department..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-4 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-gray-500">
            <Filter className="h-3.5 w-3.5" />
            <span>Offer:</span>
            <select
              value={offerFilter}
              onChange={(e) => setOfferFilter(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs font-medium text-gray-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Offers</option>
              <option value="accepted">Accepted</option>
              <option value="sent">Sent / Pending</option>
              <option value="draft">Draft</option>
              <option value="declined">Declined</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-gray-500">
            <Filter className="h-3.5 w-3.5" />
            <span>Documents:</span>
            <select
              value={docFilter}
              onChange={(e) => setDocFilter(e.target.value)}
              className="rounded-md border border-gray-300 bg-white px-2 py-1.5 text-xs font-medium text-gray-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="submitted">Submitted</option>
              <option value="resubmission_required">Resubmission Required</option>
              <option value="not_submitted">Not Submitted</option>
            </select>
          </div>
        </div>
      </div>

      {/* Candidate List / Table */}
      {error && (
        <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {filteredCandidates.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-gray-300 bg-white p-12 text-center">
          <Briefcase className="mx-auto h-10 w-10 text-gray-300" />
          <h3 className="mt-3 text-base font-semibold text-gray-900">No candidates match criteria</h3>
          <p className="mt-1 text-sm text-gray-500">
            {searchQuery || offerFilter !== "all" || docFilter !== "all"
              ? "Try adjusting your filters or search keywords."
              : "Candidates will appear here once they are advanced and approved in final HR decisions."}
          </p>
        </div>
      ) : (
        <div className="mt-6 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                    Candidate & Role
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                    HR Decision
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                    Offer Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                    Document Verification
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                    Onboarding Progress
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wider text-gray-600">
                    Joining Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white text-sm">
                {filteredCandidates.map((c) => {
                  const offerStatus = c.offer_status || "not_generated";
                  const offerBadge =
                    offerStatus === "accepted"
                      ? "bg-emerald-100 text-emerald-800 border-emerald-200"
                      : offerStatus === "sent"
                      ? "bg-sky-100 text-sky-800 border-sky-200"
                      : offerStatus === "declined"
                      ? "bg-red-100 text-red-800 border-red-200"
                      : "bg-gray-100 text-gray-700 border-gray-200";

                  const docRatio =
                    c.documents_total > 0
                      ? Math.round((c.documents_verified / c.documents_total) * 100)
                      : 0;

                  return (
                    <tr key={c.application_id} className="hover:bg-gray-50 transition-colors">
                      {/* Candidate info */}
                      <td className="px-6 py-4">
                        <div className="font-semibold text-gray-900">{c.candidate_name}</div>
                        <div className="text-xs text-gray-500">{c.candidate_email}</div>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-gray-600">
                          <Briefcase className="h-3 w-3 text-gray-400" />
                          <span>{c.job_title}</span>
                          <span className="text-gray-300">•</span>
                          <Building2 className="h-3 w-3 text-gray-400" />
                          <span>{c.department}</span>
                        </div>
                      </td>

                      {/* HR Decision */}
                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                          {c.hr_hiring_decision.toUpperCase()}
                        </span>
                      </td>

                      {/* Offer Status */}
                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium border ${offerBadge}`}
                        >
                          {offerStatus === "accepted" && <CheckCircle2 className="h-3 w-3" />}
                          {offerStatus === "sent" && <Clock className="h-3 w-3" />}
                          {offerStatus.replace("_", " ").toUpperCase()}
                        </span>
                        {c.offer_accepted_at && (
                          <div className="mt-1 text-xs text-gray-500">
                            Accepted {formatDate(c.offer_accepted_at)}
                          </div>
                        )}
                      </td>

                      {/* Document Verification */}
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-between text-xs font-medium text-gray-700">
                          <span>
                            {c.documents_verified}/{c.documents_total} Verified
                          </span>
                          <span className="text-gray-500">{docRatio}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-36 overflow-hidden rounded-full bg-gray-100">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              docRatio === 100
                                ? "bg-emerald-500"
                                : docRatio > 0
                                ? "bg-sky-500"
                                : "bg-gray-300"
                            }`}
                            style={{ width: `${docRatio}%` }}
                          />
                        </div>
                        <div className="mt-1 text-xs text-gray-400 capitalize">
                          Status: {c.document_submission_status.replace("_", " ")}
                        </div>
                      </td>

                      {/* Onboarding Progress */}
                      <td className="px-6 py-4">
                        <div className="flex items-center justify-between text-xs font-medium text-gray-700">
                          <span className="capitalize">{c.onboarding_status.replace("_", " ")}</span>
                          <span className="text-gray-500">{c.onboarding_progress_percent}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-36 overflow-hidden rounded-full bg-gray-100">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              c.onboarding_progress_percent >= 100
                                ? "bg-purple-500"
                                : c.onboarding_progress_percent > 0
                                ? "bg-indigo-500"
                                : "bg-gray-300"
                            }`}
                            style={{ width: `${c.onboarding_progress_percent}%` }}
                          />
                        </div>
                        {c.employee_status && (
                          <div className="mt-1 text-xs font-medium text-purple-700 capitalize">
                            Emp: {c.employee_status}
                          </div>
                        )}
                      </td>

                      {/* Joining Date */}
                      <td className="px-6 py-4">
                        {c.joining_date ? (
                          <div className="flex items-center gap-1.5 text-xs font-medium text-gray-800">
                            <Calendar className="h-3.5 w-3.5 text-gray-500" />
                            <span>{formatDate(c.joining_date)}</span>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">To be scheduled</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default RecruiterPostHiringTracker;
