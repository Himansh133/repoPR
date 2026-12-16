"""Hosted workflow uses real sessions, SQLite, a git checkout and isolated fake providers."""

import sqlite3

import pytest
from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

from app.api import create_app
from app.github import GitHubClient
from app.hosted import HostConfig
from app.workspace import Workspace
from tests.test_api import (
    AUTH,
    PR_URL,
    FakeWriter,
    env,  # noqa: F401
    make_deps,
    source,  # noqa: F401
    wait_done,
)

ORIGIN = "https://example.test"
LOGIN = {"username": "alice", "password": "long test passphrase"}
TOKENS = {"read": "github_pat_reader", "write": "github_pat_writer"}


def browser(app):
    return TestClient(app, base_url=ORIGIN, headers={"Origin": ORIGIN})


@pytest.fixture
def site():
    config = HostConfig(
        origin=ORIGIN, encryption_key=Fernet.generate_key().decode(), runs_per_user=1
    )
    deps = make_deps()
    return create_app(deps, hosted=config), deps


def test_account_boundaries(site, tmp_path):
    app, _ = site
    a = browser(app)
    assert a.get("/runs", headers=AUTH).status_code == 401
    assert (
        a.post(
            "/account/signup", json=LOGIN, headers={"origin": "https://elsewhere.test"}
        ).status_code
        == 403
    )
    bad = a.post("/account/signup", json={**LOGIN, "password": "sensitive"})
    assert bad.status_code == 422 and "sensitive" not in bad.text
    result = a.post("/account/signup", json=LOGIN)
    assert result.status_code == 200
    assert "HttpOnly" in result.headers["set-cookie"] and "Secure" in result.headers["set-cookie"]
    assert a.post("/account/signup", json=LOGIN).status_code == 409
    old = a.cookies["repopilot_session"]
    assert a.post("/account/logout").status_code == 200
    assert a.get("/account", headers={"cookie": f"repopilot_session={old}"}).json()["user"] is None
    assert a.post("/account/login", json={**LOGIN, "password": "wrong password"}).status_code == 401
    assert a.post("/account/login", json=LOGIN).status_code == 200
    assert a.get("/account").json()["user"]["username"] == "alice"
    assert LOGIN["password"].encode() not in (tmp_path / "api.db").read_bytes()


def test_hosted_flow(site, source, monkeypatch, tmp_path):  # noqa: F811
    app, deps = site
    a, b = browser(app), browser(app)
    a.post("/account/signup", json=LOGIN)
    b.post("/account/signup", json={**LOGIN, "username": "bob"})
    writes = []

    def writer(token):
        writes.append(token.get_secret_value())
        return FakeWriter()

    deps.writer = writer

    async def github(self, path, params=None):
        if path == "/user":
            return {"login": "octo", "id": 2 if self._token.get_secret_value() == "other" else 1}
        assert self._token.get_secret_value() == TOKENS["read"]
        if path == "/repos/octo/demo":
            return {"full_name": "octo/demo", "archived": False, "has_issues": True}
        if path == "/user/repos":
            return [{"full_name": "octo/demo", "archived": False, "has_issues": True}]
        if path == "/repos/octo/demo/issues":
            return [{"number": 7, "title": "Empty cart"}, {"pull_request": {}}]
        if path.endswith("/comments"):
            return []
        assert path == "/repos/octo/demo/issues/7"
        return {
            "number": 7,
            "title": "Empty cart",
            "state": "open",
            "html_url": "https://github.com/octo/demo/issues/7",
        }

    def clone(url, path, *, token):
        assert url == "https://github.com/octo/demo" and token == TOKENS["read"]
        return Workspace(source)

    monkeypatch.setattr(GitHubClient, "_get", github)
    monkeypatch.setattr(Workspace, "clone", clone)
    assert a.put("/account/github", json={**TOKENS, "write": "other"}).status_code == 400
    assert a.put("/account/github", json=TOKENS).json() == {"github_login": "octo"}
    assert b.get("/github/repos").status_code == 400
    assert a.get("/github/repos").json()["items"] == ["octo/demo"]
    assert a.get("/github/repos/octo/demo/issues").json()["items"] == [
        {"number": 7, "title": "Empty cart"}
    ]
    for value in TOKENS.values():
        assert value.encode() not in (tmp_path / "api.db").read_bytes()
        assert value not in a.get("/account").text
    run = {"repo": "octo/demo", "issue": 7}
    for extra in ({"repo": str(source)}, {"allow_unpriced": True}, {"issue_title": "override"}):
        assert a.post("/runs", json={**run, **extra}).status_code == 400
    r = a.post("/runs", json=run)
    assert r.status_code == 202, r.text
    rid = r.json()["id"]
    assert wait_done(a, rid)["status"] == "passed"
    assert len(a.get("/runs").json()["runs"]) == 1
    assert b.get("/runs").json()["runs"] == []
    path = f"/runs/{rid}"
    for suffix in ("", "/events", "/diff", "/tests", "/cost"):
        assert b.get(path + suffix).status_code == 404
    for suffix in ("/reject", "/approve", "/cancel"):
        assert b.post(path + suffix, json={"confirm": True}).status_code == 404
    assert a.post("/runs", json=run).status_code == 429
    assert a.post(path + "/approve", json={"confirm": False}).status_code == 400
    assert writes == []
    pr = a.post(path + "/approve", json={"confirm": True})
    assert pr.json()["pr_url"] == PR_URL, pr.text
    assert writes == [TOKENS["write"]]
    assert a.delete("/account/github").status_code == 200
    assert a.get("/github/repos").status_code == 400
    with sqlite3.connect(tmp_path / "api.db") as db:
        assert db.execute(
            "select read_secret, write_secret from accounts where username='alice'"
        ).fetchone() == (None, None)


@pytest.mark.parametrize("host", ["localhost", "127.0.0.1"])
def test_preview_accepts_same_origin_on_either_loopback_name(host):
    config = HostConfig(
        origin="http://127.0.0.1:8019", encryption_key=Fernet.generate_key().decode()
    )
    origin = f"http://{host}:8019"
    client = TestClient(create_app(make_deps(), hosted=config), base_url=origin)
    for other in ("http://localhost:8000", "http://external.test:8019", "null"):
        assert (
            client.post("/account/signup", json=LOGIN, headers={"Origin": other}).status_code == 403
        )
    response = client.post("/account/signup", json=LOGIN, headers={"Origin": origin})
    assert response.status_code == 200
    assert client.get("/account").json()["user"]["username"] == "alice"
