import json
import os
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import JSON, Boolean, DateTime, Integer, String, Text, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

HERE = Path(__file__).parent
load_dotenv(HERE.parent / ".env")


def _engine():
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        url = f"sqlite:///{(HERE.parent / 'portfolio.db').as_posix()}"
    if url.startswith("sqlite"):
        return create_engine(url, connect_args={"check_same_thread": False})
    # Hosts hand out postgres:// or postgresql:// addresses; SQLAlchemy needs the driver named.
    url = "postgresql+psycopg://" + url.split("://", 1)[1]
    return create_engine(url, pool_pre_ping=True, connect_args={"prepare_threshold": None})


engine = _engine()
Session = sessionmaker(engine, expire_on_commit=False)


def now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Project(Base):
    __tablename__ = "projects"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    kind: Mapped[str] = mapped_column(String(20), default="project")
    title: Mapped[str] = mapped_column(String(200))
    context: Mapped[str] = mapped_column(String(300), default="")
    summary: Mapped[str] = mapped_column(Text, default="")
    points: Mapped[list] = mapped_column(JSON, default=list)
    stack: Mapped[list] = mapped_column(JSON, default=list)
    figure: Mapped[dict | None] = mapped_column(JSON, default=None)
    position: Mapped[int] = mapped_column(Integer, default=0)
    hidden: Mapped[bool] = mapped_column(Boolean, default=False)


class Message(Base):
    __tablename__ = "messages"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254))
    text: Mapped[str] = mapped_column(Text)
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class AdminSession(Base):
    __tablename__ = "admin_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    expires: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Setting(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[str] = mapped_column(Text)


@contextmanager
def session():
    with Session.begin() as s:
        yield s


def init_db() -> None:
    """Creates the tables and fills in projects.json the first time, so later edits to the text are kept.

    Figures cannot be edited on the admin page, so they always follow projects.json, matched by title.
    """
    Base.metadata.create_all(engine)
    seed = json.loads((HERE / "projects.json").read_text(encoding="utf-8"))
    with session() as s:
        if s.get(Setting, "seeded"):
            figures = {item["title"]: item["figure"] for item in seed}
            for p in s.scalars(select(Project)):
                if p.title in figures:
                    p.figure = figures[p.title]
            return
        for i, item in enumerate(seed):
            s.add(Project(position=i, **item))
        s.add(Setting(key="seeded", value="1"))
