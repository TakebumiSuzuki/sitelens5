from dotenv import load_dotenv

load_dotenv()

import os
from datetime import timedelta

from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from pydantic import ValidationError

from auth import auth_bp
from gemini_client import analyze_html
from schemas import AnalyzeRequest

app = Flask(__name__)

# JWT configuration. The secret must be set out-of-band via .env; we fail loud
# on startup if it is missing so we never silently fall back to a weak default.
_jwt_secret = os.environ.get("JWT_SECRET_KEY")
if not _jwt_secret:
    raise RuntimeError("JWT_SECRET_KEY is not configured")
app.config["JWT_SECRET_KEY"] = _jwt_secret
app.config["JWT_ACCESS_TOKEN_EXPIRES"] = timedelta(days=7)
JWTManager(app)

# Allow the Chrome extension origin. EXTENSION_ORIGIN looks like
# "chrome-extension://<id>" and must match the installed extension's ID.
_extension_origin = os.environ.get("EXTENSION_ORIGIN")
if _extension_origin:
    CORS(app, resources={r"/api/*": {"origins": _extension_origin}}, supports_credentials=False)

app.register_blueprint(auth_bp)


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
