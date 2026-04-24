from pydantic import BaseModel, Field


class AnalyzeRequest(BaseModel):
    page_content: str = Field(..., min_length=1)


class AnalyzeResponse(BaseModel):
    landing_pages: list[str]
    products_and_services: list[str]
    FAQ_pages: list[str]


class AuthCallbackRequest(BaseModel):
    code: str = Field(..., min_length=1)
    state: str = Field(..., min_length=1)
