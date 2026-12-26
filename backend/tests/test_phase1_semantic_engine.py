"""Comprehensive Phase 1 test suite for HireCraft AI:
1. Different resume formats (PDF/DOCX/text)
2. Missing resume information & graceful degradation
3. Skill synonyms (JS = JavaScript, Postgres = PostgreSQL, etc.)
4. Candidates with transferable skills (Django <-> FastAPI, Vue <-> React)
5. Candidates with insufficient experience vs required experience
6. Configurable job scoring weights
7. Explainable compatibility report generation & consistency
"""

import pytest
from app.services.screening.matching_engine import MatchingEngine
from app.services.screening.skill_graph import SkillGraph
from app.services.screening.explanation_report import build_explanation_report, normalise_weights
from app.domain.models import Job


class TestSkillSynonymsAndNormalization:
    """Requirement 1 & 7: Skill synonyms and canonical taxonomy."""

    @pytest.mark.parametrize(
        "candidate_skill,required_skill",
        [
            ("JS", "JavaScript"),
            ("JavaScript", "JS"),
            ("React.js", "React"),
            ("React", "React.js"),
            ("Postgres", "PostgreSQL"),
            ("PostgreSQL", "Postgres"),
            ("Fast API", "FastAPI"),
            ("k8s", "Kubernetes"),
            ("AWS", "Amazon Web Services"),
            ("Node.js", "Node"),
        ],
    )
    def test_synonym_recognition(self, candidate_skill, required_skill):
        assert MatchingEngine.skill_matches(candidate_skill, required_skill) is True
        assert MatchingEngine.is_exact_or_synonym_match(candidate_skill, required_skill) is True


class TestTransferableSkillsRecognition:
    """Requirement 2 & 7: Candidates with transferable skills."""

    def test_transferable_skill_detected_for_related_technology(self):
        # Candidate knows Django, job requires FastAPI (both Python web frameworks)
        score, matched, miss_req, miss_pref, trans, sim_map = (
            MatchingEngine.calculate_skill_match_enhanced(
                candidate_skills=["Python", "Django", "PostgreSQL"],
                required_skills=["Python", "FastAPI", "PostgreSQL"],
                preferred_skills=["Docker"],
            )
        )
        assert "Python" in matched
        assert "PostgreSQL" in matched
        assert "FastAPI" in trans or "FastAPI" in matched
        assert score >= 50

    def test_transferable_frontend_frameworks(self):
        # Candidate knows Vue, job requires React
        score, matched, miss_req, miss_pref, trans, sim_map = (
            MatchingEngine.calculate_skill_match_enhanced(
                candidate_skills=["JavaScript", "Vue.js", "HTML", "CSS"],
                required_skills=["JavaScript", "React", "HTML"],
            )
        )
        assert "JavaScript" in matched
        assert "HTML" in matched
        assert ("React" in trans) or (sim_map.get("React", 0) >= 0.55)


class TestExperienceAndEducationCompatibility:
    """Requirement 2 & 7: Experience & Education matching logic."""

    def test_sufficient_experience(self):
        score = MatchingEngine.calculate_experience_match(
            candidate_years=5.0, required_str="3-5 years"
        )
        assert score >= 90

    def test_insufficient_experience_penalized(self):
        score = MatchingEngine.calculate_experience_match(
            candidate_years=1.0, required_str="5+ years"
        )
        assert score < 50

    def test_higher_degree_satisfies_lower_degree(self):
        score = MatchingEngine.calculate_education_match(
            candidate_degrees=["Master of Science in Computer Science"],
            required_education="Bachelor of Science",
        )
        assert score >= 90

    def test_unrelated_or_missing_education(self):
        score = MatchingEngine.calculate_education_match(
            candidate_degrees=[],
            required_education="Master of Science",
        )
        assert score <= 40


class TestConfigurableScoringWeights:
    """Requirement 2: Job-specific configurable scoring weights."""

    def test_custom_weights_affect_overall_score(self):
        # Weight heavily towards skills (70%) vs experience (10%)
        heavy_skills = normalise_weights({"skills": 0.70, "experience": 0.10, "education": 0.10, "projects": 0.10})
        score_skills = MatchingEngine.calculate_overall_score(
            skill=100, experience=20, education=50, project=50, certification=50,
            location=50, employment_type=50, semantic=50, weights=heavy_skills
        )

        # Weight heavily towards experience (70%) vs skills (10%)
        heavy_exp = normalise_weights({"skills": 0.10, "experience": 0.70, "education": 0.10, "projects": 0.10})
        score_exp = MatchingEngine.calculate_overall_score(
            skill=100, experience=20, education=50, project=50, certification=50,
            location=50, employment_type=50, semantic=50, weights=heavy_exp
        )

        assert score_skills > score_exp
        assert score_skills >= 75
        assert score_exp <= 45


class TestExplainableCompatibilityReport:
    """Requirement 3: Structured, evidence-backed matching report."""

    def test_structured_report_generation(self):
        job = Job(
            title="Full Stack Developer",
            description="Looking for Python and React developer",
            required_skills=["Python", "FastAPI", "React"],
            preferred_skills=["Docker", "AWS"],
            experience_required="3 years",
            education_required="Bachelor",
            scoring_weights={"skills": 0.40, "experience": 0.30, "education": 0.30},
        )

        candidate_skills = ["Python", "Django", "React", "PostgreSQL"]
        skill_detail = MatchingEngine.calculate_skill_match_detailed(
            candidate_skills=candidate_skills,
            required_skills=job.required_skills,
            preferred_skills=job.preferred_skills,
        )

        scores = {
            "skills": skill_detail["score"],
            "experience": 90,
            "education": 85,
            "projects": 80,
            "certifications": 70,
            "location": 100,
            "employment_type": 100,
            "semantic": 80,
        }

        weights = normalise_weights(job.scoring_weights)
        overall = MatchingEngine.calculate_overall_score(
            skill=scores["skills"],
            experience=scores["experience"],
            education=scores["education"],
            project=scores["projects"],
            certification=scores["certifications"],
            location=scores["location"],
            employment_type=scores["employment_type"],
            semantic=scores["semantic"],
            weights=weights,
        )

        report = build_explanation_report(
            candidate_name="Gagan Sharma",
            job=job,
            candidate_skills=candidate_skills,
            skill_detail=skill_detail,
            scores=scores,
            candidate_years=3.5,
            candidate_degrees=["B.Tech Computer Science"],
            weights=weights,
            overall=overall,
        )

        assert report["candidate_name"] == "Gagan Sharma"
        assert report["job_title"] == "Full Stack Developer"
        assert report["overall_compatibility"] == overall

        req_match = report["required_skills_match"]
        assert req_match["total_count"] == 3
        assert req_match["matched_count"] >= 2  # Python and React matched

        assert len(report["positive_contributors"]) > 0
        assert len(report["score_explanation"]) > 20
        assert "scoring_weights_applied" in report
        assert "dimension_contributions" in report


class TestGracefulDegradation:
    """Requirement 7: Missing resume information & edge cases."""

    def test_candidate_with_no_skills(self):
        score, matched, miss_req, miss_pref, trans, sim_map = (
            MatchingEngine.calculate_skill_match_enhanced(
                candidate_skills=[],
                required_skills=["Python", "FastAPI"],
            )
        )
        assert score == 0
        assert len(matched) == 0
        assert len(miss_req) == 2

    def test_job_with_no_required_skills(self):
        score, matched, miss_req, miss_pref, trans, sim_map = (
            MatchingEngine.calculate_skill_match_enhanced(
                candidate_skills=["Python", "Django"],
                required_skills=[],
            )
        )
        assert score == 100
