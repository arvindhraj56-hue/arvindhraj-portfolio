import os
import tempfile
from pathlib import Path

# A throwaway database, chosen before the app is imported.
os.environ["DATABASE_URL"] = "sqlite:///" + (Path(tempfile.mkdtemp()) / "test.db").as_posix()

import pytest
from fastapi.testclient import TestClient

from app import auth, main

APP = {"x-portfolio": "1"}
PASSWORD = "only-for-these-tests"


@pytest.fixture
def client():
    main.contact_limit.clear()
    main.login_limit.clear()
    with TestClient(main.app) as c:
        yield c


@pytest.fixture
def admin(client):
    auth.set_password(PASSWORD)
    assert client.post("/api/login", json={"password": PASSWORD}, headers=APP).status_code == 200
    client.headers.update(APP)
    return client


def test_projects_are_seeded_once(client):
    first = client.get("/api/projects").json()
    assert len(first) == 6 and first[0]["figure"]["type"] == "bars"
    main.init_db()
    assert len(client.get("/api/projects").json()) == 6


def test_admin_needs_sign_in(client):
    for path in ("messages", "projects"):
        assert client.get(f"/api/admin/{path}").status_code == 401
    assert client.post("/api/login", json={"password": "wrong"}, headers=APP).status_code == 401
    assert client.post("/api/login", json={"password": "wrong"}).status_code == 403


def test_message_reaches_inbox(admin):
    body = {"name": "Test", "email": "t@example.com", "text": "Hello"}
    assert admin.post("/api/contact", json=body).status_code == 201
    assert admin.post("/api/contact", json={**body, "website": "spam"}).status_code == 201
    inbox = admin.get("/api/admin/messages").json()
    assert [m["text"] for m in inbox] == ["Hello"]
    admin.put(f"/api/admin/messages/{inbox[0]['id']}", json={"read": True})
    assert admin.get("/api/admin/messages").json()[0]["read"]
    admin.delete(f"/api/admin/messages/{inbox[0]['id']}")
    assert admin.get("/api/admin/messages").json() == []


def test_bad_and_repeated_messages_are_refused(client):
    good = {"name": "A", "email": "a@example.com", "text": "x"}
    assert client.post("/api/contact", json={**good, "email": "nope"}).status_code == 422
    main.contact_limit.clear()
    codes = [client.post("/api/contact", json=good).status_code for _ in range(6)]
    assert codes == [201] * 5 + [429]


def test_editing_projects(admin):
    new = admin.post("/api/admin/projects", json={"title": "New"}).json()
    ids = [p["id"] for p in admin.get("/api/admin/projects").json()]
    assert admin.put("/api/admin/projects/order", json={"ids": [new["id"], *ids[:-1]]}).status_code == 200
    assert admin.get("/api/projects").json()[0]["title"] == "New"
    admin.put(f"/api/admin/projects/{new['id']}", json={"title": "New", "hidden": True})
    assert len(admin.get("/api/projects").json()) == 6
    admin.delete(f"/api/admin/projects/{new['id']}")
    # Saving text must not drop the figure.
    first = admin.get("/api/admin/projects").json()[0]
    saved = admin.put(f"/api/admin/projects/{first['id']}", json=first).json()
    assert saved["figure"] == first["figure"]


def test_sign_out_ends_the_session(admin):
    admin.post("/api/logout")
    assert admin.get("/api/admin/messages").status_code == 401
