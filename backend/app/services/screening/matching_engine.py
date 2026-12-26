from __future__ import annotations

import logging
import re
from typing import Any

from app.services.screening.skill_graph import SkillGraph

logger = logging.getLogger(__name__)

# ─── Sentence-Transformers Embedding Engine ────────────────────────────
# Lazy-loaded singleton for semantic similarity. Uses a small, fast model
# (all-MiniLM-L6-v2: 80MB, 384-dim) that runs on CPU in <10ms per pair.
# Falls back to Jaccard + SkillGraph when unavailable or on first import.


class _EmbeddingEngine:
    """Thread-safe lazy singleton for sentence-transformers embeddings."""

    _model = None
    _load_attempted = False
    _model_name: str | None = None

    @classmethod
    def _get_model(cls):
        if cls._load_attempted and cls._model is None:
            return None
        if cls._model is not None:
            return cls._model
        cls._load_attempted = True
        try:
            from app.core.config import get_settings
            cfg = get_settings()
            model_name = getattr(cfg, "embedding_model", None) or "BAAI/bge-small-en-v1.5"
            cls._model_name = model_name
            from sentence_transformers import SentenceTransformer
            cls._model = SentenceTransformer(model_name)
            logger.info(
                "Loaded sentence-transformers model from application settings: %s",
                model_name,
            )
            return cls._model
        except Exception as exc:
            logger.warning(
                "sentence-transformers unavailable, falling back to Jaccard+SkillGraph: %s",
                exc,
            )
            return None

    @classmethod
    def embed(cls, texts: list[str]):
        """Return embeddings for a list of texts, or None if model unavailable."""
        model = cls._get_model()
        if model is None:
            return None
        return model.encode(texts, convert_to_tensor=True)

    @classmethod
    def cosine_similarity(cls, emb_a, emb_b) -> float:
        """Compute cosine similarity between two embedding tensors."""
        if emb_a is None or emb_b is None:
            return 0.0
        import torch
        return float(torch.nn.functional.cosine_similarity(emb_a, emb_b, dim=0).item())

    @classmethod
    def batch_cosine(cls, emb_a, emb_b) -> list[float]:
        """Compute pairwise cosine similarity between two sets of embeddings."""
        if emb_a is None or emb_b is None:
            return []
        import torch
        return torch.nn.functional.cosine_similarity(emb_a, emb_b, dim=1).tolist()


class MatchingEngine:
    """Matching engine with sentence-transformers semantic similarity.

    Uses weighted scoring, embedding-based text similarity (sentence-transformers),
    fuzzy skill matching via the SkillGraph, and transferable skill detection
    to evaluate candidate-JD fit. Falls back to Jaccard + n-gram when the
    embedding model is unavailable.
    """

    SKILL_SYNONYMS: dict[str, list[str]] = SkillGraph.SYNONYMS

    # ─── Skill Matching ──────────────────────────────────────────────

    @staticmethod
    def normalize_skill(skill: str) -> str:
        return re.sub(r"[\s\-_]+", " ", skill.lower().strip())

    @classmethod
    def skill_matches(cls, candidate_skill: str, required_skill: str) -> bool:
        cs = cls.normalize_skill(candidate_skill)
        rs = cls.normalize_skill(required_skill)
        if cs == rs or rs in cs or cs in rs:
            return True
        synonyms = cls.SKILL_SYNONYMS.get(rs, [])
        for syn in synonyms:
            if cs == syn or syn in cs:
                return True
        if SkillGraph.are_synonyms(candidate_skill, required_skill):
            return True
        # NOTE: SkillGraph similarity is deliberately *not* treated as an exact
        # match here. Related-but-different skills (React vs Angular) are
        # transferable evidence, not direct matches, and must be reported
        # separately so the explanation can distinguish "has" from "can learn".
        return False

    @classmethod
    def is_exact_or_synonym_match(cls, candidate_skill: str, required_skill: str) -> bool:
        """True only for direct/synonym matches, not transferable neighbours."""
        cs = cls.normalize_skill(candidate_skill)
        rs = cls.normalize_skill(required_skill)
        if cs == rs or rs in cs or cs in rs:
            return True
        synonyms = cls.SKILL_SYNONYMS.get(rs, [])
        for syn in synonyms:
            if cs == syn or syn in cs:
                return True
        return SkillGraph.are_synonyms(candidate_skill, required_skill)

    @classmethod
    def calculate_skill_match(
        cls,
        candidate_skills: list[str],
        required_skills: list[str],
        preferred_skills: list[str] | None = None,
    ) -> tuple[int, list[str], list[str], list[str]]:
        """Returns (score 0-100, matched, missing_required, missing_preferred)."""
        if not required_skills and not preferred_skills:
            return 100, candidate_skills, [], []

        matched: list[str] = []
        missing_required: list[str] = []
        for req in required_skills:
            found = any(cls.skill_matches(cs, req) for cs in candidate_skills)
            if found:
                matched.append(req)
            else:
                missing_required.append(req)

        missing_preferred: list[str] = []
        if preferred_skills:
            for pref in preferred_skills:
                found = any(cls.skill_matches(cs, pref) for cs in candidate_skills)
                if found:
                    matched.append(pref)
                else:
                    missing_preferred.append(pref)

        req_weight = 0.8
        pref_weight = 0.2
        req_count = max(len(required_skills), 1)
        pref_count = max(len(preferred_skills or []), 1)
        req_score = (len(matched[:len(required_skills)]) / req_count) * 100 * req_weight
        pref_score = 0.0
        if preferred_skills:
            pref_matched = len(matched) - len(matched[:len(required_skills)])
            pref_score = (pref_matched / pref_count) * 100 * pref_weight
        score = int(min(req_score + pref_score, 100))
        return score, matched, missing_required, missing_preferred

    # ─── Experience Matching ─────────────────────────────────────────

    @staticmethod
    def parse_experience_years(experience_str: str | None) -> float:
        if not experience_str:
            return 0.0
        nums = re.findall(r"(\d+(?:\.\d+)?)", experience_str)
        if nums:
            return max(float(n) for n in nums)
        return 0.0

    @staticmethod
    def calculate_experience_match(
        candidate_years: float, required_str: str | None,
    ) -> int:
        if not required_str or required_str.strip() == "":
            return 80
        required_years = MatchingEngine.parse_experience_years(required_str)
        if required_years <= 0:
            return 80
        if candidate_years >= required_years:
            return 100
        ratio = candidate_years / required_years
        if ratio >= 0.8:
            return 85
        if ratio >= 0.5:
            return 60
        if ratio >= 0.3:
            return 40
        return 20

    # ─── Education Matching ──────────────────────────────────────────

    DEGREE_HIERARCHY: dict[str, int] = {
        "high school": 1,
        "diploma": 2,
        "associate": 3,
        "bachelor": 4,
        "b.tech": 4,
        "b.sc": 4,
        "b.e": 4,
        "be": 4,
        "bs": 4,
        "master": 5,
        "m.sc": 5,
        "m.tech": 5,
        "mca": 5,
        "mba": 5,
        "ma": 5,
        "me": 5,
        "phd": 6,
        "doctorate": 6,
        "doctoral": 6,
    }

    @classmethod
    def _degree_level(cls, degree_str: str) -> int:
        degree_lower = degree_str.lower()
        for key, level in cls.DEGREE_HIERARCHY.items():
            if key in degree_lower:
                return level
        return 3

    @classmethod
    def calculate_education_match(
        cls,
        candidate_degrees: list[str],
        required_education: str | None,
    ) -> int:
        if not required_education or required_education.strip() == "":
            return 80
        if not candidate_degrees:
            return 20
        required_level = cls._degree_level(required_education)
        candidate_max = max(cls._degree_level(d) for d in candidate_degrees)
        if candidate_max >= required_level:
            return 100
        diff = required_level - candidate_max
        if diff == 1:
            return 65
        return 30

    # ─── Project Matching ────────────────────────────────────────────

    @staticmethod
    def calculate_project_match(
        project_count: int, technologies_used: list[str], jd_skills: list[str],
    ) -> int:
        if project_count == 0:
            return 10
        score = min(project_count * 15, 60)
        if technologies_used and jd_skills:
            tech_overlap = sum(
                1 for t in technologies_used
                if any(MatchingEngine.skill_matches(t, s) for s in jd_skills)
            )
            score += min(int((tech_overlap / max(len(jd_skills), 1)) * 40), 40)
        return min(score, 100)

    # ─── Certification Matching ──────────────────────────────────────

    @staticmethod
    def calculate_certification_match(
        candidate_certs: list[str], jd_relevant_certs: list[str] | None,
    ) -> int:
        if not jd_relevant_certs:
            return 70
        if not candidate_certs:
            return 15
        matched = sum(
            1 for jc in candidate_certs
            if any(MatchingEngine.skill_matches(jc, r) for r in jd_relevant_certs)
        )
        return min(int((matched / max(len(jd_relevant_certs), 1)) * 100), 100)

    # ─── Location Matching ───────────────────────────────────────────

    @staticmethod
    def calculate_location_match(
        candidate_location: str | None, job_location: str,
    ) -> int:
        if not candidate_location:
            return 60
        job_lower = job_location.lower()
        cand_lower = candidate_location.lower()
        if "remote" in job_lower:
            return 100
        if cand_lower == job_lower:
            return 100
        cand_city = cand_lower.split(",")[0].strip()
        job_city = job_lower.split(",")[0].strip()
        if cand_city == job_city:
            return 100
        cand_country = cand_lower.split(",")[-1].strip()
        job_country = job_lower.split(",")[-1].strip()
        if cand_country == job_country:
            return 70
        return 30

    # ─── Employment Type Matching ────────────────────────────────────

    @staticmethod
    def calculate_employment_type_match(
        candidate_preference: str | None, job_type: str,
    ) -> int:
        if not candidate_preference:
            return 70
        if candidate_preference.lower() == job_type.lower():
            return 100
        return 40

    # ─── Semantic Text Similarity ────────────────────────────────────

    @staticmethod
    def _tokenize(text: str) -> list[str]:
        return [w for w in re.findall(r"\b[a-z0-9+#]+\b", text.lower()) if len(w) > 1]

    @classmethod
    def _redact_candidate_pii(cls, text: str) -> str:
        """Strip candidate names, emails, phones, pronouns, and locations before matching."""
        try:
            from app.services.fairness.anonymizer import PIIRedactor
            redacted, _ = PIIRedactor.redact_text(text)
            return redacted
        except Exception as exc:
            logger.warning("PIIRedactor unavailable or failed: %s. Applying fallback regex sanitization.", exc)
            # Deterministic regex sanitization fallback to avoid failing open
            sanitized = re.sub(r"[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+", "[REDACTED_EMAIL]", text)
            sanitized = re.sub(r"\b(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b", "[REDACTED_PHONE]", sanitized)
            return sanitized

    @classmethod
    def calculate_semantic_similarity(
        cls, text_a: str, text_b: str, anonymize_candidate: bool = True,
    ) -> int:
        """Calculate semantic similarity between two text blocks.

        Uses privacy-preserving PII redaction on candidate text, and blends
        sentence-transformers embeddings when available with Jaccard, n-gram,
        and SkillGraph features.
        """
        if anonymize_candidate and text_a:
            text_a = cls._redact_candidate_pii(text_a)

        if not text_a.strip() or not text_b.strip():
            return 0
        tokens_a = set(cls._tokenize(text_a))
        tokens_b = set(cls._tokenize(text_b))
        if not tokens_a or not tokens_b:
            return 0
        # --- Algorithmic features (always available) ---
        intersection = tokens_a & tokens_b
        union = tokens_a | tokens_b
        jaccard = len(intersection) / max(len(union), 1)
        bigrams_a = cls._bigrams(tokens_a)
        bigrams_b = cls._bigrams(tokens_b)
        bigram_inter = bigrams_a & bigrams_b
        bigram_union = bigrams_a | bigrams_b
        bigram_sim = len(bigram_inter) / max(len(bigram_union), 1)
        semantic_bonus = 0.0
        skills_a = SkillGraph.extract_skills_from_text(text_a)
        skills_b = SkillGraph.extract_skills_from_text(text_b)
        if skills_a and skills_b:
            matched_pairs = 0
            for sa in skills_a:
                for sb in skills_b:
                    sim = SkillGraph.similarity_score(sa, sb)
                    if sim >= 0.50:
                        matched_pairs += sim
            semantic_bonus = min(matched_pairs / max(len(skills_a), 1), 0.3)
        # --- Embedding similarity (when model available) ---
        emb_sim = _EmbeddingEngine.batch_cosine(
            _EmbeddingEngine.embed([text_a[:2000]]),
            _EmbeddingEngine.embed([text_b[:2000]]),
        )
        if emb_sim:
            embedding_score = emb_sim[0]
            # Blend: 40% embedding + 30% Jaccard + 20% bigram + 10% SkillGraph
            combined = (
                0.40 * embedding_score
                + 0.30 * jaccard
                + 0.20 * bigram_sim
                + 0.10 * semantic_bonus
            )
        else:
            # Fallback: no embedding model available
            combined = 0.50 * jaccard + 0.30 * bigram_sim + 0.20 * semantic_bonus
        return int(min(combined * 140, 100))

    @staticmethod
    def _bigrams(tokens: set[str]) -> set[tuple[str, str]]:
        token_list = sorted(tokens)
        return {(token_list[i], token_list[i + 1]) for i in range(len(token_list) - 1)}

    @classmethod
    def semantic_backend(cls) -> str:
        """Describe the semantic similarity implementation actually in use."""
        from app.core.config import get_settings
        cfg = get_settings()
        configured = getattr(cfg, "embedding_model", "BAAI/bge-small-en-v1.5")
        if _EmbeddingEngine._model is not None:
            return f"sentence-transformers embeddings ({_EmbeddingEngine._model_name or configured}) blended with lexical overlap and SkillGraph ontology"
        return "lexical overlap (Jaccard + bigrams) blended with SkillGraph ontology (deterministic rule-based fallback; embedding model not loaded)"

    # ─── Composite Score ─────────────────────────────────────────────

    @staticmethod
    def calculate_overall_score(
        skill: int,
        experience: int,
        education: int,
        project: int,
        certification: int,
        location: int,
        employment_type: int,
        semantic: int,
        weights: dict[str, float] | None = None,
    ) -> int:
        if weights is None:
            normalized = {
                "skills": 0.30,
                "experience": 0.20,
                "education": 0.15,
                "projects": 0.10,
                "certifications": 0.10,
                "location": 0.05,
                "employment_type": 0.05,
                "semantic": 0.05,
            }
        else:
            normalized = {
                key: max(float(weights.get(key, 0.0)), 0.0)
                for key in (
                    "skills", "experience", "education", "projects",
                    "certifications", "location", "employment_type", "semantic",
                )
            }
            total = sum(normalized.values())
            if total <= 0:
                return 0
            normalized = {k: v / total for k, v in normalized.items()}
        score = (
            skill * normalized["skills"]
            + experience * normalized["experience"]
            + education * normalized["education"]
            + project * normalized["projects"]
            + certification * normalized["certifications"]
            + location * normalized["location"]
            + employment_type * normalized["employment_type"]
            + semantic * normalized["semantic"]
        )
        return int(min(max(score, 0), 100))

    @staticmethod
    def score_contributions(
        scores: dict[str, int],
        weights: dict[str, float] | None = None,
    ) -> list[dict[str, Any]]:
        """Per-dimension contribution (score × normalised weight) for XAI."""
        if weights is None:
            weights = {
                "skills": 0.30, "experience": 0.20, "education": 0.15,
                "projects": 0.10, "certifications": 0.10, "location": 0.05,
                "employment_type": 0.05, "semantic": 0.05,
            }
        else:
            weights = {k: max(float(v), 0.0) for k, v in weights.items()}
            total = sum(weights.values())
            weights = (
                {k: v / total for k, v in weights.items()}
                if total > 0 else {}
            )
        labels = {
            "skills": "Skills",
            "experience": "Experience",
            "education": "Education",
            "projects": "Projects",
            "certifications": "Certifications",
            "location": "Location",
            "employment_type": "Employment type",
            "semantic": "Semantic resume similarity",
        }
        contributions = []
        for key, label in labels.items():
            weight = float(weights.get(key, 0.0))
            score = int(scores.get(key, 0) or 0)
            contributions.append({
                "dimension": key,
                "label": label,
                "score": score,
                "weight": round(weight, 4),
                "contribution": round(score * weight, 2),
            })
        contributions.sort(key=lambda item: item["contribution"], reverse=True)
        return contributions

    # ─── Strengths / Weaknesses / Recommendation ─────────────────────

    @staticmethod
    def identify_strengths(
        scores: dict[str, int],
        matched_skills: list[str],
        *,
        candidate_years: float | None = None,
        required_years: float | None = None,
        degrees: list[str] | None = None,
        required_education: str | None = None,
        certifications: list[str] | None = None,
        projects: list[Any] | None = None,
        matched_required: list[str] | None = None,
        matched_preferred: list[str] | None = None,
        transferable: list[Any] | None = None,
    ) -> list[str]:
        strengths: list[str] = []

        # 1. Technical Skills (Candidate-Specific)
        core_matched = [s for s in (matched_required or matched_skills or []) if str(s).strip()]
        if core_matched:
            top_tech = ", ".join(core_matched[:4])
            if scores.get("skill", 0) >= 80:
                strengths.append(f"Strong proficiency in core required technologies: {top_tech}")
            else:
                strengths.append(f"Demonstrated competency in key role skills: {top_tech}")
        elif scores.get("skill", 0) >= 80:
            strengths.append("Strong skill alignment with the job requirements")

        if matched_preferred:
            pref_tech = ", ".join([str(s) for s in matched_preferred[:3] if str(s).strip()])
            if pref_tech:
                strengths.append(f"Brings valuable secondary competencies: {pref_tech}")

        if transferable:
            strengths.append(f"Transferable capabilities bridging adjacent technical stacks ({len(transferable)} skill{'s' if len(transferable) > 1 else ''})")

        # 2. Experience Level (Candidate-Specific)
        if candidate_years is not None and required_years is not None and required_years > 0:
            if candidate_years >= required_years:
                strengths.append(f"{candidate_years:g} years of professional experience, fully meeting or exceeding role baseline ({required_years:g}+ years)")
            elif candidate_years >= required_years * 0.8:
                strengths.append(f"{candidate_years:g} years of relevant domain experience, closely matching the {required_years:g}+ years requirement")
            elif scores.get("experience", 0) >= 80:
                strengths.append(f"{candidate_years:g} years of relevant industry experience matching seniority expectations")
        elif candidate_years is not None and candidate_years > 0:
            strengths.append(f"{candidate_years:g} years of professional engineering experience")
        elif scores.get("experience", 0) >= 80:
            strengths.append("Experience level meets or exceeds requirements")

        # 3. Education (Candidate-Specific)
        clean_degrees = [str(d) for d in (degrees or []) if str(d).strip() and str(d).lower() != "none"]
        if clean_degrees:
            deg_summary = ", ".join(clean_degrees[:2])
            strengths.append(f"Academic credentials ({deg_summary}) satisfy educational prerequisites")
        elif scores.get("education", 0) >= 80:
            strengths.append("Education background is well-aligned")

        # 4. Project Portfolio (Candidate-Specific)
        clean_projects = [p for p in (projects or []) if p]
        if clean_projects:
            strengths.append(f"Practical delivery across {len(clean_projects)} technical portfolio project{'s' if len(clean_projects) > 1 else ''}")
        elif scores.get("project", 0) >= 70:
            strengths.append("Relevant project experience demonstrates practical skills")

        # 5. Certifications (Candidate-Specific)
        clean_certs = [str(c) for c in (certifications or []) if str(c).strip() and str(c).lower() != "none"]
        if clean_certs:
            cert_summary = ", ".join(clean_certs[:2])
            strengths.append(f"Verified industry credential{'s' if len(clean_certs) > 1 else ''}: {cert_summary}")
        elif scores.get("certification", 0) >= 70:
            strengths.append("Relevant certifications add credibility")

        # 6. Semantic alignment
        if scores.get("semantic", 0) >= 70:
            strengths.append("Resume content aligns closely with target job description")

        # Fallback if empty
        if not strengths:
            if core_matched:
                strengths.append(f"Demonstrated competency in: {', '.join(core_matched[:3])}")
            else:
                strengths.append("Some areas of the profile are relevant to this role")

        return strengths

    @staticmethod
    def identify_weaknesses(
        scores: dict[str, int],
        missing_required: list[str],
        missing_preferred: list[str],
        *,
        candidate_years: float | None = None,
        required_years: float | None = None,
        degrees: list[str] | None = None,
        required_education: str | None = None,
        certifications: list[str] | None = None,
        required_certifications: list[str] | None = None,
        transferable: list[Any] | None = None,
    ) -> list[str]:
        weaknesses: list[str] = []

        # 1. Missing Required Skills
        clean_missing_req = [str(s) for s in (missing_required or []) if str(s).strip()]
        if clean_missing_req:
            weaknesses.append(f"Missing required skills: {', '.join(clean_missing_req[:4])}")

        # 2. Transferable skills needing direct production mastery
        if transferable:
            trans_reqs = [
                str(t.get("required_skill") if isinstance(t, dict) else t).strip()
                for t in transferable
                if str(t.get("required_skill") if isinstance(t, dict) else t).strip()
            ]
            if trans_reqs:
                weaknesses.append(f"Needs direct hands-on experience in: {', '.join(trans_reqs[:3])}")

        # 3. Experience Gap
        if candidate_years is not None and required_years is not None and required_years > 0:
            if candidate_years < required_years:
                gap = round(required_years - candidate_years, 1)
                weaknesses.append(f"Experience deficit: {candidate_years:g} years on record vs {required_years:g}+ years required for this role ({gap:g} yr gap)")
        elif scores.get("experience", 0) < 50:
            weaknesses.append("Experience level is below job requirements")

        # 4. Missing Preferred Skills
        clean_missing_pref = [str(s) for s in (missing_preferred or []) if str(s).strip()]
        if clean_missing_pref:
            weaknesses.append(f"Missing preferred skills: {', '.join(clean_missing_pref[:3])}")

        # 4. Education Gap
        if required_education and not degrees and scores.get("education", 0) < 60:
            weaknesses.append(f"Formal education credentials not verified for {required_education} requirement")
        elif scores.get("education", 0) < 50:
            weaknesses.append("Education level does not meet job requirements")

        # 5. Certifications Gap
        if required_certifications:
            clean_certs_lower = [str(c).lower() for c in (certifications or [])]
            missing_certs = [c for c in required_certifications if str(c).lower() not in clean_certs_lower]
            if missing_certs:
                weaknesses.append(f"Lacks recommended role certifications: {', '.join(missing_certs[:2])}")
        elif (not certifications or len(certifications) == 0) and scores.get("certification", 0) < 40:
            weaknesses.append("No verified industry certifications on file for this technical domain")

        # 6. Overall skill / project depth
        if scores.get("skill", 0) < 50 and not clean_missing_req:
            weaknesses.append("Significant skill gaps detected")
        if scores.get("project", 0) < 30:
            weaknesses.append("Limited relevant project experience")

        if not weaknesses:
            weaknesses.append("Minor gaps in certain areas")

        return weaknesses

    @staticmethod
    def determine_recommendation(overall_score: int) -> str:
        if overall_score >= 80:
            return "strongly_recommend"
        if overall_score >= 65:
            return "recommend"
        if overall_score >= 45:
            return "consider"
        return "not_recommended"

    @staticmethod
    def determine_strength_level(overall_score: int) -> str:
        if overall_score >= 80:
            return "excellent"
        if overall_score >= 65:
            return "good"
        if overall_score >= 45:
            return "average"
        return "low"

    # ─── Enhanced Skill Matching with SkillGraph ──────────────────────

    @staticmethod
    def _embedding_similarity(
        candidate_skill: str,
        required_skill: str,
        emb_cache: dict[str, Any],
    ) -> float:
        cs_emb = emb_cache.get(candidate_skill.lower())
        req_emb = emb_cache.get(required_skill.lower())
        graph_similarity = SkillGraph.similarity_score(candidate_skill, required_skill)
        if cs_emb is not None and req_emb is not None:
            embedding_similarity = float(
                _EmbeddingEngine.cosine_similarity(cs_emb, req_emb)
            )
            return max(embedding_similarity, graph_similarity)
        return graph_similarity

    @classmethod
    def calculate_skill_match_detailed(
        cls,
        candidate_skills: list[str],
        required_skills: list[str],
        preferred_skills: list[str] | None = None,
        *,
        transferable_threshold: float = 0.55,
    ) -> dict[str, Any]:
        """Match skills and keep direct vs transferable evidence separate.

        Direct matches (exact names and known synonyms such as JS=JavaScript)
        satisfy a requirement. Transferable matches (React vs Angular, AWS vs
        GCP) earn partial credit but are never counted as the candidate having
        the requirement, so the explanation stays truthful.
        """
        required_skills = [str(s) for s in (required_skills or []) if str(s).strip()]
        preferred_skills = [str(s) for s in (preferred_skills or []) if str(s).strip()]
        candidate_skills = [str(s) for s in (candidate_skills or []) if str(s).strip()]

        if not required_skills and not preferred_skills:
            return {
                "score": 100,
                "matched_required": [],
                "missing_required": [],
                "matched_preferred": [],
                "missing_preferred": [],
                "transferable": [],
                "similarity_map": {},
                "matched_all": list(candidate_skills),
                "required_score": 100.0,
                "preferred_score": 100.0,
            }

        all_skills = list(dict.fromkeys(candidate_skills + required_skills + preferred_skills))
        emb_cache: dict[str, Any] = {}
        if all_skills:
            embeddings = _EmbeddingEngine.embed(all_skills)
            if embeddings is not None:
                for i, skill in enumerate(all_skills):
                    emb_cache[skill.lower()] = embeddings[i]

        matched_required: list[str] = []
        missing_required: list[str] = []
        transferable: list[dict[str, Any]] = []
        similarity_map: dict[str, float] = {}

        for req in required_skills:
            best_candidate = ""
            best_sim = 0.0
            exact = False
            for cs in candidate_skills:
                if cls.is_exact_or_synonym_match(cs, req):
                    exact = True
                    best_candidate = cs
                    best_sim = max(
                        SkillGraph.similarity_score(cs, req),
                        1.0 if cls.normalize_skill(cs) == cls.normalize_skill(req) else 0.95,
                    )
                    break
                sim = cls._embedding_similarity(cs, req, emb_cache)
                if sim > best_sim:
                    best_sim = sim
                    best_candidate = cs

            if exact:
                matched_required.append(req)
                similarity_map[req] = round(float(best_sim), 4)
            elif best_sim >= transferable_threshold and best_candidate:
                transferable.append({
                    "candidate_skill": best_candidate,
                    "required_skill": req,
                    "similarity": round(float(best_sim), 4),
                    "explanation": (
                        f"{best_candidate} is related to the required skill {req} "
                        f"(similarity {best_sim:.0%}); it provides partial, "
                        "transferable coverage rather than direct experience."
                    ),
                })
                similarity_map[req] = round(float(best_sim), 4)
            else:
                missing_required.append(req)

        matched_preferred: list[str] = []
        missing_preferred: list[str] = []
        for pref in preferred_skills:
            found = False
            for cs in candidate_skills:
                if cls.is_exact_or_synonym_match(cs, pref):
                    found = True
                    similarity_map[pref] = round(
                        max(SkillGraph.similarity_score(cs, pref), 0.95), 4,
                    )
                    break
            if found:
                matched_preferred.append(pref)
            else:
                missing_preferred.append(pref)

        req_weight = 0.75
        pref_weight = 0.15
        transfer_weight = 0.10
        req_count = max(len(required_skills), 1)
        pref_count = max(len(preferred_skills), 1)

        req_score = (len(matched_required) / req_count) * 100 * req_weight
        transfer_bonus = (len(transferable) / req_count) * 100 * transfer_weight
        pref_score = 0.0
        if preferred_skills:
            pref_score = (len(matched_preferred) / pref_count) * 100 * pref_weight

        matched_all = [*matched_required, *matched_preferred]
        score = int(min(req_score + pref_score + transfer_bonus, 100))
        return {
            "score": score,
            "matched_required": matched_required,
            "missing_required": missing_required,
            "matched_preferred": matched_preferred,
            "missing_preferred": missing_preferred,
            "transferable": transferable,
            "similarity_map": similarity_map,
            "matched_all": matched_all,
            "required_score": round(len(matched_required) / req_count * 100, 2),
            "preferred_score": round(len(matched_preferred) / max(len(preferred_skills), 1) * 100, 2) if preferred_skills else 100.0,
        }

    @classmethod
    def calculate_skill_match_enhanced(
        cls,
        candidate_skills: list[str],
        required_skills: list[str],
        preferred_skills: list[str] | None = None,
    ) -> tuple[int, list[str], list[str], list[str], list[str], dict[str, float]]:
        """Backward-compatible wrapper around :meth:`calculate_skill_match_detailed`.

        Returns (score, matched, missing_required, missing_preferred,
        transferable_required_names, similarity_map).
        """
        detail = cls.calculate_skill_match_detailed(
            candidate_skills, required_skills, preferred_skills,
        )
        transferable_names = [t["required_skill"] for t in detail["transferable"]]
        return (
            detail["score"],
            detail["matched_all"],
            detail["missing_required"],
            detail["missing_preferred"],
            transferable_names,
            detail["similarity_map"],
        )

    # ─── Hiring Confidence Score ──────────────────────────────────────

    @staticmethod
    def calculate_hiring_confidence(
        overall_score: int,
        matched_count: int,
        total_required: int,
        experience_score: int,
        education_score: int,
    ) -> int:
        """Calculate a confidence score (0-100) for the hiring recommendation."""
        if total_required == 0:
            skill_confidence = 80
        else:
            skill_confidence = (matched_count / total_required) * 100
        base_confidence = 0.40 * overall_score + 0.25 * skill_confidence + 0.20 * experience_score + 0.15 * education_score
        if overall_score >= 80:
            base_confidence = min(base_confidence + 5, 100)
        elif overall_score < 40:
            base_confidence = max(base_confidence - 5, 0)
        return int(min(max(base_confidence, 0), 100))

    # ─── AI Search Relevance ──────────────────────────────────────────

    @classmethod
    def calculate_search_relevance(
        cls,
        candidate_skills: list[str],
        query_skills: list[str],
        candidate_years: float,
        query_years: float | None,
        candidate_location: str | None,
        query_location: str | None,
    ) -> int:
        """Calculate how well a candidate matches a parsed search query."""
        if not query_skills:
            skill_score = 60
        else:
            matched = 0
            for qs in query_skills:
                if any(cls.skill_matches(cs, qs) for cs in candidate_skills):
                    matched += 1
                elif any(SkillGraph.similarity_score(cs, qs) >= 0.55 for cs in candidate_skills):
                    matched += 0.6
            skill_score = int(min((matched / max(len(query_skills), 1)) * 100, 100))

        if query_years and query_years > 0:
            if candidate_years >= query_years:
                exp_score = 100
            elif candidate_years >= query_years * 0.8:
                exp_score = 80
            elif candidate_years >= query_years * 0.5:
                exp_score = 50
            else:
                exp_score = 20
        else:
            exp_score = 70

        if query_location and candidate_location:
            loc_score = cls.calculate_location_match(candidate_location, query_location)
        else:
            loc_score = 70

        return int(0.50 * skill_score + 0.30 * exp_score + 0.20 * loc_score)
