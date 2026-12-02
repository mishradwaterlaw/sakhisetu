"""FastAPI application entrypoint."""

from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from app.config import get_settings
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api import auth, buyer, conversations, leader, member, webhooks
from app.database import Base, SessionLocal, engine, get_db
from app.seed import demo_order, seed_demo_data


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure tables + buyer view exist in local/dev environments
    Base.metadata.create_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(text("DROP VIEW IF EXISTS buyer_order_summary_v"))
        conn.execute(
            text(
                """
                CREATE VIEW buyer_order_summary_v AS
                SELECT
                    o.id AS order_id,
                    o.order_code,
                    o.shg_id,
                    s.name AS shg_name,
                    o.buyer_party_id,
                    o.status,
                    o.quantity,
                    o.due_date,
                    o.agreed_price_per_unit_inr,
                    o.rubric_disagreement_risk,
                    o.created_at,
                    o.updated_at,
                    COALESCE((SELECT COUNT(*) FROM tasks t WHERE t.order_id = o.id), 0) AS total_tasks,
                    COALESCE((SELECT COUNT(*) FROM tasks t WHERE t.order_id = o.id AND t.status = 'COMPLETED'), 0) AS completed_tasks,
                    COALESCE((SELECT SUM(q.units_checked) FROM qc_checks q WHERE q.order_id = o.id AND q.outcome = 'PASS'), 0) AS group_qc_passed_units,
                    COALESCE((SELECT SUM(q.units_checked) FROM qc_checks q WHERE q.order_id = o.id AND q.outcome IN ('FLAG', 'ESCALATE')), 0) AS group_qc_flagged_units
                FROM orders o
                JOIN shgs s ON s.id = o.shg_id
                """
            )
        )
    db = SessionLocal()
    try:
        if get_settings().demo_enabled:
            seed_demo_data(db)
    finally:
        db.close()
    yield


app = FastAPI(title="SakhiSetu API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[get_settings().web_origin] if get_settings().web_origin else [],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def browser_requests(request: Request, call_next):
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        origin = request.headers.get("origin")
        expected = auth.browser_origin(request)
        if request.url.path.startswith("/api/buyer/") or request.url.path == "/api/bootstrap":
            # The buyer portal is served by a separate same-origin proxy.
            if request.headers.get("sec-fetch-site") == "same-origin":
                expected = origin
        if ((origin and origin != expected) or
                request.headers.get("sec-fetch-site") == "cross-site"):
            return JSONResponse({"detail": "Untrusted origin"}, status_code=403)
    response = await call_next(request)
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


app.include_router(auth.router)
app.include_router(webhooks.router)
app.include_router(leader.router)
app.include_router(conversations.router)
app.include_router(member.router)
app.include_router(buyer.router)


@app.get("/health")
def health():
    return {"status": "ok", "service": "sakhisetu-backend"}


@app.post("/api/bootstrap")
def bootstrap(db: Session = Depends(get_db)):
    sample = demo_order(db) if get_settings().demo_enabled else None
    if not sample:
        raise HTTPException(404, "Demo unavailable")
    return {"buyer_party_id": sample.buyer_party_id}
