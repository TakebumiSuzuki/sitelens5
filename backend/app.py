from dotenv import load_dotenv

load_dotenv()

from flask import Flask, jsonify, request
from pydantic import ValidationError

from gemini_client import analyze_html
from schemas import AnalyzeRequest

app = Flask(__name__)


@app.post("/api/analyze")
def analyze():
    try:
        payload = AnalyzeRequest.model_validate(request.get_json(silent=True) or {})
    except ValidationError as e:
        return jsonify({"error": "invalid_request", "details": e.errors()}), 400

    result = analyze_html(payload.page_content)
    return jsonify(result.model_dump()), 200


@app.errorhandler(Exception)
def handle_unexpected(e: Exception):
    app.logger.exception("unhandled error")
    return jsonify({"error": "internal_error", "message": str(e)}), 500


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
