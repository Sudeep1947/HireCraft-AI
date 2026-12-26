"""
Patch app/api/v1/candidates.py:
1. Add UpdateParsedResumeDataRequest to resume_schemas import
2. Add PUT /resume/{resume_id}/parsed endpoint after the GET handler
"""
import re

candidates_path = "app/api/v1/candidates.py"

with open(candidates_path, "r", encoding="utf-8") as f:
    src = f.read()

# 1. Add UpdateParsedResumeDataRequest to the resume_schemas import block
old_import = (
    "from app.domain.resume_schemas import (\r\n"
    "    ParsedDataResponse,\r\n"
    "    ResumeAnalysisResponse,\r\n"
    "    ResumeDetailResponse,\r\n"
    "    ResumeResponse,\r\n"
    "    ResumeSetPrimary,\r\n"
    "    ResumeUploadResponse,\r\n"
    ")"
)
new_import = (
    "from app.domain.resume_schemas import (\r\n"
    "    ParsedDataResponse,\r\n"
    "    ResumeAnalysisResponse,\r\n"
    "    ResumeDetailResponse,\r\n"
    "    ResumeResponse,\r\n"
    "    ResumeSetPrimary,\r\n"
    "    ResumeUploadResponse,\r\n"
    "    UpdateParsedResumeDataRequest,\r\n"
    ")"
)

if "UpdateParsedResumeDataRequest" in src:
    print("UpdateParsedResumeDataRequest already imported – skipping import patch")
else:
    if old_import in src:
        src = src.replace(old_import, new_import)
        print("Patched resume_schemas import")
    else:
        print("ERROR: could not find old import block – manual fix needed")

# 2. Insert PUT endpoint after the GET /resume/{resume_id}/parsed handler
old_handler_end = (
    "@router.get(\"/resume/{resume_id}/parsed\", response_model=dict)\r\n"
    "async def get_parsed_resume_data(\r\n"
    "    resume_id: uuid.UUID,\r\n"
    "    service: ResumeService = Depends(_get_resume_service),\r\n"
    "    current_user: User = Depends(require_role(\"candidate\")),\r\n"
    "):\r\n"
    "    data = await service.get_parsed_data(resume_id, current_user.id)\r\n"
    "    if not data:\r\n"
    "        raise HTTPException(status_code=404, detail=\"Parsed data not found\")\r\n"
    "    return data\r\n"
)
new_handler_block = (
    old_handler_end +
    "\r\n"
    "\r\n"
    "@router.put(\"/resume/{resume_id}/parsed\", response_model=dict)\r\n"
    "async def update_parsed_resume_data(\r\n"
    "    resume_id: uuid.UUID,\r\n"
    "    body: UpdateParsedResumeDataRequest,\r\n"
    "    service: ResumeService = Depends(_get_resume_service),\r\n"
    "    current_user: User = Depends(require_role(\"candidate\")),\r\n"
    "    db: AsyncSession = Depends(get_db),\r\n"
    "):\r\n"
    "    \"\"\"Allow a candidate to correct their extracted resume data.\r\n"
    "\r\n"
    "    Accepts partial updates (any subset of fields). Skills are re-normalised\r\n"
    "    via SkillMatcher and transferable skill relationships are recomputed.\r\n"
    "    The updated data is persisted back to the parsed_json column.\r\n"
    "    \"\"\"\r\n"
    "    data = await service.update_parsed_data(resume_id, current_user.id, body.model_dump(exclude_none=True))\r\n"
    "    if not data:\r\n"
    "        raise HTTPException(status_code=404, detail=\"Resume or parsed data not found\")\r\n"
    "    await db.commit()\r\n"
    "    return data\r\n"
)

if "@router.put(\"/resume/{resume_id}/parsed\"" in src:
    print("PUT /resume/{resume_id}/parsed endpoint already exists – skipping")
else:
    if old_handler_end in src:
        src = src.replace(old_handler_end, new_handler_block)
        print("Added PUT /resume/{resume_id}/parsed endpoint")
    else:
        print("ERROR: could not locate GET parsed handler – manual fix needed")

with open(candidates_path, "w", encoding="utf-8") as f:
    f.write(src)

print("Done patching candidates.py")
