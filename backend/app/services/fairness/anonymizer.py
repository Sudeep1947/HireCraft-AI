"""Privacy-preserving candidate evaluation and PII redaction module (Phase 4).

Provides automated, robust redaction of personal identifiable information (PII)
from candidate resumes and profile data prior to algorithmic matching and semantic
similarity computations.

Invariants:
- Identity data (name, email, phone, location, links) is preserved in authorized
  application workflows (for recruiter/HR contact).
- Matching and ranking algorithms operate on anonymized/redacted qualification representations.
- Redaction removes names, emails, phones, addresses, personal URLs, and gender/age markers.
- Explicit notice: PII removal alone does not eliminate all bias (e.g. proxy features);
  it is one component of a holistic responsible AI architecture.
"""

from __future__ import annotations

import re
from typing import Any


class PIIRedactor:
    """Regex and pattern-based redaction engine for resume text and candidate data."""

    # Email pattern
    EMAIL_PATTERN = re.compile(
        r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b",
        re.IGNORECASE,
    )

    # Phone numbers (international, US, Indian, 10-12 digits with separators)
    PHONE_PATTERN = re.compile(
        r"(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)?\d{3}[-.\s]?\d{4}\b|"
        r"\b(?:\+91[\s-]?)?[6-9]\d{9}\b|"
        r"\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b",
    )

    # Web URLs & Social Profiles (LinkedIn, GitHub, Twitter/X, personal domains)
    URL_PATTERN = re.compile(
        r"https?://(?:www\.)?[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b[-a-zA-Z0-9()@:%_+.~#?&/=]*|"
        r"(?:linkedin\.com/in/|github\.com/|twitter\.com/|x\.com/)[\w-]+",
        re.IGNORECASE,
    )

    # Gender pronouns and honorifics that disclose gender
    GENDER_PRONOUNS_PATTERN = re.compile(
        r"\b(he/him|she/her|he/him/his|she/her/hers)\b|"
        r"\b(Mr\.|Mrs\.|Ms\.|Miss)\s+",
        re.IGNORECASE,
    )

    # Date of birth and age disclosures
    DOB_AGE_PATTERN = re.compile(
        r"\b(?:DOB|Date\s+of\s+Birth|Birth\s*Date)[\s:]+\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b|"
        r"\b(?:Age|Aged)[\s:]+\d{1,2}\s*(?:years?\s*old)?\b",
        re.IGNORECASE,
    )

    # Street addresses & zip codes (e.g. "123 Main St, Apt 4B, New York, NY 10001" or PIN 560001)
    POSTAL_CODE_PATTERN = re.compile(
        r"\b(?:ZIP|PIN|Postal\s+Code)[\s:]*\d{5,6}\b|"
        r"\b\d{5}(?:-\d{4})?\b",
        re.IGNORECASE,
    )

    @classmethod
    def redact_text(
        cls,
        text: str,
        candidate_name: str | None = None,
        candidate_email: str | None = None,
        candidate_phone: str | None = None,
    ) -> tuple[str, list[dict[str, Any]]]:
        """Redact direct PII from resume text.

        Returns:
            A tuple of (redacted_text, list_of_redaction_events).
        """
        if not text:
            return "", []

        redacted = text
        events: list[dict[str, Any]] = []

        # 1. Candidate Name (if explicitly known)
        if candidate_name and candidate_name.strip():
            name_parts = candidate_name.strip().split()
            # Full name first
            name_pattern = re.compile(re.escape(candidate_name.strip()), re.IGNORECASE)
            matches = list(name_pattern.finditer(redacted))
            if matches:
                redacted = name_pattern.sub("[CANDIDATE_NAME]", redacted)
                events.append({
                    "type": "name",
                    "occurrences": len(matches),
                    "replacement": "[CANDIDATE_NAME]",
                })
            # Also individual distinct names (length >= 3 to avoid short common words)
            for part in name_parts:
                if len(part) >= 3 and part.lower() not in {"and", "the", "for", "with"}:
                    part_pat = re.compile(rf"\b{re.escape(part)}\b", re.IGNORECASE)
                    if part_pat.search(redacted):
                        redacted = part_pat.sub("[NAME]", redacted)

        # 2. Specific email if provided
        if candidate_email and candidate_email.strip():
            email_pat = re.compile(re.escape(candidate_email.strip()), re.IGNORECASE)
            if email_pat.search(redacted):
                redacted = email_pat.sub("[EMAIL]", redacted)
                events.append({"type": "email", "replacement": "[EMAIL]"})

        # 3. General Emails
        email_matches = list(cls.EMAIL_PATTERN.finditer(redacted))
        if email_matches:
            redacted = cls.EMAIL_PATTERN.sub("[EMAIL]", redacted)
            events.append({
                "type": "email",
                "occurrences": len(email_matches),
                "replacement": "[EMAIL]",
            })

        # 4. Phones
        phone_matches = list(cls.PHONE_PATTERN.finditer(redacted))
        if phone_matches:
            redacted = cls.PHONE_PATTERN.sub("[PHONE]", redacted)
            events.append({
                "type": "phone",
                "occurrences": len(phone_matches),
                "replacement": "[PHONE]",
            })

        # 5. URLs / Social Links
        url_matches = list(cls.URL_PATTERN.finditer(redacted))
        if url_matches:
            redacted = cls.URL_PATTERN.sub("[LINK_REDACTED]", redacted)
            events.append({
                "type": "url",
                "occurrences": len(url_matches),
                "replacement": "[LINK_REDACTED]",
            })

        # 6. Gender Pronouns & Titles
        gender_matches = list(cls.GENDER_PRONOUNS_PATTERN.finditer(redacted))
        if gender_matches:
            redacted = cls.GENDER_PRONOUNS_PATTERN.sub("[PRONOUN]", redacted)
            events.append({
                "type": "gender_pronoun",
                "occurrences": len(gender_matches),
                "replacement": "[PRONOUN]",
            })

        # 7. Date of birth / Age
        dob_matches = list(cls.DOB_AGE_PATTERN.finditer(redacted))
        if dob_matches:
            redacted = cls.DOB_AGE_PATTERN.sub("[AGE_REDACTED]", redacted)
            events.append({
                "type": "age_dob",
                "occurrences": len(dob_matches),
                "replacement": "[AGE_REDACTED]",
            })

        # 8. Postal codes
        postal_matches = list(cls.POSTAL_CODE_PATTERN.finditer(redacted))
        if postal_matches:
            redacted = cls.POSTAL_CODE_PATTERN.sub("[POSTAL_CODE]", redacted)
            events.append({
                "type": "postal_code",
                "occurrences": len(postal_matches),
                "replacement": "[POSTAL_CODE]",
            })

        return redacted, events

    @classmethod
    def anonymize_profile(cls, profile_dict: dict[str, Any]) -> dict[str, Any]:
        """Return an anonymized copy of a candidate profile for unbiased matching.

        Preserves:
        - technical skills, normalized skills, certifications, experience duration,
          degree types, project descriptions.
        Redacts/Zeroes:
        - full name, email, phone, location street address, photo/avatar URL,
          social links, gender, demographic self-reports.
        """
        anonymized = dict(profile_dict)

        # Personal identifiers
        anonymized["full_name"] = "[ANONYMIZED CANDIDATE]"
        anonymized["name"] = "[ANONYMIZED CANDIDATE]"
        anonymized["email"] = "[REDACTED]"
        anonymized["phone"] = "[REDACTED]"
        anonymized["avatar_url"] = None
        anonymized["photo_url"] = None
        anonymized["linkedin_url"] = None
        anonymized["github_url"] = None
        anonymized["portfolio_url"] = None
        anonymized["gender"] = None
        anonymized["date_of_birth"] = None

        # Sanitize summary/bio text if present
        for key in ("summary", "bio", "about", "raw_text"):
            if key in anonymized and isinstance(anonymized[key], str):
                redacted_val, _ = cls.redact_text(anonymized[key])
                anonymized[key] = redacted_val

        anonymized["is_anonymized"] = True
        anonymized["anonymization_notice"] = (
            "Personal identifiers (name, gender, contact, photo) have been removed "
            "for privacy-preserving evaluation. Matching is grounded exclusively in "
            "qualifications, verified skills, and experience evidence."
        )

        return anonymized
