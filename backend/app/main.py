import hmac
import logging
import os
import time
from collections import deque
from urllib.parse import unquote

import anthropic
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import ValidationError

from app import accounts, catalog, consumption, db, purchases
from app.label import Label, UnreadableLabel, read_label

MAX_BYTES = 5 * 1024 * 1024
MAX_PER_HOUR = 30

log = logging.getLogger("food-advisor")
app = FastAPI(title="food-advisor")
# Sin base de datos la app sigue comparando; solo no hay cuentas.
if db.engine is not None:
    for module in (accounts, catalog, purchases, consumption):
        app.include_router(module.router)

# shortcut: límite global en memoria; con varios usuarios o procesos, usar uno por persona.
recent: deque[float] = deque()


def enabled() -> bool:
    # Sin código de acceso cualquiera podría gastar la cuenta de la API.
    return bool(os.getenv("ANTHROPIC_API_KEY") and os.getenv("ACCESS_CODE"))


@app.get("/api/health")
def health() -> dict[str, bool]:
    return {"ok": True, "labelReading": enabled(), "accounts": db.engine is not None}


@app.post("/api/v1/label")
async def label(request: Request, x_access_code: str = Header("")) -> Label:
    if not enabled():
        raise HTTPException(503, "label reading not configured")
    if not hmac.compare_digest(unquote(x_access_code).encode(), os.environ["ACCESS_CODE"].encode()):
        raise HTTPException(401, "wrong access code")

    image = bytearray()
    async for chunk in request.stream():
        image += chunk
        if len(image) > MAX_BYTES:
            raise HTTPException(413, "image too large")
    if not image.startswith(b"\xff\xd8\xff"):
        raise HTTPException(415, "expected a JPEG image")

    now = time.monotonic()
    while recent and now - recent[0] > 3600:
        recent.popleft()
    if len(recent) >= MAX_PER_HOUR:
        raise HTTPException(429, "too many requests")
    recent.append(now)

    try:
        return await run_in_threadpool(read_label, bytes(image))
    except (UnreadableLabel, ValidationError) as error:
        log.warning("unreadable label: %s", error)
        raise HTTPException(422, "could not read the label") from error
    except anthropic.RateLimitError as error:
        raise HTTPException(429, "AI rate limit") from error
    except anthropic.APIError as error:
        log.error("AI request failed: %s", error)
        raise HTTPException(502, "AI request failed") from error
