import uuid
from datetime import date, datetime

from pydantic import BaseModel


class SkillSummaryItem(BaseModel):
    name: str
    category: str
    proficiency: str | None = None
    years: float | None = None


class RecommendationItem(BaseModel):
    title: str
    explanation: str
    priority: str = "Medium"  # High, Medium, Low
    action_label: str
    action_path: str
    category: str = "profile"  # profile or career


class SkillAnalysisData(BaseModel):
    total_skills: int
    matched_skills: list[str] = []
    partial_skills: list[str] = []
    missing_skills: list[str] = []
    technical_skills: list[str] = []
    soft_skills: list[str] = []
    reference_job_title: str | None = None
    reference_company: str | None = None
    match_percentage: int = 0
    explanation: str | None = None


class CandidateIntelligence(BaseModel):
    profile_id: uuid.UUID
    total_experience_years: float
    total_experience_months: int
    highest_qualification: str | None
    education_level: str
    skill_summary: list[SkillSummaryItem]
    skills_by_category: dict[str, list[str]]
    project_count: int
    certification_count: int
    language_count: int
    profile_strength: int
    missing_sections: list[str]
    recommendations: list[str]

    # Enhanced intelligence fields (backward-compatible defaults)
    highest_qualification_institution: str | None = None
    highest_qualification_year: int | None = None
    current_or_recent_role: str | None = None
    recent_company: str | None = None
    featured_project: str | None = None
    featured_certification: str | None = None
    profile_strength_category: str | None = None  # "Low", "Moderate", "Good", "Excellent"
    profile_strength_breakdown: dict[str, int] | None = None
    key_insights: list[str] | None = None
    detailed_recommendations: list[RecommendationItem] | None = None
    skill_analysis: SkillAnalysisData | None = None
    updated_at: datetime | None = None

    model_config = {"from_attributes": True}


class SyncDiffItem(BaseModel):
    section: str
    field: str
    parsed_value: str | None
    profile_value: str | None
    status: str = "pending"
    item_index: int | None = None


class SyncDiffResponse(BaseModel):
    resume_id: uuid.UUID
    personal_info: list[SyncDiffItem] = []
    education: list[SyncDiffItem] = []
    experience: list[SyncDiffItem] = []
    skills: list[SyncDiffItem] = []
    projects: list[SyncDiffItem] = []
    certifications: list[SyncDiffItem] = []
    languages: list[SyncDiffItem] = []

    model_config = {"from_attributes": True}


class SyncActionRequest(BaseModel):
    resume_id: uuid.UUID
    section: str
    action: str = "accept"
    item_index: int | None = None
    field: str | None = None


class SyncActionResult(BaseModel):
    message: str
    applied: int = 0


class ResumeVersionResponse(BaseModel):
    id: uuid.UUID
    version: int
    original_filename: str
    file_size: int
    file_type: str
    status: str
    is_primary: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ResumeCompareResponse(BaseModel):
    versions: list[ResumeVersionResponse]
    diffs: list[dict] = []

    model_config = {"from_attributes": True}
