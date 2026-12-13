import math
from datetime import datetime, timezone
from typing import Iterable

EVENT_WEIGHTS = {
    "demo_request": 28.0,
    "reply_positive": 24.0,
    "proposal_opened": 22.0,
    "pricing_view": 15.0,
    "email_open": 8.0,
    "stall": -14.0,
}

STAGE_ADJUSTMENTS = {
    "New": 0.0,
    "Qualified": 4.0,
    "Proposal": 8.0,
    "Won": 20.0,
    "Lost": -28.0,
}

HALF_LIFE_DAYS = 14.0
BASELINE_SCORE = 18.0


def _ensure_utc(dt: datetime | None) -> datetime:
    if dt is None:
        return datetime.now(timezone.utc)
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_hybrid_score(
    stage: str,
    deal_value: float,
    events: Iterable,
    last_activity_at: datetime | None,
    now: datetime | None = None,
) -> dict:
    ref_now = _ensure_utc(now)
    event_list = list(events)

    signal_velocity = 0.0
    most_recent_dt = _ensure_utc(last_activity_at)

    for ev in event_list:
        ev_time = _ensure_utc(getattr(ev, "occurred_at", None))
        if ev_time > most_recent_dt:
            most_recent_dt = ev_time
        age_days = max(0.0, (ref_now - ev_time).total_seconds() / 86400.0)
        decay_factor = 0.5 ** (age_days / HALF_LIFE_DAYS)
        base_weight = EVENT_WEIGHTS.get(getattr(ev, "event_type", ""), 5.0)
        signal_velocity += base_weight * decay_factor

    signal_velocity = round(max(-20.0, min(58.0, signal_velocity)), 2)

    normalized_deal = max(500.0, float(deal_value or 0.0))
    deal_value_boost = round(
        min(20.0, 7.5 * math.log10((normalized_deal / 1000.0) + 1.0)),
        2,
    )

    days_inactive = round(max(0.0, (ref_now - most_recent_dt).total_seconds() / 86400.0), 1)
    inactivity_penalty = 0.0
    if stage not in ("Won", "Lost") and days_inactive > 5.0:
        inactivity_penalty = round(min(30.0, (days_inactive - 5.0) * 1.4), 2)

    stage_adj = STAGE_ADJUSTMENTS.get(stage, 0.0)

    raw_score = BASELINE_SCORE + signal_velocity + deal_value_boost - inactivity_penalty + stage_adj
    if stage == "Won":
        raw_score = max(raw_score, 91.0)
    elif stage == "Lost":
        raw_score = min(raw_score, 18.0)

    final_score = int(max(5, min(99, round(raw_score))))
    tier = classify_tier(final_score)

    return {
        "baseline": BASELINE_SCORE,
        "signal_velocity": signal_velocity,
        "deal_value_boost": deal_value_boost,
        "inactivity_penalty": -inactivity_penalty if inactivity_penalty else 0.0,
        "stage_adjustment": stage_adj,
        "days_inactive": days_inactive,
        "half_life_days": HALF_LIFE_DAYS,
        "event_count": len(event_list),
        "final_score": final_score,
        "tier": tier,
    }


def classify_tier(score: int) -> str:
    if score >= 70:
        return "Hot"
    if score >= 40:
        return "Warm"
    return "Cold"
