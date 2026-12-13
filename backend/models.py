from datetime import datetime, timezone
from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Lead(Base):
    __tablename__ = "leads"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    company = Column(String(140), nullable=False)
    email = Column(String(180), nullable=False)
    role = Column(String(120), default="Head of Growth")
    phone = Column(String(40), default="")
    stage = Column(String(32), default="New", index=True)
    deal_value = Column(Float, default=15000.0)
    source_channel = Column(String(64), default="LinkedIn")
    last_objection = Column(String(400), default="")
    score = Column(Integer, default=45)
    tier = Column(String(16), default="Warm", index=True)
    score_rationale = Column(Text, default="")
    score_breakdown = Column(Text, default="{}")
    last_activity_at = Column(DateTime(timezone=True), default=utcnow)
    created_at = Column(DateTime(timezone=True), default=utcnow)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    events = relationship(
        "LeadEvent",
        back_populates="lead",
        cascade="all, delete-orphan",
        order_by="LeadEvent.occurred_at.desc()",
    )
    followups = relationship(
        "FollowUp",
        back_populates="lead",
        cascade="all, delete-orphan",
        order_by="FollowUp.created_at.desc()",
    )


class LeadEvent(Base):
    __tablename__ = "lead_events"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, ForeignKey("leads.id"), nullable=False, index=True)
    event_type = Column(String(48), nullable=False)
    notes = Column(String(300), default="")
    weight = Column(Float, default=0.0)
    occurred_at = Column(DateTime(timezone=True), default=utcnow)

    lead = relationship("Lead", back_populates="events")


class FollowUp(Base):
    __tablename__ = "followups"

    id = Column(Integer, primary_key=True, index=True)
    lead_id = Column(Integer, ForeignKey("leads.id"), nullable=False, index=True)
    channel = Column(String(32), nullable=False)
    subject = Column(String(200), default="")
    message = Column(Text, nullable=False)
    recommended_timing = Column(String(160), default="")
    status = Column(String(32), default="Draft", index=True)
    generation_mode = Column(String(32), default="fallback")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    lead = relationship("Lead", back_populates="followups")


class ContentItem(Base):
    __tablename__ = "content_items"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(220), nullable=False)
    topic = Column(String(220), nullable=False)
    target_audience = Column(String(180), nullable=False)
    format = Column(String(48), nullable=False)
    channel = Column(String(48), nullable=False)
    body = Column(Text, nullable=False)
    cta = Column(String(240), default="")
    hashtags = Column(String(240), default="")
    generation_mode = Column(String(32), default="fallback")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Campaign(Base):
    __tablename__ = "campaigns"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(180), nullable=False)
    goal = Column(String(240), nullable=False)
    target_audience = Column(String(200), nullable=False)
    budget = Column(Float, default=5000.0)
    channels = Column(Text, default="[]")
    hooks = Column(Text, default="[]")
    primary_ad_copy = Column(Text, nullable=False)
    estimated_roas = Column(Float, default=3.2)
    projected_pipeline = Column(Float, default=16000.0)
    generation_mode = Column(String(32), default="fallback")
    created_at = Column(DateTime(timezone=True), default=utcnow)

    posts = relationship("SocialPost", back_populates="campaign")


class SocialPost(Base):
    __tablename__ = "social_posts"

    id = Column(Integer, primary_key=True, index=True)
    campaign_id = Column(Integer, ForeignKey("campaigns.id"), nullable=True)
    content_id = Column(Integer, ForeignKey("content_items.id"), nullable=True)
    channel = Column(String(48), nullable=False, index=True)
    title = Column(String(200), nullable=False)
    copy = Column(Text, nullable=False)
    scheduled_date = Column(String(20), nullable=False)
    status = Column(String(32), default="Draft", index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    campaign = relationship("Campaign", back_populates="posts")
