"""Centralized, secure file storage resolver and response helper across all HireCraft AI roles.

Handles path traversal protection, cross-machine absolute path recovery,
RFC 5987 Content-Disposition encoding, and correct MIME type detection.
"""

from __future__ import annotations

import logging
import os
import urllib.parse
from pathlib import Path
from typing import Optional

from fastapi import HTTPException
from fastapi.responses import FileResponse, Response

logger = logging.getLogger(__name__)

# Base storage directories relative to repo root or backend/
BACKEND_DIR = Path(__file__).resolve().parent.parent.parent.parent
REPO_ROOT = BACKEND_DIR.parent if BACKEND_DIR.name == "backend" else BACKEND_DIR

RESUME_SEARCH_DIRS = [
    Path(os.getenv("RESUME_UPLOAD_DIR", "uploads/resumes")),
    REPO_ROOT / "uploads" / "resumes",
    REPO_ROOT / "backend" / "uploads" / "resumes",
    BACKEND_DIR / "uploads" / "resumes",
]

DOCUMENT_SEARCH_DIRS = [
    Path(os.getenv("DOCUMENTS_UPLOAD_DIR", "uploads/documents")),
    REPO_ROOT / "uploads" / "documents",
    REPO_ROOT / "backend" / "uploads" / "documents",
    BACKEND_DIR / "uploads" / "documents",
]

MIME_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".doc": "application/msword",
    ".txt": "text/plain",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".csv": "text/csv",
}


def resolve_existing_file(
    stored_path_str: Optional[str],
    category: str = "resume",
    fallback_filename: Optional[str] = None,
) -> Path:
    """Safely resolve a stored file path to an existing file on the current filesystem.

    Handles absolute paths stored on different machines (e.g. C:\\Users\\USER\\...)
    by falling back to search in standard project upload directories by filename.
    Prevents path traversal attacks.
    """
    filename = None
    if stored_path_str:
        # Check if stored path exists directly
        try:
            direct_path = Path(stored_path_str).resolve()
            if direct_path.is_file():
                return direct_path
            filename = direct_path.name
        except Exception:
            filename = Path(stored_path_str).name

    if not filename and fallback_filename:
        filename = fallback_filename

    if not filename:
        raise HTTPException(status_code=404, detail="File path not specified or empty")

    # Path traversal protection
    clean_filename = Path(filename).name
    if ".." in clean_filename or "/" in clean_filename or "\\" in clean_filename:
        raise HTTPException(status_code=400, detail="Invalid file name")

    search_dirs = RESUME_SEARCH_DIRS if category == "resume" else DOCUMENT_SEARCH_DIRS

    for sdir in search_dirs:
        try:
            candidate = (sdir / clean_filename).resolve()
            if candidate.is_file():
                return candidate
        except Exception as e:
            logger.debug(f"Error checking directory {sdir}: {e}")

    # Check root recursively for emergency recovery if filename matches uuid pattern
    try:
        for base in [REPO_ROOT / "backend" / "uploads", REPO_ROOT / "uploads"]:
            if base.exists():
                for root, _, files in os.walk(base):
                    if clean_filename in files:
                        found = Path(root) / clean_filename
                        if found.is_file():
                            return found
    except Exception as e:
        logger.warning(f"Recursive storage search failed: {e}")

    raise HTTPException(
        status_code=404,
        detail=f"Requested {category} file '{clean_filename}' was not found in storage.",
    )


def create_file_response(
    file_path: Path,
    download_filename: str,
    media_type: Optional[str] = None,
    inline: bool = False,
) -> FileResponse:
    """Build a robust FileResponse with RFC 5987 compliant Content-Disposition headers.

    Supports spaces and special characters in filenames, and allows inline viewing
    (previewing in browser) or forced download (attachment).
    """
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="File not found on storage server")

    ext = file_path.suffix.lower()
    content_type = media_type or MIME_TYPES.get(ext, "application/octet-stream")

    # Clean filename
    clean_name = download_filename.strip().replace('"', "")
    if not clean_name.lower().endswith(ext):
        clean_name = f"{clean_name}{ext}"

    disposition_type = "inline" if inline else "attachment"

    # RFC 5987 encoded header for international characters and spaces
    quoted_name = urllib.parse.quote(clean_name, safe="")
    content_disposition = f'{disposition_type}; filename="{clean_name}"; filename*=utf-8\'\'{quoted_name}'

    headers = {
        "Content-Disposition": content_disposition,
        "Access-Control-Expose-Headers": "Content-Disposition",
        "Cache-Control": "private, max-age=3600",
    }

    return FileResponse(
        path=str(file_path),
        media_type=content_type,
        headers=headers,
    )
