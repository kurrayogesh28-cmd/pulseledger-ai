import json
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from gemini_service import generate_score_rationale
from models import Campaign, ContentItem, FollowUp, Lead, LeadEvent, SocialPost
from scoring import EVENT_WEIGHTS, compute_hybrid_score


def seed_if_empty(db: Session) -> bool:
    if db.query(Lead).count() > 0:
        return False

    now = datetime.now(timezone.utc)

    leads_spec = [
        {
            "name": "Elena Vance",
            "company": "Vanguard FinTech",
            "email": "elena.vance@vanguardfintech.io",
            "role": "VP of Revenue Operations",
            "phone": "+1-415-890-2311",
            "stage": "Proposal",
            "deal_value": 84000.0,
            "source_channel": "Inbound Demo",
            "last_objection": "Need SOC2 Type II report and custom SSO timeline before procurement sign-off",
            "events": [
                ("demo_request", "Requested enterprise workflow demo for 45 reps", 2.1),
                ("pricing_view", "Viewed annual enterprise tier & API add-on twice", 1.2),
                ("proposal_opened", "Opened Q1 deployment proposal PDF (4m 18s)", 0.3),
            ],
        },
        {
            "name": "Marcus Chen",
            "company": "Orbital Logistics",
            "email": "m.chen@orbitallogistics.com",
            "role": "Director of Growth",
            "phone": "+1-206-441-9082",
            "stage": "Qualified",
            "deal_value": 52000.0,
            "source_channel": "LinkedIn",
            "last_objection": "Evaluating build-vs-buy against internal RevOps scripts",
            "events": [
                ("demo_request", "Booked technical discovery from LinkedIn carousel", 3.5),
                ("pricing_view", "Reviewed Growth & Scale seat brackets", 2.0),
                ("reply_positive", "Confirmed VP Sales will join Thursday architecture review", 0.8),
            ],
        },
        {
            "name": "Priya Nair",
            "company": "Helios BioLabs",
            "email": "priya@heliosbiolabs.ai",
            "role": "Chief Marketing Officer",
            "phone": "+1-617-332-7710",
            "stage": "Proposal",
            "deal_value": 125000.0,
            "source_channel": "Referral",
            "last_objection": "Board wants quarterly attribution accuracy proof for multi-touch campaigns",
            "events": [
                ("reply_positive", "Shared Q1 demand targets and team size", 4.0),
                ("proposal_opened", "Forwarded commercial terms to CFO & Legal", 2.5),
                ("email_open", "Opened security & ROI benchmark brief", 1.0),
            ],
        },
        {
            "name": "David Kowalski",
            "company": "Northstar Freight",
            "email": "dkowalski@northstarfreight.net",
            "role": "Head of Sales Ops",
            "phone": "+1-312-774-1190",
            "stage": "Qualified",
            "deal_value": 38000.0,
            "source_channel": "Organic Search",
            "last_objection": "Concerned about CRM migration overhead during peak shipping quarter",
            "events": [
                ("pricing_view", "Checked Starter-to-Pro migration FAQ", 6.5),
                ("email_open", "Opened onboarding checklist email", 4.2),
                ("stall", "Asked to revisit integration scope after regional audit", 7.0),
            ],
        },
        {
            "name": "Sofia Alvarez",
            "company": "Kinetix Cloud",
            "email": "sofia@kinetixcloud.dev",
            "role": "VP of Marketing",
            "phone": "+1-512-901-4428",
            "stage": "New",
            "deal_value": 29000.0,
            "source_channel": "X",
            "last_objection": "Still confirming Q2 budget allocation for AI automation tools",
            "events": [
                ("demo_request", "Submitted inbound demo form from X thread", 8.0),
                ("email_open", "Read AI Lead Scoring methodology brief", 5.5),
            ],
        },
        {
            "name": "Liam O'Connor",
            "company": "Stratos Cyber",
            "email": "liam@stratoscyber.io",
            "role": "Demand Gen Lead",
            "phone": "+1-646-518-3029",
            "stage": "New",
            "deal_value": 18500.0,
            "source_channel": "LinkedIn",
            "last_objection": "No clear champion assigned on the sales enablement side yet",
            "events": [
                ("email_open", "Opened introductory case study email", 14.0),
                ("stall", "Postponed discovery call twice due to team reorg", 12.5),
            ],
        },
        {
            "name": "Hannah Lindqvist",
            "company": "Nordik Retail Group",
            "email": "hannah.l@nordikretail.eu",
            "role": "Chief Digital Officer",
            "phone": "+46-70-555-0192",
            "stage": "Won",
            "deal_value": 96000.0,
            "source_channel": "Partner",
            "last_objection": "",
            "events": [
                ("demo_request", "Executive briefing with Nordic partner lead", 16.0),
                ("proposal_opened", "Reviewed signed MSA & kickoff timeline", 6.0),
                ("reply_positive", "Signed annual contract for 6 regional brands", 2.0),
            ],
        },
        {
            "name": "Trevor Brooks",
            "company": "Apex Manufacturing",
            "email": "tbrooks@apexmfg.com",
            "role": "VP Operations",
            "phone": "+1-313-409-8821",
            "stage": "Lost",
            "deal_value": 22000.0,
            "source_channel": "Organic Search",
            "last_objection": "Chose legacy incumbent due to ERP bundling discount",
            "events": [
                ("pricing_view", "Compared standalone pricing vs ERP suite", 26.0),
                ("stall", "Procurement froze external SaaS vendors for FY", 21.0),
            ],
        },
    ]

    created_leads: list[Lead] = []
    for item in leads_spec:
        lead = Lead(
            name=item["name"],
            company=item["company"],
            email=item["email"],
            role=item["role"],
            phone=item["phone"],
            stage=item["stage"],
            deal_value=item["deal_value"],
            source_channel=item["source_channel"],
            last_objection=item["last_objection"],
            created_at=now - timedelta(days=28),
        )
        db.add(lead)
        db.flush()

        ev_objs: list[LeadEvent] = []
        latest_ev_dt = now - timedelta(days=28)
        for ev_type, notes, days_ago in item["events"]:
            ev_dt = now - timedelta(days=days_ago)
            if ev_dt > latest_ev_dt:
                latest_ev_dt = ev_dt
            ev = LeadEvent(
                lead_id=lead.id,
                event_type=ev_type,
                notes=notes,
                weight=EVENT_WEIGHTS.get(ev_type, 5.0),
                occurred_at=ev_dt,
            )
            db.add(ev)
            ev_objs.append(ev)

        lead.last_activity_at = latest_ev_dt
        breakdown = compute_hybrid_score(
            stage=lead.stage,
            deal_value=lead.deal_value,
            events=ev_objs,
            last_activity_at=lead.last_activity_at,
            now=now,
        )
        lead.score = breakdown["final_score"]
        lead.tier = breakdown["tier"]
        lead.score_breakdown = json.dumps(breakdown)
        rationale, _ = generate_score_rationale(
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
            [{"event_type": e.event_type, "notes": e.notes} for e in sorted(ev_objs, key=lambda x: x.occurred_at, reverse=True)],
        )
        lead.score_rationale = rationale
        created_leads.append(lead)

    db.flush()

    seed_followups = [
        FollowUp(
            lead_id=created_leads[0].id,
            channel="Email",
            subject="Vanguard FinTech — SOC2 Type II pack & SSO deployment plan",
            message=(
                "Hi Elena,\n\nAttached is our SOC2 Type II attestation alongside the 10-day SAML SSO rollout checklist. "
                "With procurement queued this week, let's lock a 15-min security sign-off call on Thursday at 10:00 AM."
            ),
            recommended_timing="Within 2 hours (Peak window: Thu 10:00 AM)",
            status="Scheduled",
            generation_mode="fallback",
            created_at=now - timedelta(hours=5),
        ),
        FollowUp(
            lead_id=created_leads[1].id,
            channel="LinkedIn",
            subject="",
            message=(
                "Hi Marcus — ahead of Thursday's architecture review, here is the build-vs-buy TCO sheet comparing "
                "in-house RevOps scripts against PulseLedger's 14-day decay scoring engine."
            ),
            recommended_timing="Within 2 hours (Peak window: Today 2:00 PM)",
            status="Sent",
            generation_mode="fallback",
            created_at=now - timedelta(days=1),
        ),
        FollowUp(
            lead_id=created_leads[3].id,
            channel="WhatsApp",
            subject="",
            message=(
                "Hey David, quick note on Northstar's Q4 migration concern — our zero-downtime CSV/CRM sync runs "
                "in under 45 minutes with zero rep disruption. Want the 3-step rollout brief?"
            ),
            recommended_timing="Tomorrow 10:15 AM local",
            status="Draft",
            generation_mode="fallback",
            created_at=now - timedelta(hours=14),
        ),
    ]
    db.add_all(seed_followups)

    seed_content = [
        ContentItem(
            title="Why 14-Day Signal Decay Beats Static Lead Scoring for B2B RevOps",
            topic="14-day half-life intent scoring",
            target_audience="VP Revenue Operations & Sales Leaders",
            format="Blog Post",
            channel="LinkedIn",
            body=(
                "### The Hidden Cost of Stale MQL Scores\n"
                "Static demographic scores overvalue titles and undervalue timing. A VP who requested a demo 28 days ago "
                "and went silent is not equal to a Director who opened pricing twice this morning.\n\n"
                "### Applying Exponential Half-Life Decay\n"
                "Weighting every buyer signal with a 14-day half-life ensures reps immediately prioritize velocity over vanity."
            ),
            cta="Download the PulseLedger Signal-to-Revenue Scoring Workbook.",
            hashtags="#RevOps, #LeadScoring, #B2BSaaS, #PipelineVelocity",
            generation_mode="fallback",
            created_at=now - timedelta(days=3),
        ),
        ContentItem(
            title="Signal Brief #14: Turning Proposal Objections Into 48-Hour Closes",
            topic="Objection-first follow-up automation",
            target_audience="B2B Account Executives & Founders",
            format="Newsletter",
            channel="Email",
            body=(
                "When deals stall at Proposal stage, 72% of reps send generic 'checking in' notes.\n\n"
                "Instead, anchor your follow-up directly to the last recorded objection — SOC2 compliance, CRM migration "
                "lift, or attribution proof — and deliver a concrete artifact within 2 hours of a pricing view."
            ),
            cta="Try PulseLedger Follow-up Assistant on your top 3 active proposals.",
            hashtags="#SalesOps, #B2BGrowth, #AIWorkflows",
            generation_mode="fallback",
            created_at=now - timedelta(days=1),
        ),
    ]
    db.add_all(seed_content)

    c1 = Campaign(
        name="Q1 Enterprise Signal-to-Revenue Sprint",
        goal="Book 25 qualified enterprise pipeline demos",
        target_audience="VP RevOps & CMOs at Series B-D B2B SaaS",
        budget=12000.0,
        channels=json.dumps(["LinkedIn", "X", "YouTube Shorts"]),
        hooks=json.dumps([
            "Stop routing cold MQLs to $150K AEs — score real-time buyer signal velocity instead.",
            "How high-velocity RevOps teams turn pricing-page views into same-day booked demos.",
            "The 14-day decay formula cutting B2B sales cycles by 31%.",
        ]),
        primary_ad_copy=(
            "PulseLedger AI unites mathematical 14-day intent decay, Gemini-powered objection follow-ups, "
            "and automated social campaign distribution inside one dark-mode revenue cockpit."
        ),
        estimated_roas=3.85,
        projected_pipeline=46200.0,
        generation_mode="fallback",
        created_at=now - timedelta(days=5),
    )
    c2 = Campaign(
        name="Zero-Guesswork Follow-Up Launch",
        goal="Drive 400 organic signups from growth marketers",
        target_audience="Growth Marketing & Demand Gen Leads",
        budget=6500.0,
        channels=json.dumps(["LinkedIn", "Instagram", "X"]),
        hooks=json.dumps([
            "Never send another 'just bumping this to the top of your inbox' email.",
            "Turn every campaign hook directly into 3 scheduled multi-channel posts in 10 seconds.",
            "From buyer objection to tailored WhatsApp, Email, and LinkedIn draft in one click.",
        ]),
        primary_ad_copy=(
            "Connect your pipeline signals to your content queue. Generate high-ROAS campaigns that auto-schedule "
            "across LinkedIn, X, Instagram, and YouTube Shorts."
        ),
        estimated_roas=3.4,
        projected_pipeline=22100.0,
        generation_mode="fallback",
        created_at=now - timedelta(days=2),
    )
    db.add_all([c1, c2])
    db.flush()

    today = now.date()
    seed_posts = [
        SocialPost(
            campaign_id=c1.id,
            channel="LinkedIn",
            title="Why 14-Day Half-Life Decay Fixes Broken Lead Scoring",
            copy="Most CRMs still treat a 3-month-old ebook download like live buying intent. Here's how a 14-day half-life decay + log deal boost changes rep focus.",
            scheduled_date=(today - timedelta(days=1)).isoformat(),
            status="Published",
        ),
        SocialPost(
            campaign_id=c1.id,
            channel="X",
            title="Signal Velocity Thread: 6 High-Intent Events",
            copy="Demo request (+28) > Positive reply (+24) > Proposal open (+22) > Pricing view (+15). Stop treating email opens like buying intent.",
            scheduled_date=today.isoformat(),
            status="Scheduled",
        ),
        SocialPost(
            campaign_id=c1.id,
            channel="YouTube Shorts",
            title="60s Walkthrough: Signal-to-Revenue Loop",
            copy="Hook: Watch a pricing-page view trigger a live score jump from 58 to 84 and draft an objection-first LinkedIn follow-up in 4 seconds.",
            scheduled_date=(today + timedelta(days=1)).isoformat(),
            status="Scheduled",
        ),
        SocialPost(
            campaign_id=c2.id,
            channel="Instagram",
            title="Carousel: 4 Objections & Exact Follow-Up Scripts",
            copy="Slide 1: 'We're worried about migration lift.' Slide 2: Send a 45-minute zero-downtime rollout checklist instead of a generic check-in.",
            scheduled_date=(today + timedelta(days=2)).isoformat(),
            status="Scheduled",
        ),
        SocialPost(
            campaign_id=c2.id,
            channel="LinkedIn",
            title="AI Marketing Ops: Campaign to Planner Automation",
            copy="Why keep ad copy in Google Docs? Our Campaign Generator ships 3 hooks and drops 3 ready-to-publish posts directly into the queue.",
            scheduled_date=(today + timedelta(days=4)).isoformat(),
            status="Draft",
        ),
        SocialPost(
            campaign_id=c2.id,
            channel="X",
            title="Founder Note: Weighted Revenue Forecasting",
            copy="Weighted forecast shouldn't ignore lead decay. Blend stage probability with live intent score to catch silent pipeline slippage early.",
            scheduled_date=(today + timedelta(days=5)).isoformat(),
            status="Draft",
        ),
    ]
    db.add_all(seed_posts)
    db.commit()
    return True
