import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator


class UserCreate(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)


class UserUpdate(BaseModel):
    full_name: str | None = Field(None, min_length=1, max_length=255)
    email: EmailStr | None = None
    is_active: bool | None = None
    is_verified: bool | None = None


class OrganizationMembershipBrief(BaseModel):
    id: uuid.UUID
    organization_id: uuid.UUID
    organization_name: str
    role: str
    status: str

    model_config = {"from_attributes": True}


class UserResponse(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str
    is_active: bool
    is_verified: bool
    roles: list[str] = []
    organization_memberships: list[OrganizationMembershipBrief] | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)
    remember_me: bool = Field(default=False)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class TokenUserInfo(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str
    is_active: bool
    is_verified: bool
    roles: list[str] = []
    organization_memberships: list[OrganizationMembershipBrief] | None = None
    created_at: datetime
    updated_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: TokenUserInfo | None = None


class TokenRefresh(BaseModel):
    refresh_token: str


class TokenPayload(BaseModel):
    sub: str
    roles: list[str] = []
    exp: datetime
    type: str


class RoleResponse(BaseModel):
    id: int
    name: str
    description: str | None

    model_config = {"from_attributes": True}


class MessageResponse(BaseModel):
    message: str
    detail: str | None = None


class ErrorResponse(BaseModel):
    detail: str
    code: str = "error"
    extra: dict | None = None


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=1, max_length=255)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()

    @field_validator("full_name", mode="before")
    @classmethod
    def strip_full_name(cls, v: str) -> str:
        return v.strip()


class RoleListResponse(BaseModel):
    id: int
    name: str
    description: str | None

    model_config = {"from_attributes": True}


class CandidateDashboardResponse(BaseModel):
    total_applications: int = 0
    saved_jobs: int = 0
    resume_score: int = 0
    ats_score: int = 0
    profile_completion: int = 0
    recommended_jobs_count: int = 0
    recent_applications: list[dict] = []
    ai_suggestions: list[str] = []


class RecruiterDashboardResponse(BaseModel):
    total_jobs: int = 0
    active_jobs: int = 0
    total_applications: int = 0
    candidates_screened: int = 0
    top_candidates: list[dict] = []
    interview_pipeline: dict = {}
    hiring_status: dict = {}
    recent_applications: list[dict] = []


class HRDashboardResponse(BaseModel):
    open_positions: int = 0
    total_candidates: int = 0
    total_recruiters: int = 0
    hiring_funnel: dict = {}
    department_hiring: list[dict] = []
    recent_activity: list[dict] = []
    time_to_hire_avg: float = 0.0
    hiring_trends: list[dict] = []


class AdminDashboardResponse(BaseModel):
    total_users: int = 0
    active_users: int = 0
    total_candidates: int = 0
    total_recruiters: int = 0
    total_hr: int = 0
    total_admins: int = 0
    system_health: dict = {}
    recent_logins: list[dict] = []
    user_growth: list[dict] = []


class AdminUserListItem(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str
    is_active: bool
    is_verified: bool
    roles: list[str] = []
    account_status: str = "active"
    organization_names: list[str] = []
    organization_ids: list[str] = []
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AdminUserStats(BaseModel):
    total_users: int = 0
    active_users: int = 0
    pending_approval: int = 0
    suspended_users: int = 0
    role_breakdown: dict[str, int] = {}


class AdminUserPaginatedResponse(BaseModel):
    items: list[AdminUserListItem]
    total: int
    page: int
    page_size: int
    total_pages: int
    stats: AdminUserStats


class UserStatusUpdateRequest(BaseModel):
    status: str
    reason: str | None = None


class UserUpdateRequest(BaseModel):
    full_name: str | None = None
    email: str | None = None
    roles: list[str] | None = None


class AuditLogResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID | None
    user_name: str | None = None
    user_email: str | None = None
    action: str
    action_label: str | None = None
    category: str | None = None
    resource_type: str | None
    resource_id: str | None
    details: dict | None
    ip_address: str | None
    success: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class AuditLogStats(BaseModel):
    total_events: int = 0
    auth_events: int = 0
    admin_events: int = 0
    user_activities: int = 0
    failed_events: int = 0


class AuditLogPaginatedResponse(BaseModel):
    items: list[AuditLogResponse]
    total: int
    page: int
    page_size: int
    total_pages: int
    stats: AuditLogStats


class OAuthUrlResponse(BaseModel):
    provider: str
    url: str
    state: str


class OAuthCallbackRequest(BaseModel):
    code: str = Field(..., min_length=1)
    state: str | None = None
    redirect_uri: str | None = None


class DevOAuthLoginRequest(BaseModel):
    email: EmailStr
    provider: str = Field(default="google")
    full_name: str | None = None

