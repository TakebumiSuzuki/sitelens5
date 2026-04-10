from google import genai
from google.genai import types

from schemas import AnalyzeResponse

MODEL_ID = "gemini-3.1-pro-preview"

PROMPT = """You are an expert in HTML analysis. Analyse the following HTML and extract URLs from the <a> tags that fall into the following three categories.

1. landing_pages: Links to landing pages (top pages, home pages, or pages that appear to be the main entry point of the site)
2. products_and_services: Links to pages for products or services offered by this company
3. FAQ_pages: Links to pages containing FAQs, frequently asked questions, or help content

If no links match a given category, return an empty array for that category. Return absolute URLs wherever possible. Do not include links that do not match any of the categories."""


_client = genai.Client()


def analyze_html(html: str) -> AnalyzeResponse:
    """Send the HTML to Gemini and return structured link categories."""
    response = _client.models.generate_content(
        model=MODEL_ID,
        contents=[PROMPT, html],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=AnalyzeResponse,
        ),
    )

    parsed = getattr(response, "parsed", None)
    if isinstance(parsed, AnalyzeResponse):
        return parsed
    return AnalyzeResponse.model_validate_json(response.text)
