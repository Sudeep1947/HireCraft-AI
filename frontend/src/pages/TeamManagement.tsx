import { useCallback, useEffect, useState } from "react";
import {
  Building2,
  Copy,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  UserPlus,
  Users,
  AlertTriangle,
  Check,
} from "lucide-react";

import { CreateOrganizationCard } from "../components/organization/CreateOrganizationCard";
import { LoadingSpinner } from "../components/ui/LoadingSpinner";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../contexts/ToastContext";
import type { Organization, OrganizationMembership, Invitation } from "../types/auth";
import * as authApi from "../api/auth";
import type { OrgOverviewResponse } from "../api/auth";
import { formatDate } from "../utils/dateTime";
import { getServerErrorMessage } from "../utils/error";

const ROLE_LABELS: Record<string, { label: string; badgeClass: string }> = {
  organization_admin: { label: "Org Admin", badgeClass: "bg-indigo-50 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-500/40" },
  hr_manager: { label: "HR Manager", badgeClass: "bg-sky-50 dark:bg-sky-950/80 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-500/40" },
  recruiter: { label: "Recruiter", badgeClass: "bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40" },
  candidate: { label: "Candidate", badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700" },
};

export function TeamManagement() {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<Organization | null>(null);
  const [orgOverview, setOrgOverview] = useState<OrgOverviewResponse["stats"] | null>(null);
  const [members, setMembers] = useState<OrganizationMembership[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [successBanner, setSuccessBanner] = useState("");

  // Invite Form
  const [inviteForm, setInviteForm] = useState({ email: "", role: "recruiter" });
  const [isInviting, setIsInviting] = useState(false);
  const [directInviteLink, setDirectInviteLink] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Filters & Tabs
  const [activeTab, setActiveTab] = useState<"all" | "hr_manager" | "recruiter" | "organization_admin" | "invitations">("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Suspend/Reactivate confirmation modal
  const [statusConfirmTarget, setStatusConfirmTarget] = useState<OrganizationMembership | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const isSuperAdmin = currentUser?.roles?.includes("super_admin") || currentUser?.roles?.includes("admin");
  const isOrgAdmin = isSuperAdmin || currentUser?.roles?.includes("organization_admin");

  const loadData = useCallback(async (orgId: string, isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [membersResp, invitationsResp, overviewResp] = await Promise.all([
        authApi.getOrgMembers(orgId).catch(() => ({ items: [], total: 0 })),
        authApi.getOrgInvitations(orgId).catch(() => ({ items: [], total: 0 })),
        authApi.getOrgOverview(orgId).catch(() => null),
      ]);
      setMembers(membersResp.items || []);
      setInvitations(invitationsResp.items || []);
      if (overviewResp?.stats) {
        setOrgOverview(overviewResp.stats);
      }
    } catch {
      addToast("Failed to load team data", "error");
    } finally {
      setRefreshing(false);
    }
  }, [addToast]);

  useEffect(() => {
    async function init() {
      try {
        const orgs = await authApi.getMyOrganizations();
        setOrganizations(orgs);
        if (orgs.length > 0) {
          setSelectedOrg(orgs[0]);
          await loadData(orgs[0].id);
        }
      } catch {
        addToast("Failed to load organizations", "error");
      } finally {
        setIsLoading(false);
      }
    }
    init();
  }, [loadData, addToast]);

  const handleOrgChange = async (orgId: string) => {
    const org = organizations.find((o) => o.id === orgId);
    if (org) {
      setSelectedOrg(org);
      setDirectInviteLink(null);
      await loadData(org.id);
    }
  };

  const handleOrganizationCreated = async (newOrg: Organization) => {
    setIsCreateOpen(false);
    setSuccessBanner(`Organization "${newOrg.name}" created successfully.`);
    let createdOrg = newOrg;
    try {
      const orgs = await authApi.getMyOrganizations();
      setOrganizations(orgs);
      createdOrg = orgs.find((o) => o.id === newOrg.id) ?? newOrg;
    } catch {
      setOrganizations((prev) =>
        prev.some((o) => o.id === newOrg.id) ? prev : [newOrg, ...prev]
      );
    }

    setSelectedOrg(createdOrg);
    await loadData(createdOrg.id);
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrg) return;

    setIsInviting(true);
    setDirectInviteLink(null);
    try {
      const invitation = await authApi.inviteMember(selectedOrg.id, inviteForm.email, inviteForm.role);
      if (invitation.accept_url) {
        setDirectInviteLink(invitation.accept_url);
      }
      addToast(`Invitation created for ${inviteForm.email}`, "success");
      setInviteForm({ email: "", role: "recruiter" });
      await loadData(selectedOrg.id, true);
    } catch (err: any) {
      addToast(getServerErrorMessage(err, "Failed to send invitation"), "error");
    } finally {
      setIsInviting(false);
    }
  };

  const handleRevokeInvitation = async (invitationId: string) => {
    if (!selectedOrg) return;
    try {
      await authApi.revokeInvitation(selectedOrg.id, invitationId);
      addToast("Invitation revoked", "info");
      await loadData(selectedOrg.id, true);
    } catch {
      addToast("Failed to revoke invitation", "error");
    }
  };

  const handleResendInvitation = async (invitationId: string) => {
    if (!selectedOrg) return;
    try {
      const res = await authApi.resendInvitation(selectedOrg.id, invitationId);
      if (res.accept_url) {
        setDirectInviteLink(res.accept_url);
      }
      addToast("Invitation refreshed and re-queued", "success");
      await loadData(selectedOrg.id, true);
    } catch {
      addToast("Failed to resend invitation", "error");
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!selectedOrg || !statusConfirmTarget) return;
    const currentStatus = statusConfirmTarget.status;
    const newStatus = currentStatus === "active" ? "suspended" : "active";
    setStatusUpdating(true);
    try {
      await authApi.updateMemberStatus(selectedOrg.id, statusConfirmTarget.id, newStatus);
      addToast(
        `Member account has been ${newStatus === "active" ? "reactivated" : "suspended"}`,
        "success"
      );
      setStatusConfirmTarget(null);
      await loadData(selectedOrg.id, true);
    } catch (err: any) {
      addToast(getServerErrorMessage(err, "Failed to update member status"), "error");
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleCopyLink = () => {
    if (directInviteLink) {
      navigator.clipboard.writeText(directInviteLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
      addToast("Invitation link copied to clipboard", "success");
    }
  };

  // Filter members
  const filteredMembers = members.filter((m) => {
    const matchesSearch =
      (m.user?.full_name?.toLowerCase() || "").includes(searchQuery.toLowerCase()) ||
      (m.user?.email?.toLowerCase() || "").includes(searchQuery.toLowerCase());
    const matchesRole = activeTab === "all" || m.role === activeTab;
    return matchesSearch && matchesRole;
  });

  // Filter invitations
  const filteredInvitations = invitations.filter((inv) =>
    inv.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-slate-700 dark:text-slate-300">
        <LoadingSpinner size="lg" />
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Loading organization team directory...</p>
      </div>
    );
  }

  if (!isOrgAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] p-8 text-center shadow-xl">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/10 text-rose-500 dark:text-rose-400 border border-rose-500/30">
            <ShieldAlert className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">Access Denied</h2>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
            You need Super Admin or Organization Admin privileges to view and manage team members.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up text-slate-900 dark:text-slate-100 pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 dark:border-[#203858] pb-5">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              Team Management
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 px-3 py-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
              <Building2 className="h-3.5 w-3.5" /> Workspace Administration
            </span>
          </div>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Manage organization members, assign roles, configure permissions, and monitor active invitations.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {selectedOrg && (
            <button
              type="button"
              onClick={() => loadData(selectedOrg.id, true)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] px-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#122441] shadow-xs transition-all disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 text-slate-400 ${refreshing ? "animate-spin" : ""}`} />
              {refreshing ? "..." : "Refresh"}
            </button>
          )}

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => {
                setSuccessBanner("");
                setIsCreateOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs sm:text-sm px-4 py-2.5 shadow-md transition-all cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              Create Organization
            </button>
          )}
        </div>
      </div>

      {successBanner && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs sm:text-sm font-medium text-emerald-700 dark:text-emerald-300 shadow-xs">
          {successBanner}
        </div>
      )}

      {/* Organization Creation Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4 backdrop-blur-xs animate-fade-in overflow-y-auto">
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] shadow-2xl p-6">
            <CreateOrganizationCard
              onCreated={handleOrganizationCreated}
              onCancel={() => setIsCreateOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Organization Selector Card */}
      {organizations.length > 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="flex-1 max-w-xl">
              <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                Active Organization Scope
              </label>
              <div className="relative">
                <select
                  value={selectedOrg?.id || ""}
                  onChange={(e) => handleOrgChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-4 py-2.5 text-sm font-semibold text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  aria-label="Organization selector"
                >
                  {organizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      {org.name} {org.slug ? `(${org.slug})` : ""}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedOrg && (
              <div className="flex items-center gap-3 self-start sm:self-auto text-xs text-slate-500 dark:text-slate-400">
                <span className="rounded-lg border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-2">
                  Created: <strong className="text-slate-900 dark:text-white">{formatDate(selectedOrg.created_at)}</strong>
                </span>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setSuccessBanner("");
                      setIsCreateOpen(true);
                    }}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-500 underline cursor-pointer"
                  >
                    + New Organization
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-8 text-center shadow-xs">
          <Building2 className="mx-auto h-12 w-12 text-slate-400 mb-3" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">No Organizations Found</h3>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isSuperAdmin
              ? "No organizations exist in the system yet. Click '+ Create Organization' to create one."
              : "A platform administrator must create an organization before you can manage a team."}
          </p>
          {isSuperAdmin && (
            <button
              onClick={() => {
                setSuccessBanner("");
                setIsCreateOpen(true);
              }}
              className="mt-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm px-4 py-2.5 cursor-pointer shadow-xs"
            >
              Create First Organization
            </button>
          )}
        </div>
      )}

      {selectedOrg && (
        <>
          {/* 6 Organization Overview KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {/* Total Members */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 text-center shadow-xs">
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Total Members
              </span>
              <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-1">
                {orgOverview?.total_members ?? members.length}
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Assigned staff</p>
            </div>

            {/* HR Managers */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 text-center shadow-xs">
              <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
                HR Managers
              </span>
              <div className="text-2xl font-extrabold text-sky-600 dark:text-sky-400 mt-1">
                {orgOverview?.hr_managers ?? members.filter((m) => m.role === "hr_manager").length}
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Hiring managers</p>
            </div>

            {/* Recruiters */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 text-center shadow-xs">
              <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                Recruiters
              </span>
              <div className="text-2xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1">
                {orgOverview?.recruiters ?? members.filter((m) => m.role === "recruiter").length}
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Sourcing talent</p>
            </div>

            {/* Org Admins */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 text-center shadow-xs">
              <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider">
                Org Admins
              </span>
              <div className="text-2xl font-extrabold text-indigo-600 dark:text-indigo-400 mt-1">
                {orgOverview?.org_admins ?? members.filter((m) => m.role === "organization_admin").length}
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Org managers</p>
            </div>

            {/* Active Members */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 text-center shadow-xs">
              <span className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 uppercase tracking-wider">
                Active Staff
              </span>
              <div className="text-2xl font-extrabold text-teal-600 dark:text-teal-400 mt-1">
                {orgOverview?.active_members ?? members.filter((m) => m.status === "active").length}
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Unrestricted</p>
            </div>

            {/* Pending Invitations */}
            <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-4 text-center shadow-xs">
              <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider">
                Invitations
              </span>
              <div className="text-2xl font-extrabold text-amber-600 dark:text-amber-400 mt-1">
                {orgOverview?.pending_invitations ?? invitations.length}
              </div>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">Pending accept</p>
            </div>
          </div>

          {/* Invite Team Member Section */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] p-5 sm:p-6 shadow-xs">
            <div className="flex items-center gap-2 mb-4">
              <UserPlus className="h-5 w-5 text-blue-500 dark:text-blue-400" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Invite Team Member to {selectedOrg.name}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Send a team invitation. In development, direct activation links are displayed instantly below.
                </p>
              </div>
            </div>

            <form onSubmit={handleInvite} className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="colleague@company.com"
                  required
                  className="w-full rounded-xl border border-slate-300 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="w-full sm:w-56">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Organization Role
                </label>
                <select
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm((p) => ({ ...p, role: e.target.value }))}
                  className="w-full rounded-xl border border-slate-300 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-4 py-2.5 text-sm text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none cursor-pointer"
                >
                  <option value="recruiter">Recruiter</option>
                  <option value="hr_manager">HR Manager</option>
                  <option value="organization_admin">Org Admin</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={isInviting}
                className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm px-6 py-2.5 shadow-md transition-all disabled:opacity-50 h-[42px] shrink-0 cursor-pointer"
              >
                {isInviting ? "Sending..." : "Send Invitation"}
              </button>
            </form>

            {/* Direct Invitation Link Display (Dev / Test Mode) */}
            {directInviteLink && (
              <div className="mt-4 rounded-xl border border-blue-200 dark:border-blue-500/40 bg-blue-50 dark:bg-blue-950/40 p-4 animate-fade-in">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-[11px] font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider block mb-1">
                      Direct Activation Link Generated
                    </span>
                    <p className="text-xs font-mono text-slate-700 dark:text-slate-300 truncate max-w-xl">
                      {directInviteLink}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 dark:border-blue-500/40 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-3 py-1.5 shadow-xs transition-all shrink-0 cursor-pointer"
                  >
                    {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedLink ? "Copied" : "Copy Link"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Members & Invitations Tabbed Directory */}
          <div className="rounded-2xl border border-slate-200 dark:border-[#203858] bg-white dark:bg-[#0D1B33] overflow-hidden shadow-xs">
            {/* Control Bar & Tabs */}
            <div className="p-4 border-b border-slate-200 dark:border-[#203858] flex flex-col md:flex-row md:items-center justify-between gap-3">
              {/* Tabs */}
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "all", label: `All Members (${members.length})` },
                  { id: "hr_manager", label: `HR Managers (${members.filter((m) => m.role === "hr_manager").length})` },
                  { id: "recruiter", label: `Recruiters (${members.filter((m) => m.role === "recruiter").length})` },
                  { id: "organization_admin", label: `Org Admins (${members.filter((m) => m.role === "organization_admin").length})` },
                  { id: "invitations", label: `Pending Invites (${invitations.length})` },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                      activeTab === tab.id
                        ? "bg-blue-600 text-white shadow-xs"
                        : "border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122441] hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Search input */}
              <div className="relative w-full md:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Filter by name or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] pl-9 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            {/* Tab: Pending Invitations */}
            {activeTab === "invitations" ? (
              <div className="divide-y divide-slate-100 dark:divide-[#1B2F4D]">
                {filteredInvitations.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    <Mail className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-600 mb-2" />
                    <p className="font-semibold text-slate-700 dark:text-slate-300">No pending invitations</p>
                    <p className="mt-1">All invited colleagues have joined or no invitations have been sent.</p>
                  </div>
                ) : (
                  filteredInvitations.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-4 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-[#122441] transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30 text-xs font-bold">
                          <Mail className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white text-sm">{inv.email}</div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                            <span>Role: <strong className="text-slate-700 dark:text-slate-300 capitalize">{inv.role}</strong></span>
                            <span>&middot;</span>
                            <span>Expires: {formatDate(inv.expires_at)}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/40">
                          {inv.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleResendInvitation(inv.id)}
                          className="rounded-lg border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-3 py-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-[#0D1B33] hover:border-blue-400 dark:hover:border-blue-500/40 cursor-pointer shadow-2xs"
                        >
                          Resend
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevokeInvitation(inv.id)}
                          className="rounded-lg border border-rose-200 dark:border-rose-900/40 bg-rose-50 dark:bg-rose-950/30 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer shadow-2xs"
                        >
                          Revoke
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            ) : (
              /* Tab: Organization Members */
              <div className="divide-y divide-slate-100 dark:divide-[#1B2F4D]">
                {filteredMembers.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-500 dark:text-slate-400">
                    <Users className="mx-auto h-8 w-8 text-slate-400 dark:text-slate-600 mb-2" />
                    <p className="font-semibold text-slate-700 dark:text-slate-300">No members found</p>
                    <p className="mt-1">Try adjusting your search criteria or role tab.</p>
                  </div>
                ) : (
                  filteredMembers.map((m) => {
                    const roleCfg = ROLE_LABELS[m.role] || { label: m.role, badgeClass: "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700" };
                    const isSelf = currentUser?.id === m.user?.id;
                    const isActive = m.status === "active";

                    return (
                      <div
                        key={m.id}
                        className="p-4 px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-[#122441] transition-colors"
                      >
                        <div className="flex items-center gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-sm font-bold text-white shadow-xs">
                            {(m.user?.full_name || m.user?.email || "?").charAt(0).toUpperCase()}
                          </span>
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                              {m.user?.full_name || "Unknown User"}
                              {isSelf && (
                                <span className="rounded bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] px-1.5 py-0.2 border border-blue-200 dark:border-blue-500/40 font-mono">
                                  You
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">{m.user?.email}</div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {/* Role Badge */}
                          <span className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold border ${roleCfg.badgeClass}`}>
                            {roleCfg.label}
                          </span>

                          {/* Status Badge */}
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                              isActive
                                ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40"
                                : "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40"
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${isActive ? "bg-emerald-500" : "bg-rose-500"}`} />
                            {isActive ? "Active" : "Suspended"}
                          </span>

                          {/* Action Button */}
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => setStatusConfirmTarget(m)}
                              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer shadow-2xs ${
                                isActive
                                  ? "border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 hover:border-rose-400 dark:hover:border-rose-500"
                                  : "border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 hover:border-emerald-400 dark:hover:border-emerald-500"
                              }`}
                            >
                              {isActive ? "Suspend" : "Reactivate"}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </>
      )}

      {/* Suspend / Reactivate Confirmation Modal */}
      {statusConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 dark:bg-black/75 backdrop-blur-xs p-4 animate-fade-in">
          <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-[#0D1B33] border border-slate-200 dark:border-[#203858] shadow-2xl p-6 text-slate-900 dark:text-white">
            <div className="flex items-center gap-3">
              <div
                className={`p-3 rounded-2xl border ${
                  statusConfirmTarget.status === "active"
                    ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-500/40 text-rose-600 dark:text-rose-400"
                    : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                }`}
              >
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {statusConfirmTarget.status === "active"
                    ? "Suspend Organization Member"
                    : "Reactivate Organization Member"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {statusConfirmTarget.user?.full_name} ({statusConfirmTarget.user?.email})
                </p>
              </div>
            </div>

            <p className="mt-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {statusConfirmTarget.status === "active"
                ? `Suspending this user will restrict their access to ${selectedOrg?.name} resources, job postings, and applicant data immediately.`
                : `Reactivating this user will restore their authorized access to ${selectedOrg?.name}.`}
            </p>

            <div className="mt-6 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setStatusConfirmTarget(null)}
                className="rounded-xl border border-slate-200 dark:border-[#203858] bg-slate-50 dark:bg-[#071226] px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#122441] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={handleConfirmStatusChange}
                className={`rounded-xl px-5 py-2 text-xs font-semibold text-white shadow-md transition-all cursor-pointer ${
                  statusConfirmTarget.status === "active"
                    ? "bg-rose-600 hover:bg-rose-500"
                    : "bg-emerald-600 hover:bg-emerald-500"
                } disabled:opacity-50`}
              >
                {statusUpdating ? "Processing..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
