# SiteLens5 Backend Manual

Manual for the HTML link analysis API built with Flask + Google Gemini.
It sends received HTML to Gemini for analysis and extracts URLs that appear to be "landing pages", "product/service pages", or "FAQ pages" from the links contained within.

---

## 1. Structure

```
backend/
├── app.py              # Flask application (endpoint definitions)
├── gemini_client.py    # Gemini invocation and prompt
├── schemas.py          # Pydantic models (request/response)
├── requirements.txt    # Dependencies
├── .env                # Environment variables (not committed)
└── docs/
    └── manual.md       # This file
```

### Libraries Used

| Library | Purpose |
| --- | --- |
| `flask` (>=3.1.0) | HTTP server / routing |
| `pydantic` (>=2.9.0) | Request/response validation and Gemini structured output schema |
| `google-genai` (>=1.33.0) | Google Gemini official Python SDK |
| `python-dotenv` (>=1.0.1) | Load environment variables from `.env` file |

---

## 2. Setup

### 2.1 Prerequisites

- Python 3.10 or higher
- A Gemini API key issued from Google AI Studio

### 2.2 Creating a Virtual Environment and Installing Dependencies

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

### 2.3 Setting Environment Variables

Contents of `.env`:

```
GEMINI_API_KEY=your-actual-api-key
```

The `.env` file is included in `.gitignore` and will not be committed to the repository.

---

## 3. Starting the Server

```bash
source .venv/bin/activate  # Enter the virtual environment
flask run
```

By default, it listens on `http://0.0.0.0:5000`.
Press `Ctrl + C` to stop.

---

## 4. API Specification

### Endpoint

```
POST /api/analyze
```

### Request

- **Headers**
  - `Content-Type: application/json`
- **Body (JSON)**

| Field | Type | Required | Description |
| --- | --- | --- | --- |
| `page_content` | string | Yes | HTML string to analyse (minimum 1 character) |

Example:

```json
{
  "page_content": "<!doctype html><html>...</html>"
}
```

### Response

#### 200 OK

```json
{
  "landing_pages": ["https://example.com/", "https://example.com/home"],
  "products_and_services": ["https://example.com/products"],
  "FAQ_pages": ["https://example.com/faq"]
}
```

| Field | Type | Description |
| --- | --- | --- |
| `landing_pages` | string[] | URLs considered to be landing pages (top/home pages) |
| `products_and_services` | string[] | URLs considered to be product/service pages |
| `FAQ_pages` | string[] | URLs considered to be FAQ / help pages |

Categories with no matching links return an empty array `[]`.

#### 400 Bad Request

Returned when the request body is invalid (e.g. `page_content` is missing or empty).

```json
{
  "error": "invalid_request",
  "details": [ ... Pydantic error details ... ]
}
```

#### 500 Internal Server Error

Unexpected errors, such as a failure when calling the Gemini API.

```json
{
  "error": "internal_error",
  "message": "Error message"
}
```

---

## 5. Testing

### Example call with curl

```bash
curl -X POST http://localhost:5000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "page_content": "<html><body><a href=\"https://example.com/\">Home</a><a href=\"https://example.com/products\">Products</a><a href=\"https://example.com/faq\">FAQ</a></body></html>"
  }'
```

Expected response (example):

```json
{
  "landing_pages": ["https://example.com/"],
  "products_and_services": ["https://example.com/products"],
  "FAQ_pages": ["https://example.com/faq"]
}
```

### Example call from Python

```python
import requests

html = "<html><body><a href='https://example.com/'>Home</a></body></html>"
resp = requests.post(
    "http://localhost:5000/api/analyze",
    json={"page_content": html},
    timeout=60,
)
print(resp.json())
```

---

## 6. How It Works

1. **Receiving the request** (`app.py`)
   Flask receives `POST /api/analyze` and validates the payload with `AnalyzeRequest`.

2. **Calling Gemini** (`gemini_client.py`)
   Invokes `client.models.generate_content()` from the `google-genai` SDK.
   - Model: `gemini-3.1-pro-preview`
   - Specifies `response_mime_type="application/json"` and `response_schema=AnalyzeResponse` to enforce **Structured Output**. This ensures Gemini always returns JSON conforming to the specified schema.

3. **Formatting the response**
   The JSON returned by Gemini is parsed into the `AnalyzeResponse` Pydantic model and sent to the client via `jsonify`.

### Prompt

Defined in the `PROMPT` constant in `gemini_client.py`. The HTML body is passed separately from the prompt in the form `contents=[PROMPT, html]`.

---

## 7. Troubleshooting

| Symptom | Cause / Resolution |
| --- | --- |
| `google.auth ...` error on startup | `GEMINI_API_KEY` is not set in `.env`. Check your `.env` file |
| 500 error with `NOT_FOUND` / `model not found` | The model ID `gemini-3.1-pro-preview` is not available for your account. Change `MODEL_ID` in `gemini_client.py` to a currently available ID (e.g. `gemini-2.5-pro`) |
| 400 error `invalid_request` | The request JSON is missing `page_content` or it is an empty string. Check the required fields |
| All response arrays are empty | The HTML contains no links matching the categories, or Gemini determined there were none. Check the HTML content |
| CORS error (when calling directly from a browser) | This API does not enable CORS. If required, add `flask-cors` and enable it with `CORS(app)` |

---

## 8. Changing Configuration

### Changing the model

`backend/gemini_client.py`:

```python
MODEL_ID = "gemini-3.1-pro-preview"   # ← Change this
```

### Changing the prompt

Edit the `PROMPT` constant in `backend/gemini_client.py`.
The response key names (`landing_pages` / `products_and_services` / `FAQ_pages`) are linked to `AnalyzeResponse` in `schemas.py`, so if you change the key names, you must update both files accordingly.
