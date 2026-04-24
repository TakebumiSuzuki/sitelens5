"""Google OAuth 2.0 Authorization Code Flow + self-issued JWT.

All endpoints live under /api/auth. The flow is:
  1. Frontend calls /api/auth/google/url -> we build the Google consent URL and
     return a signed, stateless `state` that encodes a PKCE code_verifier.
  2. Frontend runs chrome.identity.launchWebAuthFlow, grabs (code, state) from
     the redirect, and POSTs them to /api/auth/google/callback.
  3. We verify state, exchange the code at Google's token endpoint (using our
     client_secret, server-side), fetch userinfo, then issue our own JWT.
  4. /api/auth/verify is a protected liveness probe the popup hits in the
     background after trusting a cached JWT client-side.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import time
from datetime import timedelta
from urllib.parse import urlencode

import requests
from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required
from pydantic import ValidationError

from schemas import AuthCallbackRequest

# Google OAuth / OIDC endpoints. Hardcoded on purpose — we deliberately avoid a
# discovery-document abstraction here so the wire protocol is visible in code.
GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
GOOGLE_USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"

OAUTH_SCOPE = "openid email profile"
STATE_TTL_SECONDS = 600  # 10 minutes


auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


# ---------------------------------------------------------------------------
# base64url helpers
# ---------------------------------------------------------------------------

def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(s: str) -> bytes:
    padding = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode(s + padding)


# ---------------------------------------------------------------------------
# PKCE (S256)
# ---------------------------------------------------------------------------

def _make_pkce_pair() -> tuple[str, str]:
    """Return (code_verifier, code_challenge). S256 method."""
    verifier = _b64url(secrets.token_bytes(64))
    challenge = _b64url(hashlib.sha256(verifier.encode("ascii")).digest())
    return verifier, challenge


# ---------------------------------------------------------------------------
# Stateless HMAC-signed `state` parameter
#
# We don't want to persist OAuth state in memory/DB, so the state itself carries
# everything we need (timestamp, nonce, PKCE verifier) protected by an HMAC.
# Format: <payload_b64url>.<sig_b64url>
# payload_b64url = b64url(ts|nonce|code_verifier)
# ---------------------------------------------------------------------------

def _state_secret() -> bytes:
    secret = os.environ.get("OAUTH_STATE_SECRET")
    if not secret:
        raise RuntimeError("OAUTH_STATE_SECRET is not configured")
    return secret.encode("utf-8")


def _build_state(code_verifier: str) -> str:
    ts = str(int(time.time()))
    nonce = _b64url(secrets.token_bytes(16))
    payload = f"{ts}|{nonce}|{code_verifier}".encode("utf-8")
    payload_b64 = _b64url(payload)
    sig = hmac.new(_state_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url(sig)}"


def _verify_state(state: str) -> str:
    """Validate signature + freshness. Return the embedded code_verifier."""
    try:
        payload_b64, sig_b64 = state.split(".", 1)
    except ValueError:
        raise ValueError("malformed state")

    expected = hmac.new(_state_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    given = _b64url_decode(sig_b64)
    if not hmac.compare_digest(expected, given):
        raise ValueError("state signature mismatch")

    try:
        ts_str, _nonce, code_verifier = _b64url_decode(payload_b64).decode("utf-8").split("|", 2)
        ts = int(ts_str)
    except (ValueError, UnicodeDecodeError):
        raise ValueError("malformed state payload")

    if abs(time.time() - ts) > STATE_TTL_SECONDS:
        raise ValueError("state expired")

    return code_verifier


# ---------------------------------------------------------------------------
# Google calls
# ---------------------------------------------------------------------------

def _exchange_code_for_tokens(code: str, code_verifier: str) -> dict:
    resp = requests.post(
        GOOGLE_TOKEN_URL,
        data={
            "code": code,
            "client_id": os.environ["GOOGLE_CLIENT_ID"],
            "client_secret": os.environ["GOOGLE_CLIENT_SECRET"],
            "redirect_uri": os.environ["OAUTH_REDIRECT_URI"],
            "grant_type": "authorization_code",
            "code_verifier": code_verifier,
        },
        timeout=10,
    )
    resp.raise_for_status()
    return resp.json()


def _fetch_userinfo(access_token: str) -> dict:
    resp = requests.get(
        GOOGLE_USERINFO_URL,
        headers={"Authorization": f"Bearer {access_token}"},
        timeout=10,
    )
    resp.raise_for_status()
    return resp.json()


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@auth_bp.post("/google/url")
def google_url():
    """Build the Google consent URL with a fresh PKCE pair + signed state."""
    verifier, challenge = _make_pkce_pair()
    state = _build_state(verifier)

    params = {
        "client_id": os.environ["GOOGLE_CLIENT_ID"],
        "redirect_uri": os.environ["OAUTH_REDIRECT_URI"],
        "response_type": "code",
        "scope": OAUTH_SCOPE,
        "state": state,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "access_type": "online",
        "prompt": "select_account",
    }
    auth_url = f"{GOOGLE_AUTH_URL}?{urlencode(params)}"
    return jsonify({"auth_url": auth_url}), 200


@auth_bp.post("/google/callback")
def google_callback():
    """Exchange the authorization code for a Google token, then issue our JWT."""
    try:
        payload = AuthCallbackRequest.model_validate(request.get_json(silent=True) or {})
    except ValidationError as e:
        return jsonify({"error": "invalid_request", "details": e.errors()}), 400

    try:
        code_verifier = _verify_state(payload.state)
    except ValueError as e:
        return jsonify({"error": "invalid_state", "message": str(e)}), 400

    try:
        tokens = _exchange_code_for_tokens(payload.code, code_verifier)
    except requests.HTTPError as e:
        return (
            jsonify({"error": "token_exchange_failed", "message": e.response.text}),
            400,
        )

    access_token = tokens.get("access_token")
    if not access_token:
        return jsonify({"error": "token_exchange_failed", "message": "no access_token"}), 400

    userinfo = _fetch_userinfo(access_token)
    sub = userinfo.get("sub")
    email = userinfo.get("email")
    name = userinfo.get("name")
    if not sub or not email:
        return jsonify({"error": "userinfo_incomplete"}), 400

    # TODO: persist or upsert user record (sub, email, name) here once the user
    # model is defined. For now the identity lives only in the JWT.

    jwt_token = create_access_token(
        identity=sub,
        additional_claims={"email": email, "name": name},
        expires_delta=timedelta(days=7),
    )
    return jsonify({"jwt": jwt_token}), 200


@auth_bp.get("/verify")
@jwt_required()
def verify():
    """Phase A background check. Returns 200 iff the JWT is still honored."""
    # TODO: check jti against a revocation list here once blocklist is added.
    return jsonify({"ok": True, "sub": get_jwt_identity()}), 200
