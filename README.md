# PulseLedger AI

**PulseLedger AI** is a full-stack B2B Business Growth & Marketing Automation Platform powered by FastAPI, SQLAlchemy, SQLite, React, Tailwind CSS, and the official Google `google-genai` SDK (`gemini-4-hydrogen` with automatic deterministic fallback).

---

## Architecture & Tech Stack

```
pulseledger-ai/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example          # GEMINI_API_KEY and GEMINI_MODEL configuration
│   ├── requirements.txt      # FastAPI, Uvicorn, SQLAlchemy, Pydantic, google-genai
│   ├── database.py           # SQLite engine (backend/growth_engine.db) & session factory
│   ├── models.py             # Lead, LeadEvent, FollowUp, ContentItem, Campaign, SocialPost
│   ├── scoring.py            # Deterministic 14-day half-life decay + log deal-value engine
│   ├── gemini_service.py     # google-genai structured output client + context-aware fallback
│   ├── seed.py               # Auto-seeds 8 leads, events, followups, content, 2 campaigns, 6 posts
│   └── main.py               # FastAPI app, lifespan seeding, CORS, all REST endpoints
└── frontend/
    ├── package.json
    ├── vite.config.js        # Dev proxy /api -> http://127.0.0.1:8000
    ├── tailwind.config.js
    └── src/
        ├── api.js
        ├── utils.js
        ├── App.jsx
        └── components/
            ├── Sidebar.jsx
            ├── AnalyticsDashboard.jsx
            ├── LeadPipeline.jsx
            ├── LeadScoringView.jsx
            ├── FollowupAssistant.jsx
            ├── ContentStudio.jsx
            ├── SocialPlanner.jsx
            └── CampaignGenerator.jsx
```

---

## The Signal-to-Revenue Loop

PulseLedger AI connects marketing distribution, buyer intent capture, and revenue execution into a single closed loop:

1. **Social Planner & AI Campaign Generator** launch multi-channel campaigns across LinkedIn, X, Instagram, and YouTube Shorts, automatically pushing 3 scheduled posts directly into `social_posts`.
2. **Intelligent Lead Pipeline** captures inbound leads and logs timestamped buyer touchpoints (`demo_request`, `reply_positive`, `proposal_opened`, `pricing_view`, `email_open`, `stall`) alongside stage changes and recorded objections.
3. **Hybrid AI Lead Scoring** recalculates each lead's `5–99` score and `Hot / Warm / Cold` tier using deterministic intent decay math combined with plain-English AI rationale:
   - **Recency-Weighted Signal Velocity** with a **14-day half-life decay**:
     $$\text{decayed\_weight} = w_{\text{event}} \times 0.5^{\frac{\Delta t_{\text{days}}}{14}}$$
   - **Logarithmic Deal-Value Boost**:
     $$\text{value\_boost} = \min\left(20,\; 7.5 \cdot \log_{10}\left(\frac{\text{deal\_value}}{1000} + 1\right)\right)$$
   - **Inactivity Penalty** after 5 days without positive buyer interaction (for open deals) + stage alignment.
4. **Automated Follow-up Assistant** reads a lead's stage, deal value, score tier, and `last_objection` to generate tailored Email, WhatsApp, or LinkedIn outreach with recommended send windows and `Draft → Scheduled → Sent` workflow tracking.
5. **AI Content Marketing Studio** turns topics and target audiences into structured Blog Posts, Newsletters, Case Studies, and Social Posts stored in SQLite, with one-click scheduling into the Social Planner.
6. **Business Analytics Dashboard** computes live pipeline totals, score-blended weighted revenue forecasts, conversion rates, tier distribution, channel attribution, and clickable growth recommendations directly from SQLite.

---

## Graceful AI Fallback Behavior

`backend/gemini_service.py` loads `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-4-hydrogen`) from `backend/.env`.
- **With a valid key**: Calls `google.genai.Client().interactions.create(...)` with Pydantic JSON Schema structured output.
- **Without a key / offline / placeholder**: Automatically switches to context-aware deterministic templates so evaluators can clone and run every feature without API credentials or network access.

---

## Local Setup & Run Instructions

### 1. Backend (FastAPI + SQLite)

```bash
cd backend
python -m venv venv
```

Activate the virtual environment:
- **Windows (PowerShell)**: `.\venv\Scripts\Activate.ps1`
- **macOS / Linux**: `source venv/bin/activate`

Install dependencies and configure environment:

```bash
pip install -r requirements.txt
cp .env.example .env   # Optional: set GEMINI_API_KEY for live Gemini generation
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

On first startup, FastAPI automatically creates `backend/growth_engine.db` and runs `seed_if_empty()` to populate 8 B2B leads, touchpoint events, follow-up items, content library drafts, 2 campaigns, and 6 social posts.

### 2. Frontend (React + Vite + Tailwind CSS)

```bash
cd frontend
npm install
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). Vite proxies `/api/*` requests directly to `http://127.0.0.1:8000`.

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service health & active AI mode (`live_gemini` or `deterministic_fallback`) |
| `GET` | `/api/leads` | List leads with optional `search`, `stage`, and `tier` query filters |
| `POST` | `/api/leads` | Create a new lead and compute initial hybrid AI score |
| `GET` | `/api/leads/{id}` | Retrieve lead details and touchpoint event timeline |
| `PATCH` | `/api/leads/{id}` | Update lead stage, deal value, or objection and re-score |
| `POST` | `/api/leads/{id}/events` | Log a touchpoint event and trigger real-time score recalculation |
| `POST` | `/api/leads/{id}/score` | Force hybrid score & AI rationale recalculation |
| `GET` | `/api/followups` | List generated follow-ups (filterable by `lead_id` or `status`) |
| `POST` | `/api/followups/generate` | Generate tailored `Email`, `WhatsApp`, or `LinkedIn` follow-up |
| `PATCH` | `/api/followups/{id}` | Transition follow-up status (`Draft`, `Scheduled`, `Sent`) or edit copy |
| `GET` | `/api/content` | List saved drafts in the Content Library |
| `POST` | `/api/content/generate` | Generate structured Blog Post, Newsletter, Case Study, or Social Post |
| `POST` | `/api/content/{id}/to-planner` | Push a Content Library item into the Social Media Content Planner |
| `GET` | `/api/planner` | List social posts (filterable by `channel` and `status`) |
| `POST` | `/api/planner` | Create a scheduled social post manually |
| `PATCH` | `/api/planner/{id}` | Transition post status (`Draft → Scheduled → Published`) or reschedule |
| `DELETE` | `/api/planner/{id}` | Delete a social post |
| `GET` | `/api/campaigns` | List generated marketing campaigns |
| `POST` | `/api/campaigns/generate` | Generate 3 hooks, ad copy, ROAS, and auto-push 3 scheduled posts |
| `GET` | `/api/analytics` | Compute live KPIs, tier/stage/channel breakdowns, and recommendations |
