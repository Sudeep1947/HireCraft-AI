from typing import Any
from pydantic import BaseModel, Field


class SearchResultItem(BaseModel):
    id: str
    title: str
    subtitle: str | None = None
    category: str
    url: str
    metadata: dict[str, Any] = Field(default_factory=dict)


class GlobalSearchResponse(BaseModel):
    query: str
    total_results: int
    categories: list[str]
    results: dict[str, list[SearchResultItem]]
