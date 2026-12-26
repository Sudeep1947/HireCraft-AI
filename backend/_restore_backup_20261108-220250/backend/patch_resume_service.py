import os

path = os.path.join(os.path.dirname(__file__), "app", "services", "candidate", "resume.py")
with open(path, "r", encoding="utf-8") as f:
    text = f.read()

old_get_parsed = """    async def get_parsed_data(
        self, resume_id: uuid.UUID, user_id: uuid.UUID
    ) -> dict | None:
        resume = await self.resume_repo.get_by_user(resume_id, user_id)
        if not resume:
            return None
        parsed = await self.parsed_data_repo.get_by_resume(resume_id)
        if not parsed:
            return None
        full_json = parsed.parsed_json or {}
        return {
            "resume_id": resume_id,
            "personal_info": parsed.personal_info,
            "education": parsed.education,
            "experience": parsed.experience,
            "skills": parsed.skills,
            "projects": parsed.projects,
            "certifications": parsed.certifications,
            "languages": parsed.languages,
            "summary": full_json.get("summary"),
            "resume_profile": full_json.get("resume_profile"),
        }"""

new_get_parsed = """    async def get_parsed_data(
        self, resume_id: uuid.UUID, user_id: uuid.UUID
    ) -> dict | None:
        resume = await self.resume_repo.get_by_user(resume_id, user_id)
        if not resume:
            return None
        parsed = await self.parsed_data_repo.get_by_resume(resume_id)
        if not parsed:
            return None
        full_json = parsed.parsed_json or {}
        skills_list = parsed.skills or []
        tech_skills = full_json.get("technical_skills")
        if tech_skills is None:
            tech_skills = [s for s in skills_list if isinstance(s, dict) and (s.get("category") or "").lower() != "soft_skills"]
        soft_skills = full_json.get("soft_skills")
        if soft_skills is None:
            soft_skills = [s for s in skills_list if isinstance(s, dict) and (s.get("category") or "").lower() == "soft_skills"]
        transferable = full_json.get("transferable_skills") or {}

        return {
            "resume_id": resume_id,
            "personal_info": parsed.personal_info,
            "education": parsed.education,
            "experience": parsed.experience,
            "skills": skills_list,
            "technical_skills": tech_skills,
            "soft_skills": soft_skills,
            "transferable_skills": transferable,
            "projects": parsed.projects,
            "certifications": parsed.certifications,
            "languages": parsed.languages,
            "summary": full_json.get("summary"),
            "resume_profile": full_json.get("resume_profile"),
        }

    async def update_parsed_data(
        self, resume_id: uuid.UUID, user_id: uuid.UUID, update_data: dict
    ) -> dict | None:
        resume = await self.resume_repo.get_by_user(resume_id, user_id)
        if not resume:
            return None
        parsed = await self.parsed_data_repo.get_by_resume(resume_id)
        if not parsed:
            return None

        full_json = parsed.parsed_json or {}

        if "personal_info" in update_data and update_data["personal_info"] is not None:
            parsed.personal_info = update_data["personal_info"]
            full_json["personal_info"] = update_data["personal_info"]

        if "education" in update_data and update_data["education"] is not None:
            parsed.education = update_data["education"]
            full_json["education"] = update_data["education"]

        if "experience" in update_data and update_data["experience"] is not None:
            parsed.experience = update_data["experience"]
            full_json["experience"] = update_data["experience"]

        if "skills" in update_data and update_data["skills"] is not None:
            raw_skills = update_data["skills"]
            normalized_skills = []
            for sk in raw_skills:
                if isinstance(sk, str):
                    from app.services.candidate.resume_parser.skill_matcher import SkillMatcher
                    normalized_skills.append({
                        "name": sk.lower(),
                        "display_name": sk,
                        "matched_on": sk,
                        "category": SkillMatcher._get_category(sk.lower()),
                        "friendly_category": "Other",
                    })
                elif isinstance(sk, dict):
                    normalized_skills.append(sk)
            parsed.skills = normalized_skills
            full_json["skills"] = normalized_skills

        if "technical_skills" in update_data and update_data["technical_skills"] is not None:
            full_json["technical_skills"] = update_data["technical_skills"]

        if "soft_skills" in update_data and update_data["soft_skills"] is not None:
            full_json["soft_skills"] = update_data["soft_skills"]

        if "projects" in update_data and update_data["projects"] is not None:
            parsed.projects = update_data["projects"]
            full_json["projects"] = update_data["projects"]

        if "certifications" in update_data and update_data["certifications"] is not None:
            parsed.certifications = update_data["certifications"]
            full_json["certifications"] = update_data["certifications"]

        if "languages" in update_data and update_data["languages"] is not None:
            parsed.languages = update_data["languages"]
            full_json["languages"] = update_data["languages"]

        if "summary" in update_data and update_data["summary"] is not None:
            full_json["summary"] = update_data["summary"]

        from app.services.screening.skill_graph import SkillGraph
        transferable = {}
        for s in (parsed.skills or []):
            sk_name = s.get("name") if isinstance(s, dict) else str(s)
            disp = s.get("display_name", sk_name) if isinstance(s, dict) else sk_name
            rel = SkillGraph.get_related_skills(sk_name)
            if rel:
                transferable[disp] = rel[:5]
        full_json["transferable_skills"] = transferable

        parsed.parsed_json = full_json
        self.session.add(parsed)

        try:
            analysis = ResumeAnalysisEngine.analyze(full_json, resume.file_type)
            await self.analysis_repo.upsert_analysis(resume_id=resume.id, **analysis)
        except Exception as exc:
            logger.warning("Re-analysis failed after parsed data correction: %s", exc)

        await self.session.flush()
        return await self.get_parsed_data(resume_id, user_id)"""

text = text.replace(old_get_parsed, new_get_parsed)
with open(path, "w", encoding="utf-8") as f:
    f.write(text)
print("Updated resume.py")
