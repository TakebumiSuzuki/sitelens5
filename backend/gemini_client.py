from google import genai
from google.genai import types

from schemas import AnalyzeResponse

MODEL_ID = "gemini-pro-3.1-preview"

PROMPT = """あなたはHTML解析の専門家です。以下のHTMLを解析し、含まれる<a>タグのリンクの中から、次の3つのカテゴリに該当するURLを抽出してください。

1. landing_pages: ランディングページ（トップページ、ホームページ、サイトの入り口と思われるページ）へのリンク
2. products_and_services: この会社が提供しているサービスや商品のページへのリンク
3. FAQ_pages: FAQ、よくある質問、ヘルプなどが掲載されているページへのリンク

各カテゴリに該当するリンクがない場合は空の配列を返してください。URLは可能な限り絶対URLで返してください。該当しないリンクは含めないでください。"""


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
