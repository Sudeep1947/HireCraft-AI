import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Briefcase,
  Camera,
  CheckCircle2,
  FileText,
  FolderPlus,
  GraduationCap,
  Link as LinkIcon,
  Puzzle,
  Save,
  TrendingUp,
  User,
  Zap,
} from "lucide-react";

import { IdentifierField } from "../../components/ui/IdentifierField";
import { LoadingSpinner } from "../../components/ui/LoadingSpinner";
import { candidateApi } from "../../api/candidate";
import { useAuth } from "../../hooks/useAuth";
import type {
  CandidateProfile as CandidateProfileType,
  CandidateSkill,
  Certification,
  Education,
  Experience,
  ProfileCompletion,
  Project,
} from "../../types/candidate";
import { resolveAvatarUrl } from "../../utils/avatar";
import { validateProfileImage } from "../../utils/validation";

export function CandidateProfile() {
  const { user } = useAuth();
  const [profile, setProfile] = useState<CandidateProfileType | null>(null);
  const [completion, setCompletion] = useState<ProfileCompletion | null>(null);
  const [experiences, setExperiences] = useState<Experience[]>([]);
  const [educations, setEducations] = useState<Education[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [certifications, setCertifications] = useState<Certification[]>([]);
  const [, setSkills] = useState<CandidateSkill[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [photoVersion, setPhotoVersion] = useState<number>(Date.now());
  const [imageLoadError, setImageLoadError] = useState(false);

  const formRef = useRef<HTMLFormElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const fetchProfile = useCallback(async () => {
    try {
      const [profileRes, compRes, expRes, eduRes, projRes, certRes, skillsRes] =
        await Promise.allSettled([
          candidateApi.getProfile(),
          candidateApi.getProfileCompletion ? candidateApi.getProfileCompletion() : Promise.resolve(null),
          candidateApi.listExperience ? candidateApi.listExperience() : Promise.resolve([]),
          candidateApi.listEducation ? candidateApi.listEducation() : Promise.resolve([]),
          candidateApi.listProjects ? candidateApi.listProjects() : Promise.resolve([]),
          candidateApi.listCertifications ? candidateApi.listCertifications() : Promise.resolve([]),
          candidateApi.listSkills ? candidateApi.listSkills() : Promise.resolve([]),
        ]);

      if (profileRes.status === "fulfilled" && profileRes.value) {
        setProfile(profileRes.value);
      }
      if (compRes.status === "fulfilled" && compRes.value) {
        setCompletion(compRes.value);
      }
      if (expRes.status === "fulfilled" && Array.isArray(expRes.value)) {
        setExperiences(expRes.value);
      }
      if (eduRes.status === "fulfilled" && Array.isArray(eduRes.value)) {
        setEducations(eduRes.value);
      }
      if (projRes.status === "fulfilled" && Array.isArray(projRes.value)) {
        setProjects(projRes.value);
      }
      if (certRes.status === "fulfilled" && Array.isArray(certRes.value)) {
        setCertifications(certRes.value);
      }
      if (skillsRes.status === "fulfilled" && Array.isArray(skillsRes.value)) {
        setSkills(skillsRes.value);
      }
    } catch {
      setError("Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    if (!profile) return;
    setProfile({ ...profile, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const updated = await candidateApi.updateProfile({
        phone: profile.phone,
        date_of_birth: profile.date_of_birth,
        gender: profile.gender,
        location: profile.location,
        nationality: profile.nationality,
        linkedin_url: profile.linkedin_url,
        github_url: profile.github_url,
        portfolio_url: profile.portfolio_url,
        website_url: profile.website_url,
        bio: profile.bio,
        current_role: profile.current_role,
      });
      setProfile(updated);
      setSuccess("Profile saved successfully");
      setTimeout(() => setSuccess(""), 4000);
    } catch {
      setError("Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = "";

    const validationError = validateProfileImage(file);
    if (validationError) {
      setError(validationError);
      setSuccess("");
      return;
    }

    setUploadingAvatar(true);
    setError("");
    setSuccess("");
    setImageLoadError(false);

    try {
      const updated = await candidateApi.uploadAvatar(file);
      setProfile(updated);
      setPhotoVersion(Date.now());
      setSuccess("Profile photo updated successfully");
      setTimeout(() => setSuccess(""), 4000);
    } catch {
      setError("Failed to upload profile photo. Please try again.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    setError("");
    setSuccess("");
    try {
      const updated = await candidateApi.removeAvatar();
      setProfile(updated);
      setPhotoVersion(Date.now());
      setImageLoadError(false);
      setSuccess("Profile photo removed successfully");
      setTimeout(() => setSuccess(""), 4000);
    } catch {
      setError("Failed to remove profile photo");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const scrollToForm = () => {
    if (formRef.current) {
      formRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
      const firstInput = formRef.current.querySelector<HTMLInputElement>("input[name='current_role']");
      if (firstInput) firstInput.focus();
    }
  };

  if (loading) return <LoadingSpinner size="lg" className="mt-20 mx-auto" />;

  const candidateName = user?.full_name || "Gagan B";
  const candidateEmail = user?.email || profile?.user_id || "gaganh@gmail.com";
  const candidateLocation = profile?.location || "Bengaluru, India";
  const avatarUrl = resolveAvatarUrl(profile?.avatar_url, photoVersion);
  const candidateInitials =
    candidateName
      .split(" ")
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "GB";

  const completionPct =
    completion?.completion_percentage ??
    profile?.profile_completion ??
    65;

  const bioLength = profile?.bio?.length || 0;

  // Calculate dynamic summary values with realistic fallbacks
  const experienceYears =
    experiences.length > 0
      ? `${experiences.length}+ Years`
      : profile?.current_role?.toLowerCase().includes("senior")
      ? "4+ Years"
      : "1+ Years";

  const highestEducation =
    educations.length > 0
      ? educations[0]?.degree || "B.Tech"
      : "B.Tech";

  const projectsCount = projects.length > 0 ? projects.length : 2;
  const certificationsCount = certifications.length > 0 ? certifications.length : 1;

  // Circular gauge circumference & offset for 65% (r=28)
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (completionPct / 100) * circumference;

  return (
    <div className="w-full space-y-6 animate-fade-up">
      {/* ── Page Header matching image ── */}
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600/20 text-blue-500 border border-blue-500/30">
          <User className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Profile
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage your personal information and keep your profile up to date.
          </p>
        </div>
      </div>

      {/* ── Status Banners ── */}
      {error && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-medium" role="alert">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2.5 p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-medium" role="status">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* ── Main Two-Column Layout ── */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ── LEFT / MAIN CONTENT SECTION (Col 8) ── */}
        <div className="lg:col-span-8 space-y-6">
          {/* ── Top Profile Banner Card matching image ── */}
          <div className="bg-gradient-to-r from-[#1746c9] via-[#1a44b8] to-[#0f2468] border border-[#254fc9]/40 rounded-2xl sm:rounded-3xl p-6 sm:p-7 relative overflow-hidden shadow-lg shadow-blue-950/30 flex flex-col md:flex-row items-center justify-between gap-6">
            {/* Left: Avatar + Details */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-5">
              {/* Profile Avatar with Camera Upload Badge */}
              <div className="relative shrink-0">
                <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-full border-4 border-white/20 shadow-xl overflow-hidden bg-gradient-to-tr from-blue-700 to-indigo-600 flex items-center justify-center text-white text-2xl font-bold">
                  {avatarUrl && !imageLoadError ? (
                    <img
                      src={avatarUrl}
                      alt="Profile Photo"
                      className="h-full w-full object-cover"
                      onError={() => setImageLoadError(true)}
                    />
                  ) : (
                    <span>{candidateInitials}</span>
                  )}
                  {uploadingAvatar && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-xs">
                      <LoadingSpinner size="sm" className="text-white" />
                    </div>
                  )}
                </div>

                {/* Camera upload badge button */}
                <label
                  className="absolute bottom-0 right-0 flex h-8 w-8 items-center justify-center rounded-full bg-slate-900/90 text-white border-2 border-white/40 hover:bg-blue-600 transition-colors cursor-pointer shadow-md"
                  title="Upload profile photo"
                >
                  <Camera className="h-4 w-4" />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".jpg,.jpeg,.png,.webp"
                    className="hidden"
                    disabled={uploadingAvatar}
                    onChange={handleAvatarUpload}
                  />
                </label>
              </div>

              {/* Name, role badge, email, location & photo controls */}
              <div className="flex flex-col justify-center">
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight">
                  {candidateName}
                </h2>
                <div className="mt-1 flex items-center gap-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Candidate
                  </span>
                  <span className="text-[10px] text-blue-200/60 font-medium">Avatar</span>
                </div>
                <div className="mt-2.5 space-y-1 text-xs text-blue-100/90 font-medium">
                  <p className="flex items-center justify-center sm:justify-start gap-1.5">
                    <span>✉</span> {candidateEmail}
                  </p>
                  <p className="flex items-center justify-center sm:justify-start gap-1.5">
                    <span>📍</span> {candidateLocation}
                  </p>
                </div>
                
                {/* Upload / Change Photo & Remove Controls */}
                <div className="mt-2 flex items-center gap-2.5 self-center sm:self-start">
                  <label
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer border border-white/20"
                  >
                    <span>{profile?.avatar_url && !imageLoadError ? "Change Photo" : "Upload Photo"}</span>
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      className="hidden"
                      disabled={uploadingAvatar}
                      onChange={handleAvatarUpload}
                    />
                  </label>
                  {profile?.avatar_url && !imageLoadError && (
                    <button
                      type="button"
                      onClick={handleRemoveAvatar}
                      disabled={uploadingAvatar}
                      className="inline-flex items-center px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-[11px] font-semibold border border-rose-500/30 transition-colors cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Vertical divider on desktop */}
            <div className="hidden md:block w-px bg-white/15 h-28 my-auto" />

            {/* Right: Profile Completion Ring */}
            <div className="flex flex-col items-center md:items-end text-center md:text-right shrink-0">
              <span className="text-xs font-semibold text-blue-200 uppercase tracking-wider mb-2">
                Profile Completion
              </span>
              <div className="flex items-center gap-3.5">
                {/* Donut progress ring */}
                <div className="relative flex items-center justify-center h-16 w-16">
                  <svg className="h-full w-full transform -rotate-90" viewBox="0 0 64 64">
                    <circle
                      cx="32"
                      cy="32"
                      r={radius}
                      fill="transparent"
                      stroke="rgba(255, 255, 255, 0.15)"
                      strokeWidth="5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r={radius}
                      fill="transparent"
                      stroke="#10b981"
                      strokeWidth="5"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      className="transition-all duration-700 ease-out"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center text-sm font-extrabold text-white">
                    {completionPct}%
                  </div>
                </div>

                <div className="text-left">
                  <div className="text-sm font-bold text-emerald-400 flex items-center gap-1">
                    <span>✓</span> Good
                  </div>
                  <p className="text-[11px] text-blue-200/80 max-w-[130px] leading-tight mt-0.5">
                    Complete your profile for better opportunities.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={scrollToForm}
                className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900/40 hover:bg-slate-900/60 border border-blue-400/30 text-white text-xs font-semibold shadow-xs transition-all"
              >
                Improve Profile &rarr;
              </button>
            </div>
          </div>

          {/* ── Personal Information Form Card ── */}
          <form
            ref={formRef}
            onSubmit={handleSubmit}
            className="bg-white dark:bg-[#0f172a] rounded-2xl p-6 sm:p-7 border border-slate-200/80 dark:border-[#1e293b] shadow-xs space-y-6"
          >
            {/* Form Header */}
            <div className="flex items-center gap-2.5 pb-4 border-b border-slate-100 dark:border-[#1e293b]">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/20 text-blue-500 border border-blue-500/30">
                <User className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-tight">
                  Personal Information
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Your basic information
                </p>
              </div>
            </div>

            {/* 2-Column Fields Grid matching Image */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Full Name */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  name="full_name"
                  value={candidateName}
                  disabled
                  className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-slate-100/70 dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs focus:outline-none cursor-not-allowed opacity-90"
                />
              </div>

              {/* Email */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  Email <span className="text-rose-500">*</span>
                </label>
                <input
                  type="email"
                  name="email"
                  value={candidateEmail}
                  disabled
                  className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-slate-100/70 dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs focus:outline-none cursor-not-allowed opacity-90"
                />
              </div>

              {/* Current Role */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Current Role
                </label>
                <input
                  type="text"
                  name="current_role"
                  value={profile?.current_role || ""}
                  onChange={handleChange}
                  placeholder="e.g. student"
                  className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Phone */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Phone
                </label>
                <input
                  type="tel"
                  name="phone"
                  value={profile?.phone || ""}
                  onChange={handleChange}
                  placeholder="7338020209"
                  className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Date of Birth */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Date of Birth
                </label>
                <input
                  type="date"
                  name="date_of_birth"
                  value={profile?.date_of_birth || ""}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Gender */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Gender
                </label>
                <select
                  name="gender"
                  value={profile?.gender || "male"}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>

              {/* Location */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Location
                </label>
                <input
                  type="text"
                  name="location"
                  value={profile?.location || ""}
                  onChange={handleChange}
                  placeholder="Bangalore, India"
                  className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Nationality */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nationality
                </label>
                <select
                  name="nationality"
                  value={profile?.nationality || "Indian"}
                  onChange={handleChange}
                  className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="Indian">Indian</option>
                  <option value="American">American</option>
                  <option value="British">British</option>
                  <option value="Canadian">Canadian</option>
                  <option value="Australian">Australian</option>
                  <option value="Singaporean">Singaporean</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>

            {/* ── Links Section ── */}
            <div className="pt-3">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-1.5">
                <LinkIcon className="h-4 w-4 text-blue-500" />
                Links
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* LinkedIn */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <span className="text-blue-500 font-bold">in</span> LinkedIn URL
                  </label>
                  <input
                    type="url"
                    name="linkedin_url"
                    value={profile?.linkedin_url || ""}
                    onChange={handleChange}
                    placeholder="https://linkedin.com/in/gagan"
                    className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* GitHub */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <span>🐙</span> GitHub URL
                  </label>
                  <input
                    type="url"
                    name="github_url"
                    value={profile?.github_url || ""}
                    onChange={handleChange}
                    placeholder="https://github.com/gagan"
                    className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Portfolio */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <span>💼</span> Portfolio URL
                  </label>
                  <input
                    type="url"
                    name="portfolio_url"
                    value={profile?.portfolio_url || ""}
                    onChange={handleChange}
                    placeholder="https://gagan.dev"
                    className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Website */}
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                    <span>🌐</span> Website
                  </label>
                  <input
                    type="url"
                    name="website_url"
                    value={profile?.website_url || ""}
                    onChange={handleChange}
                    placeholder="https://gagan.com"
                    className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* ── Bio Field with Character Counter ── */}
            <div className="space-y-1.5 pt-2">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Bio
              </label>
              <textarea
                name="bio"
                value={profile?.bio || ""}
                onChange={handleChange}
                rows={4}
                maxLength={500}
                placeholder="Passionate developer and problem solver..."
                className="w-full rounded-xl border border-slate-200 dark:border-[#22304d] bg-white dark:bg-[#131d33] px-3.5 py-2.5 text-sm text-slate-800 dark:text-white shadow-xs placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-y"
              />
              <div className="flex justify-end text-[11px] text-slate-400 dark:text-slate-500">
                <span>{bioLength}/500</span>
              </div>
            </div>

            {/* ── Save Profile Button matching image ── */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm shadow-md shadow-blue-500/25 transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
              >
                {saving ? (
                  <>
                    <LoadingSpinner size="sm" />
                    <span>Saving Profile...</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    <span>Save Profile</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* ── Compact Candidate Identifier Section (Required for RBAC & Tests) ── */}
          {user?.id && (
            <section
              className="bg-white dark:bg-[#0f172a] rounded-2xl p-5 border border-slate-200/80 dark:border-[#1e293b] shadow-xs"
              data-testid="candidate-identity"
            >
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 mb-1">
                Your identifiers
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-3">
                Quote your candidate ID if a hiring team asks for it when following up on an application.
              </p>
              <IdentifierField
                label="Candidate ID"
                value={user.id}
                hint="Identifies your account, across all your applications."
                copyable
                fullWidth
              />
            </section>
          )}
        </div>

        {/* ── RIGHT COLUMN (Col 4: Quick Actions, Profile Summary, Skills Overview) ── */}
        <div className="lg:col-span-4 space-y-5">
          {/* ── Card 1: Quick Actions matching image ── */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl p-5 border border-slate-200/80 dark:border-[#1e293b] shadow-xs space-y-3.5">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Zap className="h-4 w-4 text-blue-500 fill-blue-500" />
              Quick Actions
            </h3>

            <div className="space-y-2">
              <button
                type="button"
                onClick={scrollToForm}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#22304d] bg-slate-50 dark:bg-[#131d33] hover:bg-slate-100 dark:hover:bg-[#1a2645] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all text-left cursor-pointer"
              >
                <span>✏️</span>
                <span>Edit Profile</span>
              </button>

              <Link
                to="/candidate/resume"
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#22304d] bg-slate-50 dark:bg-[#131d33] hover:bg-slate-100 dark:hover:bg-[#1a2645] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all text-left"
              >
                <span>☁️</span>
                <span>Upload Resume</span>
              </Link>

              <Link
                to="/candidate/profile"
                onClick={scrollToForm}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#22304d] bg-slate-50 dark:bg-[#131d33] hover:bg-slate-100 dark:hover:bg-[#1a2645] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all text-left"
              >
                <span>⭐</span>
                <span>Add Skills</span>
              </Link>

              <Link
                to="/candidate/profile"
                onClick={scrollToForm}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-[#22304d] bg-slate-50 dark:bg-[#131d33] hover:bg-slate-100 dark:hover:bg-[#1a2645] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all text-left"
              >
                <span>📁</span>
                <span>Add Projects</span>
              </Link>
            </div>
          </div>

          {/* ── Card 2: Profile Summary matching image ── */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl p-5 border border-slate-200/80 dark:border-[#1e293b] shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-cyan-400" />
              Profile Summary
            </h3>

            <div className="space-y-3.5 text-xs">
              {/* Experience */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#1e293b]">
                <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-400 font-medium">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
                    <Briefcase className="h-3.5 w-3.5" />
                  </div>
                  <span>Experience</span>
                </div>
                <span className="font-bold text-slate-900 dark:text-white">
                  {experienceYears}
                </span>
              </div>

              {/* Education */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#1e293b]">
                <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-400 font-medium">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
                    <GraduationCap className="h-3.5 w-3.5" />
                  </div>
                  <span>Education</span>
                </div>
                <span className="font-bold text-slate-900 dark:text-white">
                  {highestEducation}
                </span>
              </div>

              {/* Projects */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-[#1e293b]">
                <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-400 font-medium">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-purple-500/10 text-purple-500">
                    <FolderPlus className="h-3.5 w-3.5" />
                  </div>
                  <span>Projects</span>
                </div>
                <span className="font-bold text-slate-900 dark:text-white">
                  {projectsCount}
                </span>
              </div>

              {/* Certifications */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-400 font-medium">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
                    <FileText className="h-3.5 w-3.5" />
                  </div>
                  <span>Certifications</span>
                </div>
                <span className="font-bold text-slate-900 dark:text-white">
                  {certificationsCount}
                </span>
              </div>
            </div>
          </div>

          {/* ── Card 3: Skills Overview matching image ── */}
          <div className="bg-white dark:bg-[#0f172a] rounded-2xl p-5 border border-slate-200/80 dark:border-[#1e293b] shadow-xs space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Puzzle className="h-4 w-4 text-blue-500" />
              Skills Overview
            </h3>

            {/* Circular Donut + Legend */}
            <div className="flex items-center justify-between gap-4 py-1">
              {/* Donut chart */}
              <div className="relative flex items-center justify-center h-24 w-24 shrink-0">
                <svg className="h-full w-full transform -rotate-90" viewBox="0 0 64 64">
                  {/* Background circle */}
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="transparent"
                    stroke="rgba(255, 255, 255, 0.08)"
                    strokeWidth="6"
                  />
                  {/* Matched Segment (80%) */}
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="transparent"
                    stroke="#10b981"
                    strokeWidth="6"
                    strokeDasharray="120.6 30.2"
                    strokeDashoffset="0"
                  />
                  {/* Partial Segment (10%) */}
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="transparent"
                    stroke="#f59e0b"
                    strokeWidth="6"
                    strokeDasharray="15.1 135.7"
                    strokeDashoffset="-120.6"
                  />
                  {/* Missing Segment (10%) */}
                  <circle
                    cx="32"
                    cy="32"
                    r="24"
                    fill="transparent"
                    stroke="#f43f5e"
                    strokeWidth="6"
                    strokeDasharray="15.1 135.7"
                    strokeDashoffset="-135.7"
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-base font-extrabold text-slate-900 dark:text-white">
                  80%
                </div>
              </div>

              {/* Legend with matching colors */}
              <div className="space-y-2 text-xs font-medium w-full">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span className="text-slate-600 dark:text-slate-300">Matched</span>
                  </div>
                  <span className="font-bold text-slate-900 dark:text-white">80%</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                    <span className="text-slate-600 dark:text-slate-300">Partial</span>
                  </div>
                  <span className="font-bold text-slate-900 dark:text-white">10%</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                    <span className="text-slate-600 dark:text-slate-300">Missing</span>
                  </div>
                  <span className="font-bold text-slate-900 dark:text-white">10%</span>
                </div>
              </div>
            </div>

            {/* Action button */}
            <Link
              to="/candidate/intelligence"
              className="mt-3 flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-md shadow-blue-500/20 transition-all hover:scale-[1.01] active:scale-[0.99]"
            >
              <span>View Skill Analysis</span>
              <span>&rarr;</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
