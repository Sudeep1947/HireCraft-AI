import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  X,
  Briefcase,
  User,
  FileText,
  Calendar,
  CheckSquare,
  Award,
  Folder,
  ClipboardList,
  Users,
  Building,
  Shield,
  Loader2,
  Clock,
  ArrowRight,
} from "lucide-react";

import { useAuth } from "../../hooks/useAuth";
import { searchApi } from "../../api/search";
import type { SearchResultItem, GlobalSearchResponse } from "../../types/search";

interface GlobalSearchBarProps {
  className?: string;
}

export function GlobalSearchBar({ className = "" }: GlobalSearchBarProps) {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchResponse, setSearchResponse] = useState<GlobalSearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const role = user?.roles?.[0] || "candidate";
  const recentStorageKey = `hirecraft_recent_search_${user?.id || "guest"}`;

  // Load recent searches
  useEffect(() => {
    try {
      const stored = localStorage.getItem(recentStorageKey);
      if (stored) {
        setRecentSearches(JSON.parse(stored).slice(0, 5));
      }
    } catch {
      // Ignore storage errors
    }
  }, [recentStorageKey]);

  const saveRecentSearch = useCallback(
    (term: string) => {
      const trimmed = term.trim();
      if (!trimmed || trimmed.length < 2) return;
      try {
        const next = [trimmed, ...recentSearches.filter((s) => s.toLowerCase() !== trimmed.toLowerCase())].slice(0, 5);
        setRecentSearches(next);
        localStorage.setItem(recentStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
    },
    [recentSearches, recentStorageKey]
  );

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(recentStorageKey);
    } catch {
      // Ignore storage errors
    }
  };

  const getPlaceholder = (): string => {
    switch (role) {
      case "candidate":
        return "Search jobs, skills, applications...";
      case "recruiter":
        return "Search candidates, skills, jobs...";
      case "hr":
      case "hr_manager":
        return "Search candidates, applications, pipeline...";
      case "organization_admin":
        return "Search team members, jobs, audit logs...";
      case "admin":
      case "super_admin":
        return "Search organizations, users, system records...";
      default:
        return "Search candidates, skills, jobs...";
    }
  };

  // Debounced search effect
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchResponse(null);
      setIsLoading(false);
      setError(null);
      setActiveIndex(-1);
      return;
    }

    setIsLoading(true);
    setError(null);

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const timer = setTimeout(async () => {
      try {
        const data = await searchApi.globalSearch(trimmed, 5, controller.signal);
        setSearchResponse(data);
        setActiveIndex(-1);
      } catch (err: any) {
        if (err.name !== "CanceledError" && err.name !== "AbortError") {
          setError("Unable to load search results. Please try again.");
          setSearchResponse(null);
        }
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Flattened items for keyboard navigation
  const flatItems: SearchResultItem[] = [];
  if (searchResponse?.results) {
    for (const cat of searchResponse.categories) {
      const items = searchResponse.results[cat] || [];
      flatItems.push(...items);
    }
  }

  // Handle outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Keyboard shortcut '/' to focus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        (e.key === "/" || (e.key === "k" && (e.metaKey || e.ctrlKey))) &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        inputRef.current?.focus();
        setIsOpen(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleSelectResult = (item: SearchResultItem) => {
    saveRecentSearch(query || item.title);
    setIsOpen(false);
    navigate(item.url);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setIsOpen(false);
      inputRef.current?.blur();
      return;
    }

    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setIsOpen(true);
      }
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev < flatItems.length - 1 ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev > 0 ? prev - 1 : flatItems.length - 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < flatItems.length) {
        handleSelectResult(flatItems[activeIndex]);
      } else if (flatItems.length > 0) {
        handleSelectResult(flatItems[0]);
      } else if (query.trim()) {
        saveRecentSearch(query);
        // Fallback role route if no specific item
        if (role === "candidate") navigate(`/candidate/jobs?q=${encodeURIComponent(query.trim())}`);
        else if (role === "recruiter") navigate(`/recruiter/top-candidates?q=${encodeURIComponent(query.trim())}`);
        else if (role === "hr" || role === "hr_manager") navigate(`/hr/pipeline?q=${encodeURIComponent(query.trim())}`);
        else if (role === "organization_admin") navigate(`/org/team?q=${encodeURIComponent(query.trim())}`);
        else navigate(`/admin/users?q=${encodeURIComponent(query.trim())}`);
        setIsOpen(false);
      }
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "JOBS":
        return <Briefcase className="h-4 w-4 text-blue-500" />;
      case "CANDIDATES":
        return <User className="h-4 w-4 text-emerald-500" />;
      case "APPLICATIONS":
        return <FileText className="h-4 w-4 text-purple-500" />;
      case "INTERVIEWS":
        return <Calendar className="h-4 w-4 text-indigo-500" />;
      case "ASSESSMENTS":
        return <CheckSquare className="h-4 w-4 text-amber-500" />;
      case "OFFERS":
        return <Award className="h-4 w-4 text-green-500" />;
      case "DOCUMENTS":
        return <Folder className="h-4 w-4 text-rose-500" />;
      case "ONBOARDING":
        return <ClipboardList className="h-4 w-4 text-teal-500" />;
      case "USERS":
        return <Users className="h-4 w-4 text-sky-500" />;
      case "ORGANIZATIONS":
        return <Building className="h-4 w-4 text-slate-500" />;
      case "AUDIT_LOGS":
        return <Shield className="h-4 w-4 text-gray-500" />;
      default:
        return <Search className="h-4 w-4 text-slate-400" />;
    }
  };

  const getCategoryBadgeClass = (category: string) => {
    switch (category) {
      case "JOBS":
        return "bg-blue-50 text-blue-700 border-blue-200";
      case "CANDIDATES":
        return "bg-emerald-50 text-emerald-700 border-emerald-200";
      case "APPLICATIONS":
        return "bg-purple-50 text-purple-700 border-purple-200";
      case "INTERVIEWS":
        return "bg-indigo-50 text-indigo-700 border-indigo-200";
      case "ASSESSMENTS":
        return "bg-amber-50 text-amber-700 border-amber-200";
      case "OFFERS":
        return "bg-green-50 text-green-700 border-green-200";
      case "DOCUMENTS":
        return "bg-rose-50 text-rose-700 border-rose-200";
      case "ONBOARDING":
        return "bg-teal-50 text-teal-700 border-teal-200";
      case "USERS":
        return "bg-sky-50 text-sky-700 border-sky-200";
      case "ORGANIZATIONS":
        return "bg-slate-100 text-slate-700 border-slate-300";
      case "AUDIT_LOGS":
        return "bg-gray-100 text-gray-700 border-gray-300";
      default:
        return "bg-slate-50 text-slate-700 border-slate-200";
    }
  };

  let globalIndexCounter = 0;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* Input container */}
      <div className="relative flex items-center">
        <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">
          {isLoading ? (
            <Loader2 className="h-4 w-4 text-blue-500 animate-spin" />
          ) : (
            <Search className="h-4 w-4 text-slate-400" />
          )}
        </div>
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={handleKeyDown}
          placeholder={getPlaceholder()}
          data-testid="global-search-input"
          className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-10 pr-16 text-sm text-slate-800 placeholder-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-all shadow-xs"
        />

        {/* Clear button or shortcut badge */}
        <div className="absolute inset-y-0 right-0 flex items-center pr-2.5 gap-1">
          {query ? (
            <button
              onClick={() => {
                setQuery("");
                setSearchResponse(null);
                inputRef.current?.focus();
              }}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold text-slate-400 bg-white border border-slate-200 rounded shadow-2xs">
              /
            </kbd>
          )}
        </div>
      </div>

      {/* Dropdown Menu */}
      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl border border-slate-200/80 shadow-xl overflow-hidden z-50 max-h-[460px] flex flex-col animate-in fade-in slide-in-from-top-1 duration-150">
          <div className="overflow-y-auto flex-1 divide-y divide-slate-100">
            {/* Recent searches (when query is empty) */}
            {!query.trim() && recentSearches.length > 0 && (
              <div className="p-3">
                <div className="flex items-center justify-between px-2 pb-2">
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-slate-400">
                    Recent Searches
                  </span>
                  <button
                    onClick={clearRecentSearches}
                    className="text-[11px] text-blue-600 hover:text-blue-700 font-medium"
                  >
                    Clear history
                  </button>
                </div>
                <div className="space-y-1">
                  {recentSearches.map((term) => (
                    <button
                      key={term}
                      onClick={() => {
                        setQuery(term);
                        inputRef.current?.focus();
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs text-slate-700 hover:bg-slate-50 transition-colors text-left"
                    >
                      <span className="flex items-center gap-2.5">
                        <Clock className="h-3.5 w-3.5 text-slate-400" />
                        {term}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-300" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Prompt for short query */}
            {query.trim().length === 1 && (
              <div className="p-6 text-center text-xs text-slate-500">
                Type at least 2 characters to search across {role === "candidate" ? "jobs and applications" : "candidates, jobs, and records"}...
              </div>
            )}

            {/* Error State */}
            {error && (
              <div className="p-4 text-center text-xs text-rose-600 bg-rose-50/50">
                {error}
              </div>
            )}

            {/* Results by Category */}
            {searchResponse && searchResponse.total_results > 0 && (
              <div className="py-2">
                {searchResponse.categories.map((category) => {
                  const items = searchResponse.results[category] || [];
                  if (items.length === 0) return null;

                  return (
                    <div key={category} className="mb-2 last:mb-0">
                      <div className="px-4 py-1.5 flex items-center gap-2">
                        <span className={`text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-md border uppercase ${getCategoryBadgeClass(category)}`}>
                          {category}
                        </span>
                        <span className="text-[11px] text-slate-400 font-medium">
                          ({items.length})
                        </span>
                      </div>
                      <div className="space-y-0.5 px-2">
                        {items.map((item) => {
                          const itemIndex = globalIndexCounter++;
                          const isSelected = itemIndex === activeIndex;

                          return (
                            <button
                              key={item.id}
                              onClick={() => handleSelectResult(item)}
                              onMouseEnter={() => setActiveIndex(itemIndex)}
                              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                                isSelected
                                  ? "bg-blue-50/80 text-blue-900 ring-1 ring-blue-500/20"
                                  : "text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              <div className="p-2 rounded-lg bg-slate-100/70 shrink-0">
                                {getCategoryIcon(item.category)}
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-slate-900 truncate">
                                  {item.title}
                                </p>
                                {item.subtitle && (
                                  <p className="text-xs text-slate-500 truncate mt-0.5">
                                    {item.subtitle}
                                  </p>
                                )}
                              </div>
                              <ArrowRight className="h-3.5 w-3.5 text-slate-300 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* No Results State */}
            {searchResponse && searchResponse.total_results === 0 && query.trim().length >= 2 && !isLoading && (
              <div className="p-8 text-center">
                <Search className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">No matching records found</p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
                  No authorized records match &ldquo;{query}&rdquo;. Try searching for specific titles, skills, or names.
                </p>
              </div>
            )}
          </div>

          {/* Footer note */}
          <div className="bg-slate-50/80 px-4 py-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>
              Search scoped to <span className="font-semibold text-slate-600 capitalize">{role.replace("_", " ")}</span> permissions
            </span>
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1">
                <kbd className="px-1 py-0.5 bg-white border border-slate-200 rounded text-[9px] shadow-2xs font-mono">↑↓</kbd> navigate
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1 py-0.5 bg-white border border-slate-200 rounded text-[9px] shadow-2xs font-mono">↵</kbd> select
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1 py-0.5 bg-white border border-slate-200 rounded text-[9px] shadow-2xs font-mono">esc</kbd> close
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
