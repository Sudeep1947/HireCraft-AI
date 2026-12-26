"""Bias Incident and Investigation Lifecycle Management Service.

Requirements:
- Unique incident ID (INC-FAIR-YYYYMM-XXXX).
- Strict organization isolation.
- Investigation notes, HR requests, corrective actions, and admin escalation.
- Complete audit trail.
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.domain.models import AuditLog, FairnessIncident, FairnessInvestigation, Job, User

logger = logging.getLogger(__name__)


class IncidentService:
    """Manages the full lifecycle of fairness incidents and corrective investigations."""

    def __init__(self, db: AsyncSession):
        self.db = db

    async def list_incidents(
        self,
        organization_id: uuid.UUID | None = None,
        job_id: uuid.UUID | None = None,
        status: str | None = None,
        risk_level: str | None = None,
    ) -> list[dict[str, Any]]:
        """Lists incidents with role-based and organization scoping."""
        query = (
            select(FairnessIncident, Job, User)
            .outerjoin(Job, FairnessIncident.job_id == Job.id)
            .outerjoin(User, FairnessIncident.assigned_to_id == User.id)
            .order_by(FairnessIncident.created_at.desc())
        )

        if organization_id:
            query = query.where(FairnessIncident.organization_id == organization_id)
        if job_id:
            query = query.where(FairnessIncident.job_id == job_id)
        if status:
            query = query.where(FairnessIncident.status == status)
        if risk_level:
            query = query.where(FairnessIncident.risk_level == risk_level)

        res = await self.db.execute(query)
        rows = res.all()

        results = []
        for incident, job, assignee in rows:
            results.append({
                "id": incident.id,
                "incident_id": incident.incident_id,
                "organization_id": incident.organization_id,
                "job_id": incident.job_id,
                "job_title": job.title if job else None,
                "stage": incident.stage,
                "detection_source": incident.detection_source,
                "metric_name": incident.metric_name,
                "trigger_metric_value": incident.trigger_metric_value,
                "threshold_value": incident.threshold_value,
                "evidence_payload": incident.evidence_payload,
                "risk_level": incident.risk_level,
                "status": incident.status,
                "assigned_to_id": incident.assigned_to_id,
                "assigned_to_name": assignee.full_name if assignee else None,
                "resolution_notes": incident.resolution_notes,
                "corrective_action": incident.corrective_action,
                "resolved_at": incident.resolved_at,
                "created_at": incident.created_at,
                "updated_at": incident.updated_at,
            })
        return results

    async def create_incident(
        self,
        organization_id: uuid.UUID,
        stage: str,
        metric_name: str,
        trigger_metric_value: float,
        threshold_value: float,
        risk_level: str = "medium",
        job_id: uuid.UUID | None = None,
        detection_source: str = "automated_fairness_engine",
        evidence_payload: dict[str, Any] | None = None,
        assigned_to_id: uuid.UUID | None = None,
    ) -> FairnessIncident:
        """Creates a new tracked fairness incident with a generated unique ID."""
        now = datetime.now(timezone.utc)
        ym = now.strftime("%Y%m")
        count_stmt = select(func.count(FairnessIncident.id)).where(
            FairnessIncident.incident_id.like(f"INC-FAIR-{ym}-%")
        )
        count_res = await self.db.execute(count_stmt)
        seq = (count_res.scalar() or 0) + 1
        incident_id = f"INC-FAIR-{ym}-{seq:04d}"

        incident = FairnessIncident(
            incident_id=incident_id,
            organization_id=organization_id,
            job_id=job_id,
            stage=stage,
            detection_source=detection_source,
            metric_name=metric_name,
            trigger_metric_value=trigger_metric_value,
            threshold_value=threshold_value,
            evidence_payload=evidence_payload,
            risk_level=risk_level,
            status="open",
            assigned_to_id=assigned_to_id,
        )
        self.db.add(incident)
        await self.db.commit()
        await self.db.refresh(incident)
        return incident

    async def add_investigation_action(
        self,
        incident_id: uuid.UUID,
        investigator: User,
        action_type: str,
        notes: str,
        evidence_attachments: dict[str, Any] | None = None,
    ) -> FairnessInvestigation:
        """Adds an investigation action or note with audit trailing."""
        stmt = select(FairnessIncident).where(FairnessIncident.id == incident_id)
        res = await self.db.execute(stmt)
        incident = res.scalar_one_or_none()
        if not incident:
            raise ValueError(f"Incident {incident_id} not found")

        investigation = FairnessInvestigation(
            incident_id=incident_id,
            investigator_id=investigator.id,
            action_type=action_type,
            notes=notes,
            evidence_attachments=evidence_attachments,
        )
        self.db.add(investigation)

        # Update incident status if action implies state transition
        if action_type in ["hr_review_requested", "note_added"] and incident.status == "open":
            incident.status = "under_investigation"
        elif action_type == "corrective_action_recorded":
            incident.status = "action_required"
            incident.corrective_action = notes
        elif action_type == "resolved_with_evidence":
            incident.status = "resolved"
            incident.resolved_at = datetime.now(timezone.utc)
            incident.resolution_notes = notes

        # Add audit log
        audit = AuditLog(
            user_id=investigator.id,
            organization_id=incident.organization_id,
            event_type="FAIRNESS_INVESTIGATION",
            action="FAIRNESS_INVESTIGATION_ACTION",
            resource_type="fairness_incident",
            resource_id=str(incident.id),
            details={
                "action_type": action_type,
                "notes": notes[:200],
                "incident_id": incident.incident_id,
            },
        )
        self.db.add(audit)

        await self.db.commit()
        await self.db.refresh(investigation)
        return investigation

    async def update_status(
        self,
        incident_id: uuid.UUID,
        status: str,
        user: User,
        assigned_to_id: uuid.UUID | None = None,
        resolution_notes: str | None = None,
        corrective_action: str | None = None,
    ) -> FairnessIncident:
        """Updates incident status and resolution details."""
        stmt = select(FairnessIncident).where(FairnessIncident.id == incident_id)
        res = await self.db.execute(stmt)
        incident = res.scalar_one_or_none()
        if not incident:
            raise ValueError(f"Incident {incident_id} not found")

        incident.status = status
        if assigned_to_id is not None:
            incident.assigned_to_id = assigned_to_id
        if resolution_notes is not None:
            incident.resolution_notes = resolution_notes
        if corrective_action is not None:
            incident.corrective_action = corrective_action
        if status in ["resolved", "closed"] and not incident.resolved_at:
            incident.resolved_at = datetime.now(timezone.utc)

        await self.db.commit()
        await self.db.refresh(incident)
        return incident
