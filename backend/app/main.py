from contextlib import asynccontextmanager
from datetime import timezone
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import func, select

from . import auth
from .db import Message, Project, init_db, session

DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="Arvindhraj R K", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


@app.middleware("http")
async def headers(request: Request, call_next):
    size = request.headers.get("content-length") or "0"
    if not size.isdigit() or int(size) > 100_000:
        return JSONResponse({"detail": "Too large"}, 413)
    response = await call_next(request)
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
        "base-uri 'none'; form-action 'self'; frame-ancestors 'none'; object-src 'none'"
    )
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    path = request.url.path
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    elif path.startswith("/assets/"):
        # Built files carry a hash in their name, so they never change.
        response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
    else:
        response.headers["Cache-Control"] = "no-cache"
    return response


def short(limit: int, least: int = 0):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=least, max_length=limit)]


class ProjectIn(BaseModel):
    """What the admin page can change. A project's figure comes from projects.json and is left as it is."""
    model_config = ConfigDict(from_attributes=True)
    kind: Literal["research", "project"] = "project"
    title: short(200, 1)
    context: short(300) = ""
    summary: short(4000) = ""
    points: list[short(400, 1)] = Field(default=[], max_length=8)
    stack: list[short(60, 1)] = Field(default=[], max_length=20)
    hidden: bool = False


class ProjectOut(ProjectIn):
    id: int
    figure: dict | None = None


class Order(BaseModel):
    ids: list[int] = Field(max_length=500)


class ContactIn(BaseModel):
    name: short(120, 1)
    email: Annotated[str, StringConstraints(strip_whitespace=True, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
    text: short(4000, 1)
    website: str = Field(default="", max_length=500)  # hidden on the page; only bots fill it in


class LoginIn(BaseModel):
    password: str = Field(max_length=200)


class ReadIn(BaseModel):
    read: bool


public = APIRouter(prefix="/api")
admin = APIRouter(prefix="/api/admin", dependencies=[Depends(auth.require_admin)])
login_limit, contact_limit = auth.Limit(8, 60, 900), auth.Limit(5, 60, 3600)


def listed(s, hidden: bool = False):
    query = select(Project).order_by(Project.position, Project.id)
    return s.scalars(query if hidden else query.where(Project.hidden.is_(False))).all()


def out(p: Project) -> dict:
    return ProjectOut.model_validate(p).model_dump()


@public.get("/projects")
def projects():
    with session() as s:
        return [out(p) for p in listed(s)]


@public.post("/contact", status_code=201, dependencies=[Depends(contact_limit)])
def contact(m: ContactIn):
    if not m.website:
        with session() as s:
            s.add(Message(name=m.name, email=m.email, text=m.text))
    return {"ok": True}


@public.post("/login", dependencies=[Depends(auth.require_app), Depends(login_limit)])
def login(body: LoginIn, request: Request, response: Response):
    if not auth.check_password(body.password):
        raise HTTPException(401, "That password is not right")
    response.set_cookie(
        auth.COOKIE, auth.open_session(), max_age=int(auth.LIFETIME.total_seconds()),
        httponly=True, samesite="strict", secure=request.url.scheme == "https",
    )
    return {"ok": True}


@public.post("/logout", dependencies=[Depends(auth.require_app)])
def logout(request: Request, response: Response):
    auth.close_session(request.cookies.get(auth.COOKIE))
    response.delete_cookie(auth.COOKIE)
    return {"ok": True}


def find(s, model, row_id: int):
    row = s.get(model, row_id)
    if row is None:
        raise HTTPException(404, "Not found. It may have been deleted.")
    return row


@admin.get("/projects")
def all_projects():
    with session() as s:
        return [out(p) for p in listed(s, hidden=True)]


@admin.post("/projects", status_code=201)
def add_project(body: ProjectIn):
    with session() as s:
        last = s.scalar(select(func.max(Project.position)))
        p = Project(position=0 if last is None else last + 1, **body.model_dump())
        s.add(p)
        s.flush()
        return out(p)


@admin.put("/projects/order")
def order_projects(body: Order):
    with session() as s:
        rows = {p.id: p for p in listed(s, hidden=True)}
        if sorted(body.ids) != sorted(rows):
            raise HTTPException(409, "The project list changed. Reload the page and try again.")
        for i, project_id in enumerate(body.ids):
            rows[project_id].position = i
    return {"ok": True}


@admin.put("/projects/{project_id}")
def edit_project(project_id: int, body: ProjectIn):
    with session() as s:
        p = find(s, Project, project_id)
        for key, value in body.model_dump().items():
            setattr(p, key, value)
        return out(p)


@admin.delete("/projects/{project_id}")
def delete_project(project_id: int):
    with session() as s:
        s.delete(find(s, Project, project_id))
    return {"ok": True}


@admin.get("/messages")
def messages():
    with session() as s:
        rows = s.scalars(select(Message).order_by(Message.id.desc()).limit(500)).all()
    return [
        {
            "id": m.id, "name": m.name, "email": m.email, "text": m.text, "read": m.read,
            "created": (m.created if m.created.tzinfo else m.created.replace(tzinfo=timezone.utc)).isoformat(),
        }
        for m in rows
    ]


@admin.put("/messages/{message_id}")
def mark_message(message_id: int, body: ReadIn):
    with session() as s:
        find(s, Message, message_id).read = body.read
    return {"ok": True}


@admin.delete("/messages/{message_id}")
def delete_message(message_id: int):
    with session() as s:
        s.delete(find(s, Message, message_id))
    return {"ok": True}


app.include_router(public)
app.include_router(admin)


@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "DELETE"], include_in_schema=False)
def no_such_api(rest: str):
    raise HTTPException(404, "Not found")


# The built website. During development Vite serves it instead.
if DIST.is_dir():
    @app.get("/admin", include_in_schema=False)
    def admin_page():
        return FileResponse(DIST / "index.html", headers={"X-Robots-Tag": "noindex"})

    app.mount("/", StaticFiles(directory=DIST, html=True))
