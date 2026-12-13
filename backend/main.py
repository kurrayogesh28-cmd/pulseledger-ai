import json
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session, joinedload

from database import Base, SessionLocal, engine, get_db
from gemini_service import (
    generate_campaign,
    generate_content,
    generate_followup,
    generate_score_rationale,
    get_ai_status,
)
from models import Campaign, ContentItem, FollowUp, Lead, LeadEvent, SocialPost
from scoring import EVENT_WEIGHTS, compute_hybrid_score
from seed import seed_if_empty

VALID_STAGES = ("New", "Qualified", "Proposal", "Won", "Lost")
VALID_TIERS = ("Hot", "Warm", "Cold")
VALID_EVENTS = tuple(EVENT_WEIGHTS.keys())
VALID_CHANNELS = ("Email", "WhatsApp", "LinkedIn")
VALID_PLANNER_CHANNELS = ("LinkedIn", "X", "Instagram", "YouTube Shorts")
VALID_POST_STATUSES = ("Draft", "Scheduled", "Published")
VALID_FOLLOWUP_STATUSES = ("Draft", "Scheduled", "Sent")

STAGE_PROBABILITIES = {
    "New": 0.15,
    "Qualified": 0.40,
    "Proposal": 0.70,
    "Won": 1.0,
    "Lost": 0.0,
}


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_if_empty(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="PulseLedger AI API",
    description="AI-Powered Business Growth & Marketing Automation Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class LeadCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    company: str = Field(..., min_length=1, max_length=140)
    email: str = Field(..., min_length=3, max_length=180)
    role: str = "VP of Growth"
    phone: str = ""
    stage: str = "New"
    deal_value: float = Field(default=15000.0, ge=0)
    source_channel: str = "LinkedIn"
    last_objection: str = ""
    initial_event: Optional[str] = None


class LeadUpdate(BaseModel):
    stage: Optional[str] = None
    deal_value: Optional[float] = Field(default=None, ge=0)
    last_objection: Optional[str] = None
    role: Optional[str] = None
    source_channel: Optional[str] = None


class LeadEventCreate(BaseModel):
    event_type: str
    notes: str = ""


class FollowUpGenerateRequest(BaseModel):
    lead_id: int
    channel: str = "Email"


class FollowUpUpdateRequest(BaseModel):
    status: Optional[str] = None
    subject: Optional[str] = None
    message: Optional[str] = None


class ContentGenerateRequest(BaseModel):
    topic: str = Field(..., min_length=2)
    target_audience: str = Field(..., min_length=2)
    format: str = "Blog Post"
    channel: str = "LinkedIn"


class SocialPostCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    channel: str
    title: str = Field(..., min_length=2)
    post_copy: str = Field(..., alias="copy", min_length=2)
    scheduled_date: str
    status: str = "Draft"


class SocialPostUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: Optional[str] = None
    scheduled_date: Optional[str] = None
    post_copy: Optional[str] = Field(default=None, alias="copy")
    title: Optional[str] = None


class CampaignGenerateRequest(BaseModel):
    name: str = Field(..., min_length=2)
    goal: str = Field(..., min_length=2)
    target_audience: str = Field(..., min_length=2)
    budget: float = Field(default=5000.0, gt=0)
    channels: List[str] = Field(default_factory=lambda: ["LinkedIn", "X", "YouTube Shorts"])


def _iso_utc(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    else:
        dt = dt.astimezone(timezone.utc)
    return dt.isoformat()


def _serialize_event(ev: LeadEvent) -> dict:
    return {
        "id": ev.id,
        "lead_id": ev.lead_id,
        "event_type": ev.event_type,
        "notes": ev.notes,
        "weight": ev.weight,
        "occurred_at": _iso_utc(ev.occurred_at),
    }


def _serialize_followup(fu: FollowUp) -> dict:
    return {
        "id": fu.id,
        "lead_id": fu.lead_id,
        "lead_name": fu.lead.name if fu.lead else "",
        "lead_company": fu.lead.company if fu.lead else "",
        "lead_stage": fu.lead.stage if fu.lead else "",
        "lead_tier": fu.lead.tier if fu.lead else "",
        "channel": fu.channel,
        "subject": fu.subject,
        "message": fu.message,
        "recommended_timing": fu.recommended_timing,
        "status": fu.status,
        "generation_mode": fu.generation_mode,
        "created_at": _iso_utc(fu.created_at),
    }


def _serialize_lead(lead: Lead) -> dict:
    try:
        breakdown = json.loads(lead.score_breakdown or "{}")
    except json.JSONDecodeError:
        breakdown = {}

    return {
        "id": lead.id,
        "name": lead.name,
        "company": lead.company,
        "email": lead.email,
        "role": lead.role,
        "phone": lead.phone,
        "stage": lead.stage,
        "deal_value": lead.deal_value,
        "source_channel": lead.source_channel,
        "last_objection": lead.last_objection,
        "score": lead.score,
        "tier": lead.tier,
        "score_rationale": lead.score_rationale,
        "score_breakdown": breakdown,
        "last_activity_at": _iso_utc(lead.last_activity_at),
        "created_at": _iso_utc(lead.created_at),
        "events": [_serialize_event(ev) for ev in lead.events],
        "event_count": len(lead.events),
    }


def _recalculate_lead_score(db: Session, lead: Lead, use_ai: bool = True) -> tuple[Lead, dict, str]:
    db.refresh(lead)
    breakdown = compute_hybrid_score(
        stage=lead.stage,
        deal_value=lead.deal_value,
        events=lead.events,
        last_activity_at=lead.last_activity_at,
    )
    lead.score = breakdown["final_score"]
    lead.tier = breakdown["tier"]
    lead.score_breakdown = json.dumps(breakdown)

    mode = "deterministic"
    if use_ai:
        rationale, mode = generate_score_rationale(
            {
                "name": lead.name,
                "role": lead.role,
                "company": lead.company,
                "stage": lead.stage,
                "deal_value": lead.deal_value,
                "source_channel": lead.source_channel,
                "last_objection": lead.last_objection,
            },
            breakdown,
            [{"event_type": e.event_type, "notes": e.notes} for e in lead.events],
        )
        lead.score_rationale = rationale

    lead.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(lead)
    return lead, breakdown, mode


@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "service": "PulseLedger AI",
        "ai": get_ai_status(),
    }


@app.get("/api/leads")
def list_leads(
    search: Optional[str] = Query(default=None),
    stage: Optional[str] = Query(default=None),
    tier: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Lead).options(joinedload(Lead.events))
    if stage and stage != "All":
        query = query.filter(Lead.stage == stage)
    if tier and tier != "All":
        query = query.filter(Lead.tier == tier)

    leads = query.order_by(Lead.score.desc(), Lead.deal_value.desc()).all()
    if search:
        q = search.strip().lower()
        leads = [
            l for l in leads
            if q in l.name.lower()
            or q in l.company.lower()
            or q in l.email.lower()
            or q in (l.last_objection or "").lower()
            or q in (l.source_channel or "").lower()
        ]
    return {"leads": [_serialize_lead(l) for l in leads], "total": len(leads)}


@app.post("/api/leads")
def create_lead(payload: LeadCreate, db: Session = Depends(get_db)):
    if payload.stage not in VALID_STAGES:
        raise HTTPException(status_code=400, detail=f"Invalid stage. Must be one of {VALID_STAGES}")

    now = datetime.now(timezone.utc)
    lead = Lead(
        name=payload.name.strip(),
        company=payload.company.strip(),
        email=payload.email.strip(),
        role=payload.role.strip(),
        phone=payload.phone.strip(),
        stage=payload.stage,
        deal_value=payload.deal_value,
        source_channel=payload.source_channel.strip(),
        last_objection=payload.last_objection.strip(),
        last_activity_at=now,
        created_at=now,
        updated_at=now,
    )
    db.add(lead)
    db.flush()

    if payload.initial_event and payload.initial_event in VALID_EVENTS:
        db.add(
            LeadEvent(
                lead_id=lead.id,
                event_type=payload.initial_event,
                notes="Initial intake signal",
                weight=EVENT_WEIGHTS[payload.initial_event],
                occurred_at=now,
            )
        )

    db.commit()
    lead, _, _ = _recalculate_lead_score(db, lead, use_ai=True)
    return _serialize_lead(lead)


@app.get("/api/leads/{lead_id}")
def get_lead(lead_id: int, db: Session = Depends(get_db)):
    lead = (
        db.query(Lead)
        .options(joinedload(Lead.events))
        .filter(Lead.id == lead_id)
        .first()
    )
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    return _serialize_lead(lead)


@app.patch("/api/leads/{lead_id}")
def update_lead(lead_id: int, payload: LeadUpdate, db: Session = Depends(get_db)):
    lead = db.query(Lead).options(joinedload(Lead.events)).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    if payload.stage is not None:
        if payload.stage not in VALID_STAGES:
            raise HTTPException(status_code=400, detail=f"Invalid stage. Must be one of {VALID_STAGES}")
        lead.stage = payload.stage
    if payload.deal_value is not None:
        lead.deal_value = payload.deal_value
    if payload.last_objection is not None:
        lead.last_objection = payload.last_objection.strip()
    if payload.role is not None:
        lead.role = payload.role.strip()
    if payload.source_channel is not None:
        lead.source_channel = payload.source_channel.strip()

    db.commit()
    lead, _, _ = _recalculate_lead_score(db, lead, use_ai=True)
    return _serialize_lead(lead)


@app.post("/api/leads/{lead_id}/events")
def log_lead_event(lead_id: int, payload: LeadEventCreate, db: Session = Depends(get_db)):
    if payload.event_type not in VALID_EVENTS:
        raise HTTPException(status_code=400, detail=f"Invalid event_type. Must be one of {VALID_EVENTS}")

    lead = db.query(Lead).options(joinedload(Lead.events)).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    now = datetime.now(timezone.utc)
    ev = LeadEvent(
        lead_id=lead.id,
        event_type=payload.event_type,
        notes=payload.notes.strip(),
        weight=EVENT_WEIGHTS[payload.event_type],
        occurred_at=now,
    )
    db.add(ev)
    if payload.event_type != "stall":
        lead.last_activity_at = now
    db.commit()

    lead, _, _ = _recalculate_lead_score(db, lead, use_ai=True)
    return _serialize_lead(lead)


@app.post("/api/leads/{lead_id}/score")
def score_lead(lead_id: int, db: Session = Depends(get_db)):
    lead = db.query(Lead).options(joinedload(Lead.events)).filter(Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    lead, breakdown, mode = _recalculate_lead_score(db, lead, use_ai=True)
    return {
        "lead": _serialize_lead(lead),
        "breakdown": breakdown,
        "generation_mode": mode,
    }


@app.get("/api/followups")
def list_followups(
    lead_id: Optional[int] = Query(default=None),
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(FollowUp).options(joinedload(FollowUp.lead))
    if lead_id is not None:
        query = query.filter(FollowUp.lead_id == lead_id)
    if status and status != "All":
        query = query.filter(FollowUp.status == status)
    items = query.order_by(FollowUp.created_at.desc()).all()
    return {"followups": [_serialize_followup(fu) for fu in items]}


@app.post("/api/followups/generate")
def create_followup(payload: FollowUpGenerateRequest, db: Session = Depends(get_db)):
    if payload.channel not in VALID_CHANNELS:
        raise HTTPException(status_code=400, detail=f"Invalid channel. Must be one of {VALID_CHANNELS}")

    lead = db.query(Lead).filter(Lead.id == payload.lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    generated = generate_followup(
        {
            "name": lead.name,
            "role": lead.role,
            "company": lead.company,
            "stage": lead.stage,
            "deal_value": lead.deal_value,
            "tier": lead.tier,
            "score": lead.score,
            "source_channel": lead.source_channel,
            "last_objection": lead.last_objection,
        },
        payload.channel,
    )

    followup = FollowUp(
        lead_id=lead.id,
        channel=payload.channel,
        subject=generated["subject"],
        message=generated["message"],
        recommended_timing=generated["recommended_timing"],
        status="Draft",
        generation_mode=generated["generation_mode"],
    )
    db.add(followup)
    db.commit()
    db.refresh(followup)
    followup.lead = lead
    return _serialize_followup(followup)


@app.patch("/api/followups/{followup_id}")
def update_followup(followup_id: int, payload: FollowUpUpdateRequest, db: Session = Depends(get_db)):
    fu = db.query(FollowUp).options(joinedload(FollowUp.lead)).filter(FollowUp.id == followup_id).first()
    if not fu:
        raise HTTPException(status_code=404, detail="Follow-up not found")

    if payload.status is not None:
        if payload.status not in VALID_FOLLOWUP_STATUSES:
            raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {VALID_FOLLOWUP_STATUSES}")
        fu.status = payload.status
    if payload.subject is not None:
        fu.subject = payload.subject
    if payload.message is not None:
        fu.message = payload.message

    db.commit()
    db.refresh(fu)
    return _serialize_followup(fu)


@app.get("/api/content")
def list_content(db: Session = Depends(get_db)):
    items = db.query(ContentItem).order_by(ContentItem.created_at.desc()).all()
    return {
        "items": [
            {
                "id": item.id,
                "title": item.title,
                "topic": item.topic,
                "target_audience": item.target_audience,
                "format": item.format,
                "channel": item.channel,
                "body": item.body,
                "cta": item.cta,
                "hashtags": item.hashtags,
                "generation_mode": item.generation_mode,
                "created_at": _iso_utc(item.created_at),
            }
            for item in items
        ]
    }


@app.post("/api/content/generate")
def create_content(payload: ContentGenerateRequest, db: Session = Depends(get_db)):
    draft = generate_content(
        topic=payload.topic,
        target_audience=payload.target_audience,
        fmt=payload.format,
        channel=payload.channel,
    )
    item = ContentItem(
        title=draft["title"],
        topic=payload.topic.strip(),
        target_audience=payload.target_audience.strip(),
        format=payload.format,
        channel=payload.channel,
        body=draft["body"],
        cta=draft["cta"],
        hashtags=draft["hashtags"],
        generation_mode=draft["generation_mode"],
    )
    db.add(item)
    db.commit()
    db.refresh(item)
    return {
        "id": item.id,
        "title": item.title,
        "topic": item.topic,
        "target_audience": item.target_audience,
        "format": item.format,
        "channel": item.channel,
        "body": item.body,
        "cta": item.cta,
        "hashtags": item.hashtags,
        "generation_mode": item.generation_mode,
        "created_at": _iso_utc(item.created_at),
    }


@app.post("/api/content/{content_id}/to-planner")
def push_content_to_planner(content_id: int, db: Session = Depends(get_db)):
    item = db.query(ContentItem).filter(ContentItem.id == content_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Content item not found")

    target_channel = item.channel if item.channel in VALID_PLANNER_CHANNELS else "LinkedIn"
    scheduled_date = (datetime.now(timezone.utc).date() + timedelta(days=2)).isoformat()
    snippet = item.body.replace("#", "").strip()
    if len(snippet) > 320:
        snippet = snippet[:317] + "..."
    copy_text = f"{snippet}\n\n{item.cta}\n{item.hashtags}".strip()

    post = SocialPost(
        content_id=item.id,
        channel=target_channel,
        title=item.title[:200],
        copy=copy_text,
        scheduled_date=scheduled_date,
        status="Scheduled",
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return {
        "id": post.id,
        "channel": post.channel,
        "title": post.title,
        "copy": post.copy,
        "scheduled_date": post.scheduled_date,
        "status": post.status,
    }


@app.get("/api/planner")
def list_planner_posts(
    channel: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(SocialPost)
    if channel and channel != "All":
        query = query.filter(SocialPost.channel == channel)
    if status and status != "All":
        query = query.filter(SocialPost.status == status)
    posts = query.order_by(SocialPost.scheduled_date.asc(), SocialPost.id.desc()).all()
    return {
        "posts": [
            {
                "id": p.id,
                "campaign_id": p.campaign_id,
                "content_id": p.content_id,
                "channel": p.channel,
                "title": p.title,
                "copy": p.copy,
                "scheduled_date": p.scheduled_date,
                "status": p.status,
                "created_at": _iso_utc(p.created_at),
            }
            for p in posts
        ]
    }


@app.post("/api/planner")
def create_planner_post(payload: SocialPostCreateRequest, db: Session = Depends(get_db)):
    if payload.channel not in VALID_PLANNER_CHANNELS:
        raise HTTPException(status_code=400, detail=f"Invalid channel. Must be one of {VALID_PLANNER_CHANNELS}")
    if payload.status not in VALID_POST_STATUSES:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {VALID_POST_STATUSES}")

    post = SocialPost(
        channel=payload.channel,
        title=payload.title.strip(),
        copy=payload.post_copy.strip(),
        scheduled_date=payload.scheduled_date,
        status=payload.status,
    )
    db.add(post)
    db.commit()
    db.refresh(post)
    return {
        "id": post.id,
        "campaign_id": post.campaign_id,
        "channel": post.channel,
        "title": post.title,
        "copy": post.copy,
        "scheduled_date": post.scheduled_date,
        "status": post.status,
        "created_at": _iso_utc(post.created_at),
    }


@app.patch("/api/planner/{post_id}")
def update_planner_post(post_id: int, payload: SocialPostUpdateRequest, db: Session = Depends(get_db)):
    post = db.query(SocialPost).filter(SocialPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Scheduled post not found")

    if payload.status is not None:
        if payload.status not in VALID_POST_STATUSES:
            raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of {VALID_POST_STATUSES}")
        post.status = payload.status
    if payload.scheduled_date is not None:
        post.scheduled_date = payload.scheduled_date
    if payload.post_copy is not None:
        post.copy = payload.post_copy
    if payload.title is not None:
        post.title = payload.title

    db.commit()
    db.refresh(post)
    return {
        "id": post.id,
        "campaign_id": post.campaign_id,
        "channel": post.channel,
        "title": post.title,
        "copy": post.copy,
        "scheduled_date": post.scheduled_date,
        "status": post.status,
        "created_at": _iso_utc(post.created_at),
    }


@app.delete("/api/planner/{post_id}")
def delete_planner_post(post_id: int, db: Session = Depends(get_db)):
    post = db.query(SocialPost).filter(SocialPost.id == post_id).first()
    if not post:
        raise HTTPException(status_code=404, detail="Scheduled post not found")
    db.delete(post)
    db.commit()
    return {"deleted": True, "id": post_id}


@app.get("/api/campaigns")
def list_campaigns(db: Session = Depends(get_db)):
    campaigns = db.query(Campaign).order_by(Campaign.created_at.desc()).all()
    return {
        "campaigns": [
            {
                "id": c.id,
                "name": c.name,
                "goal": c.goal,
                "target_audience": c.target_audience,
                "budget": c.budget,
                "channels": json.loads(c.channels or "[]"),
                "hooks": json.loads(c.hooks or "[]"),
                "primary_ad_copy": c.primary_ad_copy,
                "estimated_roas": c.estimated_roas,
                "projected_pipeline": c.projected_pipeline,
                "generation_mode": c.generation_mode,
                "created_at": _iso_utc(c.created_at),
            }
            for c in campaigns
        ]
    }


@app.post("/api/campaigns/generate")
def create_campaign(payload: CampaignGenerateRequest, db: Session = Depends(get_db)):
    channels = [c for c in payload.channels if c in VALID_PLANNER_CHANNELS] or ["LinkedIn", "X", "YouTube Shorts"]
    generated = generate_campaign(
        name=payload.name.strip(),
        goal=payload.goal.strip(),
        target_audience=payload.target_audience.strip(),
        budget=payload.budget,
        channels=channels,
    )

    campaign = Campaign(
        name=payload.name.strip(),
        goal=payload.goal.strip(),
        target_audience=payload.target_audience.strip(),
        budget=payload.budget,
        channels=json.dumps(channels),
        hooks=json.dumps(generated["hooks"]),
        primary_ad_copy=generated["primary_ad_copy"],
        estimated_roas=generated["estimated_roas"],
        projected_pipeline=generated["projected_pipeline"],
        generation_mode=generated["generation_mode"],
    )
    db.add(campaign)
    db.flush()

    base_date = datetime.now(timezone.utc).date()
    created_posts = []
    for idx, p in enumerate(generated["social_posts"][:3]):
        post = SocialPost(
            campaign_id=campaign.id,
            channel=p["channel"],
            title=p["title"][:200],
            copy=p["copy"],
            scheduled_date=(base_date + timedelta(days=(idx * 2) + 1)).isoformat(),
            status="Scheduled",
        )
        db.add(post)
        created_posts.append(post)

    db.commit()
    db.refresh(campaign)
    for post in created_posts:
        db.refresh(post)

    return {
        "campaign": {
            "id": campaign.id,
            "name": campaign.name,
            "goal": campaign.goal,
            "target_audience": campaign.target_audience,
            "budget": campaign.budget,
            "channels": channels,
            "hooks": generated["hooks"],
            "primary_ad_copy": campaign.primary_ad_copy,
            "estimated_roas": campaign.estimated_roas,
            "projected_pipeline": campaign.projected_pipeline,
            "generation_mode": campaign.generation_mode,
            "created_at": _iso_utc(campaign.created_at),
        },
        "pushed_posts": [
            {
                "id": p.id,
                "campaign_id": p.campaign_id,
                "channel": p.channel,
                "title": p.title,
                "copy": p.copy,
                "scheduled_date": p.scheduled_date,
                "status": p.status,
            }
            for p in created_posts
        ],
    }


@app.get("/api/analytics")
def get_analytics(db: Session = Depends(get_db)):
    leads = db.query(Lead).options(joinedload(Lead.events), joinedload(Lead.followups)).all()
    posts = db.query(SocialPost).all()
    campaigns = db.query(Campaign).all()
    followups = db.query(FollowUp).all()
    content_count = db.query(ContentItem).count()

    total_leads = len(leads)
    active_leads = [l for l in leads if l.stage not in ("Won", "Lost")]
    won_leads = [l for l in leads if l.stage == "Won"]
    closed_leads = [l for l in leads if l.stage in ("Won", "Lost")]

    total_pipeline_value = round(sum(l.deal_value for l in active_leads), 2)
    won_revenue = round(sum(l.deal_value for l in won_leads), 2)

    weighted_forecast = 0.0
    for l in leads:
        if l.stage == "Won":
            weighted_forecast += l.deal_value
        elif l.stage == "Lost":
            continue
        else:
            stage_prob = STAGE_PROBABILITIES.get(l.stage, 0.2)
            blended_prob = (0.6 * stage_prob) + (0.4 * (l.score / 100.0))
            weighted_forecast += l.deal_value * blended_prob
    weighted_forecast = round(weighted_forecast, 2)

    conversion_rate = round((len(won_leads) / total_leads * 100.0), 1) if total_leads else 0.0
    win_rate_closed = round((len(won_leads) / len(closed_leads) * 100.0), 1) if closed_leads else 0.0
    avg_lead_score = round(sum(l.score for l in leads) / total_leads, 1) if total_leads else 0.0

    tier_distribution = []
    for tier in VALID_TIERS:
        tier_leads = [l for l in leads if l.tier == tier]
        tier_distribution.append({
            "tier": tier,
            "count": len(tier_leads),
            "value": round(sum(l.deal_value for l in tier_leads), 2),
        })

    stage_breakdown = []
    for stage in VALID_STAGES:
        st_leads = [l for l in leads if l.stage == stage]
        stage_breakdown.append({
            "stage": stage,
            "count": len(st_leads),
            "value": round(sum(l.deal_value for l in st_leads), 2),
        })

    lead_source_map: dict[str, dict] = {}
    for l in leads:
        ch = l.source_channel or "Direct"
        entry = lead_source_map.setdefault(ch, {"channel": ch, "leads": 0, "pipeline_value": 0.0, "avg_score": 0.0, "_sum_score": 0})
        entry["leads"] += 1
        entry["pipeline_value"] += l.deal_value
        entry["_sum_score"] += l.score

    lead_channels = []
    for entry in lead_source_map.values():
        entry["avg_score"] = round(entry["_sum_score"] / entry["leads"], 1)
        entry["pipeline_value"] = round(entry["pipeline_value"], 2)
        del entry["_sum_score"]
        lead_channels.append(entry)
    lead_channels.sort(key=lambda x: x["pipeline_value"], reverse=True)

    social_channel_breakdown = []
    for ch in VALID_PLANNER_CHANNELS:
        ch_posts = [p for p in posts if p.channel == ch]
        social_channel_breakdown.append({
            "channel": ch,
            "total": len(ch_posts),
            "draft": sum(1 for p in ch_posts if p.status == "Draft"),
            "scheduled": sum(1 for p in ch_posts if p.status == "Scheduled"),
            "published": sum(1 for p in ch_posts if p.status == "Published"),
        })

    recommendations = []
    hot_without_followup = [
        l for l in active_leads
        if l.tier == "Hot" and not any(f.status in ("Scheduled", "Sent") for f in l.followups)
    ]
    if hot_without_followup:
        top = max(hot_without_followup, key=lambda x: x.deal_value)
        recommendations.append({
            "priority": "high",
            "title": f"Engage Hot account {top.company} (${top.deal_value:,.0f})",
            "detail": f"{top.name} scores {top.score}/99 without an active scheduled or sent follow-up. Trigger an objection-first sequence immediately.",
            "action_view": "followups",
            "lead_id": top.id,
        })

    stalled_high_value = [
        l for l in active_leads
        if l.deal_value >= 25000 and any(e.event_type == "stall" for e in l.events)
    ]
    if stalled_high_value:
        stalled = stalled_high_value[0]
        recommendations.append({
            "priority": "medium",
            "title": f"Unblock stalled ${stalled.deal_value:,.0f} deal at {stalled.company}",
            "detail": f"Last recorded objection: \"{stalled.last_objection or 'timeline delay'}\". Use WhatsApp or Email Follow-up Assistant to re-anchor ROI.",
            "action_view": "followups",
            "lead_id": stalled.id,
        })

    if lead_channels:
        best_ch = lead_channels[0]
        recommendations.append({
            "priority": "opportunity",
            "title": f"Double down on {best_ch['channel']} (${best_ch['pipeline_value']:,.0f} pipeline)",
            "detail": f"{best_ch['channel']} generates an average AI lead score of {best_ch['avg_score']}. Launch a targeted campaign to amplify acquisition.",
            "action_view": "campaigns",
        })

    under_channels = [c for c in social_channel_breakdown if c["scheduled"] + c["published"] == 0]
    if under_channels:
        ch_name = under_channels[0]["channel"]
        recommendations.append({
            "priority": "opportunity",
            "title": f"Activate empty {ch_name} distribution queue",
            "detail": f"You have 0 scheduled or published posts on {ch_name}. Repurpose a Content Studio draft or generate a multi-channel campaign.",
            "action_view": "planner",
        })

    if not recommendations:
        recommendations.append({
            "priority": "opportunity",
            "title": "Pipeline momentum is balanced across active tiers",
            "detail": "Generate a new campaign or log recent buyer touchpoints to refresh AI scoring velocity.",
            "action_view": "campaigns",
        })

    total_budget = round(sum(c.budget for c in campaigns), 2)
    avg_roas = round(sum(c.estimated_roas for c in campaigns) / len(campaigns), 2) if campaigns else 0.0

    return {
        "kpis": {
            "total_leads": total_leads,
            "active_leads": len(active_leads),
            "total_pipeline_value": total_pipeline_value,
            "weighted_forecast": weighted_forecast,
            "won_revenue": won_revenue,
            "conversion_rate": conversion_rate,
            "win_rate_closed": win_rate_closed,
            "avg_lead_score": avg_lead_score,
            "content_library_count": content_count,
            "total_campaigns": len(campaigns),
            "campaign_budget": total_budget,
            "avg_estimated_roas": avg_roas,
        },
        "tier_distribution": tier_distribution,
        "stage_breakdown": stage_breakdown,
        "channel_breakdown": {
            "lead_sources": lead_channels,
            "social_queue": social_channel_breakdown,
        },
        "followup_stats": {
            "total": len(followups),
            "draft": sum(1 for f in followups if f.status == "Draft"),
            "scheduled": sum(1 for f in followups if f.status == "Scheduled"),
            "sent": sum(1 for f in followups if f.status == "Sent"),
        },
        "recommendations": recommendations,
    }
