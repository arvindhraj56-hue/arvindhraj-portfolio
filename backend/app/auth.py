"""One admin, signed in with a password. Sessions live in the database, so signing out really ends them."""
import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque
from datetime import timedelta, timezone

from fastapi import HTTPException, Request
from sqlalchemy import delete

from .db import AdminSession, Setting, now, session

COOKIE = "arvindhraj_admin"
LIFETIME = timedelta(hours=12)
MIN_PASSWORD = 12
SCRYPT = {"n": 2**15, "r": 8, "p": 1, "maxmem": 64 * 1024 * 1024}


def _hash(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, **SCRYPT)


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def set_password(password: str) -> None:
    if len(password) < MIN_PASSWORD:
        raise ValueError(f"Use at least {MIN_PASSWORD} characters")
    salt = secrets.token_bytes(16)
    with session() as s:
        s.merge(Setting(key="password", value=f"{salt.hex()}:{_hash(password, salt).hex()}"))
        s.execute(delete(AdminSession))


def check_password(password: str) -> bool:
    with session() as s:
        stored = s.get(Setting, "password")
    if not stored:
        return False
    salt, expected = (bytes.fromhex(part) for part in stored.value.split(":"))
    return hmac.compare_digest(_hash(password, salt), expected)


def open_session() -> str:
    token = secrets.token_urlsafe(32)
    with session() as s:
        s.execute(delete(AdminSession).where(AdminSession.expires < now()))
        s.add(AdminSession(token_hash=_digest(token), expires=now() + LIFETIME))
    return token


def close_session(token: str | None) -> None:
    if token:
        with session() as s:
            s.execute(delete(AdminSession).where(AdminSession.token_hash == _digest(token)))


def require_app(request: Request) -> None:
    """Other websites cannot add this header, so they cannot make a signed-in browser change anything."""
    if request.headers.get("x-portfolio") != "1":
        raise HTTPException(403, "Request blocked")


def require_admin(request: Request) -> None:
    if request.method != "GET":
        require_app(request)
    token = request.cookies.get(COOKIE)
    if token:
        with session() as s:
            found = s.get(AdminSession, _digest(token))
        if found:
            expires = found.expires if found.expires.tzinfo else found.expires.replace(tzinfo=timezone.utc)
            if expires > now():
                return
    raise HTTPException(401, "Please sign in")


class Limit:
    """Allows `count` requests per visitor, and `total` from everyone together, in `seconds`.

    The total matters because a visitor behind a proxy can fake their address. Kept in memory: enough for one server.
    """

    def __init__(self, count: int, total: int, seconds: int):
        self.count, self.total, self.seconds = count, total, seconds
        self.hits: dict[str, deque] = defaultdict(deque)
        self.everyone: deque = deque()

    def clear(self) -> None:
        self.hits.clear()
        self.everyone.clear()

    def __call__(self, request: Request) -> None:
        start = time.monotonic() - self.seconds
        who = request.client.host if request.client else "?"
        for q in (self.hits[who], self.everyone):
            while q and q[0] < start:
                q.popleft()
        if len(self.hits) > 5000:
            for key in [k for k, q in self.hits.items() if k != who and (not q or q[-1] < start)]:
                del self.hits[key]
        if len(self.hits[who]) >= self.count or len(self.everyone) >= self.total:
            raise HTTPException(429, "Too many tries. Please wait a little and try again.")
        self.hits[who].append(start + self.seconds)
        self.everyone.append(start + self.seconds)
