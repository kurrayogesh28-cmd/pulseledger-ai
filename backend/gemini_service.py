import os
from pathlib import Path
from typing import List

from dotenv import load_dotenv
from pydantic import BaseModel, ConfigDict, Field

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


class ScoreRationaleSchema(BaseModel):
    rationale: str = Field(description="2-3 sentence plain-English rationale referencing signals, deal size, and next step.")


class FollowUpSchema(BaseModel):
    subject: str = Field(description="Concise subject line for Email or blank string for social/chat.")
    message: str = Field(description="Personalized outreach message addressing stage, deal context, and last objection.")
    recommended_timing: str = Field(description="Specific send window and cadence recommendation.")


class ContentDraftSchema(BaseModel):
    title: str = Field(description="Compelling headline tailored to format and channel.")
    body: str = Field(description="Structured, ready-to-publish draft with clear sections or hook/body formatting.")
    cta: str = Field(description="Clear conversion call to action.")
    hashtags: str = Field(description="Comma-separated relevant tags.")


class SocialPostItemSchema(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    channel: str = Field(description="One of LinkedIn, X, Instagram, YouTube Shorts.")
    title: str = Field(description="Short internal post title.")
    post_copy: str = Field(alias="copy", description="Channel-ready post copy with hook and CTA.")


class CampaignSchema(BaseModel):
    hooks: List[str] = Field(description="Exactly 3 distinct high-converting marketing hooks.")
    primary_ad_copy: str = Field(description="Cohesive primary campaign ad copy.")
    estimated_roas: float = Field(description="Realistic estimated ROAS multiplier between 1.8 and 6.5.")
    projected_pipeline: float = Field(description="Estimated revenue pipeline generated in USD.")
    social_posts: List[SocialPostItemSchema] = Field(description="Exactly 3 scheduled social posts aligned to the campaign.")


def get_ai_status() -> dict:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    model = (os.getenv("GEMINI_MODEL") or "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"
    if model.startswith(("gemini-2.5", "gemini-2.0", "gemini-1.5")):
        model = "gemini-4-hydrogen"
    configured = bool(api_key) and not api_key.startswith("your_")
    return {
        "gemini_configured": configured,
        "model": model,
        "mode": "live_gemini" if configured else "deterministic_fallback",
    }


def _run_structured_gemini(system_instruction: str, prompt: str, schema_cls: type[BaseModel]):
    status = get_ai_status()
    if not status["gemini_configured"]:
        return None
    try:
        from google import genai

        client = genai.Client(api_key=os.getenv("GEMINI_API_KEY", "").strip())
        interaction = client.interactions.create(
            model=status["model"],
            system_instruction=system_instruction,
            input=prompt,
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": schema_cls.model_json_schema(),
            },
            store=False,
            timeout=20.0,
        )
        if not interaction.output_text:
            return None
        return schema_cls.model_validate_json(interaction.output_text)
    except Exception:
        return None


def generate_score_rationale(lead_ctx: dict, breakdown: dict, recent_events: list[dict]) -> tuple[str, str]:
    event_summary = ", ".join(
        f"{ev['event_type']} ({ev.get('notes') or 'no note'})" for ev in recent_events[:4]
    ) or "no recorded touchpoints"

    prompt = (
        f"Lead: {lead_ctx['name']} ({lead_ctx.get('role', 'Decision Maker')}) at {lead_ctx['company']}.\n"
        f"Stage: {lead_ctx['stage']} | Deal Value: ${lead_ctx['deal_value']:,.0f} | Source: {lead_ctx.get('source_channel')}.\n"
        f"Last Objection: {lead_ctx.get('last_objection') or 'None recorded'}.\n"
        f"Score: {breakdown['final_score']}/99 ({breakdown['tier']}).\n"
        f"Math Breakdown: signal_velocity={breakdown['signal_velocity']}, "
        f"deal_value_boost={breakdown['deal_value_boost']}, "
        f"inactivity_penalty={breakdown['inactivity_penalty']}, "
        f"days_inactive={breakdown['days_inactive']}.\n"
        f"Recent Events: {event_summary}."
    )
    res = _run_structured_gemini(
        "You are an enterprise RevOps analyst. Explain a B2B lead score concisely in 2-3 sentences with a concrete next step.",
        prompt,
        ScoreRationaleSchema,
    )
    if res:
        return res.rationale, "gemini"

    score = breakdown["final_score"]
    tier = breakdown["tier"]
    days = breakdown["days_inactive"]
    objection = (lead_ctx.get("last_objection") or "").strip()
    top_ev = recent_events[0]["event_type"].replace("_", " ") if recent_events else "initial intake"

    if lead_ctx["stage"] == "Won":
        text = (
            f"{lead_ctx['company']} closed at ${lead_ctx['deal_value']:,.0f} following sustained multi-touch "
            f"momentum (latest signal: {top_ev}). Recommend handing off to Customer Success for 30-day onboarding expansion."
        )
    elif lead_ctx["stage"] == "Lost":
        text = (
            f"Deal marked Lost ({score}/99, {tier}) after {days:.0f}d of dormancy. "
            f"{'Recorded blocker: ' + objection + '. ' if objection else ''}"
            f"Schedule a 90-day win-back nurture sequence."
        )
    elif tier == "Hot":
        text = (
            f"High conversion velocity ({score}/99 Hot): recent {top_ev} plus a ${lead_ctx['deal_value']:,.0f} deal profile "
            f"drives +{breakdown['signal_velocity']:.1f} decayed signal pts and +{breakdown['deal_value_boost']:.1f} value boost. "
            f"{'Directly resolve: ' + objection + '.' if objection else 'Fast-track executive alignment within 24 hours.'}"
        )
    elif tier == "Warm":
        text = (
            f"Moderate buying intent ({score}/99 Warm) in {lead_ctx['stage']} stage with {days:.1f}d since last touchpoint "
            f"(inactivity impact {breakdown['inactivity_penalty']:.1f}). "
            f"{'Address concern (' + objection + ') with targeted proof.' if objection else 'Send a value-led case study to trigger a pricing review.'}"
        )
    else:
        text = (
            f"Cooling engagement ({score}/99 Cold): {days:.1f}d without positive interaction reduced score by "
            f"{abs(breakdown['inactivity_penalty']):.1f} pts. "
            f"{'Overcome blocker: ' + objection + ' via low-friction outreach.' if objection else 'Run a diagnostic re-engagement check-in before archiving.'}"
        )
    return text, "fallback"


def generate_followup(lead_ctx: dict, channel: str) -> dict:
    objection = (lead_ctx.get("last_objection") or "validating ROI and rollout speed").strip()
    prompt = (
        f"Channel: {channel}\n"
        f"Lead: {lead_ctx['name']}, {lead_ctx.get('role', 'Leader')} at {lead_ctx['company']}\n"
        f"Stage: {lead_ctx['stage']} | Deal Value: ${lead_ctx['deal_value']:,.0f} | Tier: {lead_ctx['tier']} ({lead_ctx['score']}/99)\n"
        f"Last Objection: {objection}\n"
        f"Write a crisp, high-converting {channel} follow-up that resolves the objection without fluff."
    )
    res = _run_structured_gemini(
        "You are a senior B2B AE writing sharp, human, non-pushy multi-channel follow-ups.",
        prompt,
        FollowUpSchema,
    )
    if res:
        return {
            "subject": res.subject if channel == "Email" else "",
            "message": res.message,
            "recommended_timing": res.recommended_timing,
            "generation_mode": "gemini",
        }

    first_name = lead_ctx["name"].split()[0]
    company = lead_ctx["company"]
    deal_str = f"${lead_ctx['deal_value']:,.0f}"
    tier = lead_ctx["tier"]

    timing_map = {
        "Hot": "Within 2 hours (Peak window: Tue/Thu 9:30 AM local)",
        "Warm": "Within 24 hours (Mid-morning 10:15 AM local)",
        "Cold": "Next Tuesday at 8:45 AM local (pattern-interrupt cadence)",
    }
    timing = timing_map.get(tier, "Within 24 hours")

    if channel == "Email":
        subject = f"{company} x PulseLedger — quick note on {objection[:42].rstrip('.')}"
        message = (
            f"Hi {first_name},\n\n"
            f"I appreciated our recent progress on the {deal_str} rollout for {company}. "
            f"Since you raised \"{objection}\", I put together a 2-page architecture & ROI breakdown "
            f"showing how peer teams in your space cleared that exact hurdle in under 10 business days.\n\n"
            f"If it helps keep {lead_ctx['stage'].lower()} momentum clean this week, would Thursday at 10:30 AM work "
            f"for a focused 15-minute walkthrough with your stakeholders?\n\n"
            f"Best,\nGrowth Engineering Team"
        )
    elif channel == "WhatsApp":
        subject = ""
        message = (
            f"Hey {first_name}, quick follow-up regarding {company}'s evaluation ({deal_str} scope). "
            f"We mapped out a direct answer for \"{objection}\" so your team doesn't lose a week waiting on review. "
            f"Want me to drop the 3-bullet summary here or jump on a 10-min call tomorrow?"
        )
    else:
        subject = ""
        message = (
            f"Hi {first_name} — thanks for engaging with our recent notes for {company}. "
            f"Teams at your stage usually run into \"{objection}\" right before locking Q1 targets. "
            f"Happy to share the benchmark template our {lead_ctx['source_channel']} partners used to resolve it — shall I send it over?"
        )

    return {
        "subject": subject,
        "message": message,
        "recommended_timing": timing,
        "generation_mode": "fallback",
    }


def generate_content(topic: str, target_audience: str, fmt: str, channel: str) -> dict:
    prompt = (
        f"Topic: {topic}\n"
        f"Target Audience: {target_audience}\n"
        f"Format: {fmt}\n"
        f"Primary Channel: {channel}\n"
        f"Generate a structured, ready-to-publish marketing asset with concrete metrics and clear B2B positioning."
    )
    res = _run_structured_gemini(
        "You are a B2B SaaS growth marketer crafting high-signal, concise, structured content assets.",
        prompt,
        ContentDraftSchema,
    )
    if res:
        return {
            "title": res.title,
            "body": res.body,
            "cta": res.cta,
            "hashtags": res.hashtags,
            "generation_mode": "gemini",
        }

    clean_topic = topic.strip()
    if fmt == "Blog Post":
        title = f"How {target_audience} Turn {clean_topic} Into Measurable Pipeline"
        body = (
            f"### Executive Summary\n"
            f"Modern {target_audience} rarely suffer from a lack of campaign data — they suffer from delayed signal execution. "
            f"Applying a disciplined framework to {clean_topic} compresses lead-to-close cycles by up to 31%.\n\n"
            f"### 3 Operational Shifts That Move the Needle\n"
            f"1. **Score Intent Velocity, Not Static Attributes**: Weight recent pricing views and demo requests with a 14-day half-life.\n"
            f"2. **Match Follow-up Channel to Buying Urgency**: Route Hot deals into personalized Email + LinkedIn sequences within 2 hours.\n"
            f"3. **Close the Campaign-to-CRM Loop**: Feed highest-converting content hooks directly back into paid & organic queues.\n\n"
            f"### Implementation Checklist\n"
            f"Audit your last 30 stalled deals, tag the primary objection, and deploy a 3-touch objection-first sequence this Monday."
        )
    elif fmt == "Newsletter":
        title = f"The Signal Brief: {clean_topic} Playbook for {target_audience}"
        body = (
            f"Welcome to this week's Signal Brief for {target_audience}.\n\n"
            f"**The Core Insight:** Most teams treat {clean_topic} as a top-of-funnel awareness lever, leaving 60% of mid-funnel "
            f"pipeline unmonetized.\n\n"
            f"**What Top Performers Do Differently:**\n"
            f"- Track behavioral intent spikes (proposal opens + pricing checks) in real time.\n"
            f"- Pair deterministic revenue math with personalized AI follow-ups.\n"
            f"- Ship consistent multi-channel proof points across {channel}.\n\n"
            f"**Try This Today:** Pick your top 5 Warm accounts and send an objection-specific benchmark note before noon."
        )
    elif fmt == "Case Study":
        title = f"Case Study: Achieving 3.4x Conversion Lift with {clean_topic}"
        body = (
            f"**Customer Profile:** Mid-market B2B team serving {target_audience}\n"
            f"**Challenge:** High lead volume paired with slow manual qualification and fragmented follow-up across {channel}.\n\n"
            f"**Solution Deployed:**\n"
            f"By centralizing {clean_topic} inside an automated Signal-to-Revenue loop, sales and marketing aligned on a single "
            f"real-time priority queue.\n\n"
            f"**Verified 90-Day Outcomes:**\n"
            f"- +42% increase in qualified demo conversions\n"
            f"- 64% reduction in time-to-first-follow-up\n"
            f"- 3.4x return on targeted outbound & social spend"
        )
    else:
        title = f"{clean_topic} — {channel} Growth Playbook"
        body = (
            f"Most {target_audience} are still guessing which leads will close.\n\n"
            f"Here is the 3-step shift around {clean_topic} we're seeing win right now on {channel}:\n"
            f"→ Weight recent buyer signals (demo + pricing views) over outdated job titles.\n"
            f"→ Address the exact last objection in your very next touchpoint.\n"
            f"→ Turn winning campaign hooks into a weekly scheduled distribution queue.\n\n"
            f"Stop chasing cold lists. Follow the velocity."
        )

    return {
        "title": title,
        "body": body,
        "cta": f"Book a 15-min Signal-to-Revenue audit tailored for {target_audience}.",
        "hashtags": f"#B2BGrowth, #RevOps, #{channel.replace(' ', '')}, #AIMarketing",
        "generation_mode": "fallback",
    }


def generate_campaign(
    name: str,
    goal: str,
    target_audience: str,
    budget: float,
    channels: list[str],
) -> dict:
    active_channels = [c for c in channels if c] or ["LinkedIn", "X", "YouTube Shorts"]
    prompt = (
        f"Campaign Name: {name}\n"
        f"Goal: {goal}\n"
        f"Target Audience: {target_audience}\n"
        f"Budget: ${budget:,.0f}\n"
        f"Selected Channels: {', '.join(active_channels)}\n"
        f"Return 3 sharp hooks, primary ad copy, estimated ROAS (numeric), projected pipeline in USD (numeric), "
        f"and exactly 3 scheduled social posts distributed across the selected channels."
    )
    res = _run_structured_gemini(
        "You are a B2B performance marketing strategist. Return crisp, conversion-focused campaigns and channel-native posts.",
        prompt,
        CampaignSchema,
    )
    if res:
        posts = [
            {
                "channel": p.channel if p.channel in ("LinkedIn", "X", "Instagram", "YouTube Shorts") else active_channels[idx % len(active_channels)],
                "title": p.title,
                "copy": p.post_copy,
            }
            for idx, p in enumerate(res.social_posts[:3])
        ]
        while len(posts) < 3:
            ch = active_channels[len(posts) % len(active_channels)]
            posts.append({
                "channel": ch,
                "title": f"{name} — {ch} Spotlight #{len(posts) + 1}",
                "copy": res.hooks[len(posts) % len(res.hooks)],
            })
        return {
            "hooks": res.hooks[:3],
            "primary_ad_copy": res.primary_ad_copy,
            "estimated_roas": round(max(1.5, min(8.0, float(res.estimated_roas))), 2),
            "projected_pipeline": round(float(res.projected_pipeline), 2),
            "social_posts": posts,
            "generation_mode": "gemini",
        }

    ch1 = active_channels[0 % len(active_channels)]
    ch2 = active_channels[1 % len(active_channels)]
    ch3 = active_channels[2 % len(active_channels)]

    hooks = [
        f"Stop losing {target_audience} deals to silent 7-day stalls — hit your goal: {goal.lower()}.",
        f"How top {target_audience} turn raw buyer signals into 3.6x faster pipeline for ${budget:,.0f} or less.",
        f"The 14-day intent decay formula replacing gut-feel lead scoring for modern revenue teams.",
    ]
    primary_ad_copy = (
        f"Built for {target_audience}: {name} connects real-time buyer intent directly to tailored multi-channel "
        f"follow-ups and scheduled distribution across {', '.join(active_channels)}. "
        f"With a ${budget:,.0f} growth sprint built to {goal.lower()}, teams eliminate manual handoff delays and "
        f"focus rep hours exclusively on high-velocity Hot opportunities."
    )

    roas = round(min(5.2, 2.7 + (len(active_channels) * 0.25) + (min(budget, 50000) / 45000.0)), 2)
    projected_pipeline = round(budget * roas, 2)

    social_posts = [
        {
            "channel": ch1,
            "title": f"{name}: Intent Velocity Hook ({ch1})",
            "copy": (
                f"{hooks[0]}\n\n"
                f"When {target_audience} view pricing twice in 48h, waiting 3 days kills conversion. "
                f"See how {name} is built to {goal.lower()} in one command center."
            ),
        },
        {
            "channel": ch2,
            "title": f"{name}: ROI Breakdown ({ch2})",
            "copy": (
                f"{hooks[1]}\n\n"
                f"3 signals we track before every outreach:\n"
                f"1. Demo + pricing velocity\n"
                f"2. Recorded deal objection\n"
                f"3. Channel response window\n\n"
                f"Reply 'PULSE' for the playbook."
            ),
        },
        {
            "channel": ch3,
            "title": f"{name}: 45s Blueprint ({ch3})",
            "copy": (
                f"{hooks[2]}\n\n"
                f"Script angle for {target_audience}: Show how a ${budget:,.0f} campaign turns into "
                f"${projected_pipeline:,.0f} projected pipeline using AI scoring + automated follow-ups."
            ),
        },
    ]

    return {
        "hooks": hooks,
        "primary_ad_copy": primary_ad_copy,
        "estimated_roas": roas,
        "projected_pipeline": projected_pipeline,
        "social_posts": social_posts,
        "generation_mode": "fallback",
    }
