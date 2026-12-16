"""Account and GitHub boundaries for the single-host web service."""

import hashlib
import re
import secrets
import sqlite3
import time
from contextlib import closing, contextmanager
from pathlib import Path
from urllib.parse import urlsplit

from cryptography.exceptions import InvalidKey
from cryptography.fernet import Fernet, InvalidToken
from cryptography.hazmat.primitives.kdf.argon2 import Argon2id
from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.github import GitHubClient, GitHubError
from app.service import ServiceError

COOKIE = "repopilot_session"
TTL = 7 * 86400


class HostConfig(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="repopilot_", env_file=".env", extra="ignore")
    origin: str
    encryption_key: SecretStr
    runs_per_user: int = Field(5, ge=1)


class Login(BaseModel):
    model_config = ConfigDict(extra="forbid")
    username: str = Field(pattern=r"^[a-zA-Z0-9_-]{3,40}$")
    password: SecretStr = Field(min_length=12, max_length=256)


class Connection(BaseModel):
    model_config = ConfigDict(extra="forbid")
    read: SecretStr = Field(min_length=1, max_length=512)
    write: SecretStr = Field(min_length=1, max_length=512)


def digest(value: str) -> bytes:
    return hashlib.sha256(value.encode()).digest()


class Accounts:
    def __init__(self, config: HostConfig, path: Path):
        self.path = path
        self.config = config
        self.cipher = Fernet(config.encryption_key.get_secret_value())
        origin = urlsplit(config.origin)
        self.secure = origin.scheme == "https"
        if (
            not origin.hostname
            or config.origin != f"{origin.scheme}://{origin.netloc}"
            or (
                not self.secure
                and not (origin.scheme == "http" and origin.hostname in ("localhost", "127.0.0.1"))
            )
        ):
            raise ValueError(
                "Set REPOPILOT_ORIGIN to the HTTPS site origin without a trailing slash"
            )

        self.origins = {config.origin}
        if not self.secure:
            # Only local HTTP previews can use both names, on the configured port.
            port = f":{origin.port}" if origin.port not in (None, 80) else ""
            self.origins = {f"http://{host}{port}" for host in ("localhost", "127.0.0.1")}

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.row_factory = sqlite3.Row
            yield db

    def current(self, request: Request):
        with self.connect() as db:
            return db.execute(
                "SELECT id,username,github_login FROM accounts JOIN sessions ON account_id=id "
                "WHERE digest=? AND expires>?",
                (digest(request.cookies.get(COOKIE, "")), time.time()),
            ).fetchone()

    def require(self, request: Request) -> int:
        user = self.current(request)
        if not user:
            raise HTTPException(401, "Sign in to continue.")
        return user["id"]

    def token(self, uid: int, *, write: bool = False) -> SecretStr:
        column = "write_secret" if write else "read_secret"
        with self.connect() as db:
            secret = db.execute(f"SELECT {column} FROM accounts WHERE id=?", (uid,)).fetchone()[0]
        if not secret:
            raise ServiceError("Connect GitHub first.")
        try:
            prefix, value = self.cipher.decrypt(secret).decode().rsplit(":", 1)
            if prefix != f"{uid}:{column}":
                raise InvalidToken
        except InvalidToken:
            raise ServiceError("Cannot decrypt GitHub credentials. Reconnect GitHub.") from None
        return SecretStr(value)

    def install(self, app: FastAPI, throttle):
        @app.middleware("http")
        async def protect(request: Request, call_next):
            if request.method not in {"GET", "HEAD", "OPTIONS"}:
                origin = request.headers.get("origin")
                if origin not in self.origins or (
                    not self.secure and origin != f"http://{request.headers.get('host')}"
                ):
                    return JSONResponse({"detail": "Unexpected site origin."}, 403)
            response = await call_next(request)
            response.headers["X-Frame-Options"] = "DENY"
            if not request.url.path.startswith("/ui/assets/"):
                response.headers["Cache-Control"] = "no-store"
            return response

        @app.exception_handler(RequestValidationError)
        async def invalid(request, exc):
            # FastAPI's default response includes the submitted values.
            return JSONResponse({"detail": "Check the required fields and their lengths."}, 422)

        @app.exception_handler(GitHubError)
        async def github_error(request, exc):
            return JSONResponse({"detail": str(exc)}, 400)

        @app.get("/account")
        def account(request: Request):
            user = self.current(request)
            return {"hosted": True, "user": dict(user) if user else None}

        @app.post("/account/signup")
        @app.post("/account/login")
        def authenticate(body: Login, request: Request, response: Response):
            throttle()
            username = body.username.lower()
            password = body.password.get_secret_value().encode()
            with self.connect() as db:
                if request.url.path.endswith("/signup"):
                    encoded = Argon2id(
                        salt=secrets.token_bytes(16),
                        length=32,
                        iterations=3,
                        lanes=1,
                        memory_cost=32768,
                    ).derive_phc_encoded(password)
                    try:
                        db.execute(
                            "INSERT INTO accounts(username,password_hash) VALUES (?,?)",
                            (username, encoded),
                        )
                    except sqlite3.IntegrityError:
                        raise HTTPException(409, "Username unavailable.") from None
                else:
                    row = db.execute(
                        "SELECT password_hash FROM accounts WHERE username=?", (username,)
                    ).fetchone()
                    try:
                        if not row:
                            raise InvalidKey
                        Argon2id.verify_phc_encoded(password, row[0])
                    except InvalidKey:
                        raise HTTPException(401, "Incorrect username or password.") from None
                user = db.execute(
                    "SELECT id,username,github_login FROM accounts WHERE username=?", (username,)
                ).fetchone()
                session = secrets.token_urlsafe(32)
                db.execute(
                    "DELETE FROM sessions WHERE expires<=? OR digest=?",
                    (time.time(), digest(request.cookies.get(COOKIE, ""))),
                )
                db.execute(
                    "INSERT INTO sessions VALUES (?,?,?)",
                    (digest(session), user["id"], int(time.time()) + TTL),
                )
            response.set_cookie(
                COOKIE, session, max_age=TTL, httponly=True, secure=self.secure, samesite="lax"
            )
            return dict(user)

        @app.post("/account/logout")
        def logout(request: Request, response: Response):
            with self.connect() as db:
                db.execute(
                    "DELETE FROM sessions WHERE digest=?",
                    (digest(request.cookies.get(COOKIE, "")),),
                )
            response.delete_cookie(COOKIE, secure=self.secure, httponly=True)
            return {"ok": True}

        @app.put("/account/github")
        async def connect_github(body: Connection, uid: int = Depends(self.require)):
            if body.read == body.write:
                raise ServiceError("Use separate read and write tokens.")
            for token in (body.read, body.write):
                if not re.fullmatch(r"[A-Za-z0-9_]+", token.get_secret_value()):
                    raise ServiceError("Check your GitHub tokens.")
            reader = GitHubClient(body.read)
            identity, login = await reader.identity()
            if (await GitHubClient(body.write).identity())[0] != identity:
                raise ServiceError("Use two tokens from the same GitHub account.")
            await reader.repositories(1)

            def seal(column, token):
                return self.cipher.encrypt(f"{uid}:{column}:{token.get_secret_value()}".encode())

            with self.connect() as db:
                db.execute(
                    "UPDATE accounts SET github_login=?,read_secret=?,write_secret=? WHERE id=?",
                    (login, seal("read_secret", body.read), seal("write_secret", body.write), uid),
                )
            return {"github_login": login}

        @app.delete("/account/github")
        def disconnect(uid: int = Depends(self.require)):
            with self.connect() as db:
                db.execute(
                    "UPDATE accounts SET github_login=NULL,read_secret=NULL,write_secret=NULL "
                    "WHERE id=?",
                    (uid,),
                )
            return {"github_login": None}

        @app.get("/github/repos")
        async def repos(page: int = Query(1, ge=1), uid: int = Depends(self.require)):
            return await GitHubClient(self.token(uid)).repositories(page)

        @app.get("/github/repos/{owner}/{repo}/issues")
        async def issues(
            owner: str, repo: str, page: int = Query(1, ge=1), uid: int = Depends(self.require)
        ):
            return await GitHubClient(self.token(uid)).issues(owner, repo, page)


def create_hosted_app():
    """Uvicorn factory. Explicitly separate from the local API-key server."""
    from app.api import create_app
    from app.paths import cache_dir
    from app.service import Deps, LocalSettings

    config = HostConfig()
    paths = LocalSettings(
        db_path=str(cache_dir() / "hosted.db"), github_write_token=None, repopilot_api_key=None
    )
    return create_app(Deps(paths=lambda: paths), hosted=config)
