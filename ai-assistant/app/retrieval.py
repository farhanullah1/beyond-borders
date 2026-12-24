"""Retrieval: find the platform records most relevant to a question.

Uses PostgreSQL full-text search over the platform's own tables, so answers are grounded in
data the team controls. Every query is parameterised; user text never becomes SQL.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Any, Callable, Iterable

COUNTRY_ALIASES = {
    "germany": "Germany", "german": "Germany", "deutschland": "Germany",
    "italy": "Italy", "italian": "Italy",
    "hungary": "Hungary", "hungarian": "Hungary",
    "china": "China", "chinese": "China",
    "united states": "United States", "usa": "United States", "us": "United States", "america": "United States",
    "united kingdom": "United Kingdom", "uk": "United Kingdom", "britain": "United Kingdom", "england": "United Kingdom",
    "scotland": "United Kingdom", "british": "United Kingdom",
    "canada": "Canada", "canadian": "Canada",
    "australia": "Australia", "australian": "Australia",
    "türkiye": "Türkiye", "turkiye": "Türkiye", "turkey": "Türkiye", "turkish": "Türkiye",
    "south korea": "South Korea", "korea": "South Korea", "korean": "South Korea",
    "japan": "Japan", "japanese": "Japan",
    "france": "France", "french": "France",
    "netherlands": "Netherlands", "holland": "Netherlands", "dutch": "Netherlands",
    "sweden": "Sweden", "swedish": "Sweden",
    "ireland": "Ireland", "irish": "Ireland",
    "finland": "Finland", "finnish": "Finland",
    "malaysia": "Malaysia", "malaysian": "Malaysia",
}


@dataclass
class Doc:
    kind: str                 # country | scholarship | visa | guide_step | university
    title: str
    text: str
    link: str                 # page on our site
    source_url: str | None    # official source, if any
    verified: bool            # True only if a person has verified it
    score: float = 0.0
    meta: dict[str, Any] = field(default_factory=dict)


def detect_countries(question: str, known: Iterable[str] = ()) -> list[str]:
    """Countries named in the question: common names and adjectives first, then any other
    destination the admins have added (`known` holds the names in the database)."""
    q = question.lower()
    found: list[str] = []
    for alias, name in COUNTRY_ALIASES.items():
        if re.search(rf"\b{re.escape(alias)}\b", q) and name not in found:
            found.append(name)
    for name in known:
        if name and name not in found and re.search(rf"\b{re.escape(name.lower())}\b", q):
            found.append(name)
    return found


def clean_question(question: str, max_len: int = 500) -> str:
    """Trim and strip control characters before the text goes into a search."""
    q = re.sub(r"[\x00-\x1f\x7f]+", " ", question or "")
    return re.sub(r"\s+", " ", q).strip()[:max_len]


# Each source: SQL returning (title, text, link, source_url, verified, score, country, facts),
# where facts is a small JSON object of key fields used for answers without an AI model.
# %(q)s is the search text; %(countries)s the detected countries (may be empty).
SOURCES: dict[str, str] = {
    "country": """
        SELECT c.name, concat_ws(' ', c.tagline, c.overview, c.tuition_summary, c.tuition_notes,
                 c.living_cost_summary, c.language_requirements, c.english_requirements,
                 c.part_time_work, c.post_study_work, c.visa_summary, c.scholarship_summary),
               '/countries/' || c.slug, c.official_source_url,
               (c.last_verified_at IS NOT NULL AND (c.next_review_date IS NULL OR c.next_review_date >= CURRENT_DATE)),
               ts_rank(to_tsvector('english', concat_ws(' ', c.name, c.overview, c.tuition_summary, c.tuition_notes,
                 c.living_cost_summary, c.part_time_work, c.post_study_work, c.visa_summary, c.scholarship_summary)),
                 bb_query(%(q)s))
                 + CASE WHEN c.name = ANY(%(countries)s) THEN 0.5 ELSE 0 END,
               c.name,
               jsonb_build_object('Tuition', c.tuition_summary, 'Living costs', c.living_cost_summary,
                 'Work while studying', left(c.part_time_work, 230), 'After graduation', left(c.post_study_work, 230))
        FROM countries c WHERE c.is_active
    """,
    "scholarship": """
        SELECT s.name, concat_ws(' ', s.funding_organization, s.degree_level, s.scholarship_category,
                 s.financial_coverage_summary, s.monthly_stipend, s.tuition_fee_coverage,
                 'Opens ' || s.opening_date || ', closes ' || s.closing_date || '.',
                 'Eligibility: nationalities ' || coalesce(e.eligible_nationalities::text, '') ||
                 ', minimum CGPA ' || coalesce(e.min_cgpa::text, 'not stated') ||
                 ', English: ' || coalesce(e.english_requirement_type, 'not stated'), e.additional_notes),
               '/scholarships/' || s.id, s.official_application_url,
               (s.last_verified_at IS NOT NULL AND (s.next_review_date IS NULL OR s.next_review_date >= CURRENT_DATE)),
               ts_rank(to_tsvector('english', concat_ws(' ', s.name, s.funding_organization, s.country,
                 s.degree_level, s.scholarship_category, s.financial_coverage_summary, e.additional_notes)),
                 bb_query(%(q)s))
                 + CASE WHEN s.country = ANY(%(countries)s) THEN 0.3 ELSE 0 END
                 - CASE WHEN s.closing_date < CURRENT_DATE THEN 1 ELSE 0 END,
               s.country,
               jsonb_build_object('Status', CASE WHEN s.closing_date < CURRENT_DATE THEN 'Closed (deadline passed)'
                   WHEN s.opening_date > CURRENT_DATE THEN 'Opens ' || to_char(s.opening_date, 'DD Mon YYYY')
                   ELSE 'Open now' END,
                 'Covers', left(s.financial_coverage_summary, 230), 'Level', s.degree_level,
                 'Applications', to_char(s.opening_date, 'DD Mon YYYY') || ' to ' || to_char(s.closing_date, 'DD Mon YYYY'),
                 'Minimum CGPA', e.min_cgpa::text)
        FROM scholarships s LEFT JOIN scholarship_eligibility e ON e.scholarship_id = s.id
        WHERE s.is_published
    """,
    "visa": """
        SELECT v.country || ': ' || v.visa_title, concat_ws(' ', v.financial_type, v.financial_amount_formatted,
                 v.financial_details, 'Processing: ' || v.processing_time, 'Apply at: ' || v.embassy_name,
                 v.part_time_work, v.post_study_work, v.health_insurance),
               '/visa/' || lower(v.country_code), v.official_source_url,
               (v.last_verified_at IS NOT NULL AND (v.next_review_date IS NULL OR v.next_review_date >= CURRENT_DATE)),
               ts_rank(to_tsvector('english', concat_ws(' ', v.country, v.visa_title, v.financial_type,
                 v.financial_details, v.processing_time, v.embassy_name, v.health_insurance, v.arrival_procedures)),
                 bb_query(%(q)s))
                 + CASE WHEN v.country = ANY(%(countries)s) THEN 0.5 ELSE 0 END,
               v.country,
               jsonb_build_object('Visa', v.visa_title, 'Money to show', v.financial_amount_formatted,
                 'Processing time', v.processing_time, 'Where to apply', v.embassy_name, 'Work while studying', v.part_time_work)
        FROM visa_guides v
    """,
    "guide_step": """
        SELECT g.title || ', step ' || st.step_number || ': ' || st.title, concat_ws(' ', st.summary, st.details),
               '/guides/' || g.slug, g.official_source_url,
               (g.last_verified_at IS NOT NULL AND (g.next_review_date IS NULL OR g.next_review_date >= CURRENT_DATE)),
               ts_rank(to_tsvector('english', concat_ws(' ', st.title, st.summary, st.details)),
                 bb_query(%(q)s))
                 + CASE WHEN c.name = ANY(%(countries)s) THEN 0.2 ELSE 0 END,
               c.name,
               jsonb_build_object('Time needed', st.estimated_time)
        FROM guide_steps st JOIN application_guides g ON g.id = st.guide_id
        LEFT JOIN countries c ON c.id = g.country_id
        WHERE g.is_active
    """,
    "university": """
        SELECT u.name, concat_ws(' ', u.name, 'is in', u.city, u.country || '.'),
               '/universities/' || u.id, u.official_website, false,
               ts_rank(to_tsvector('english', concat_ws(' ', u.name, u.city, u.country)),
                 bb_query(%(q)s))
                 + CASE WHEN u.country = ANY(%(countries)s) THEN 0.1 ELSE 0 END,
               u.country,
               jsonb_build_object('City', u.city, 'Country', u.country, 'Website', u.official_website)
        FROM universities u
    """,
}

MIN_SCORE = 0.035

# Words that show what kind of record a question is about. A match nudges that kind up.
INTENTS: dict[str, re.Pattern[str]] = {
    "university": re.compile(r"\b(universit(y|ies)|college|campus|institutes?)\b", re.I),
    "scholarship": re.compile(r"\b(scholarships?|funding|funded|stipend|grant|daad|csc|fulbright|hungaricum|fee waiver)\b", re.I),
    "visa": re.compile(r"\b(visa|blocked account|sperrkonto|embassy|proof of funds|residence permit|i-20|sevis)\b", re.I),
    "guide_step": re.compile(r"\b(steps?|how (do|to) i apply|process|documents?|aps|attest(ation|ed)?|deadline)\b", re.I),
}
INTENT_BOOST = 0.4


def detect_intents(question: str) -> set[str]:
    return {kind for kind, pattern in INTENTS.items() if pattern.search(question)}

# "Any of these words" query built by PostgreSQL itself: plainto_tsquery drops stop words and
# special characters, then the ANDs become ORs. User text is never parsed by our own code.
TSQUERY = "replace(plainto_tsquery('english', {p})::text, '&', '|')::tsquery"


def _text(v: Any) -> str | None:
    """Some database setups return text as bytes; always hand back a normal string."""
    if v is None:
        return None
    if isinstance(v, (bytes, bytearray, memoryview)):
        return bytes(v).decode("utf-8", errors="replace")
    return str(v)


def _facts(value: Any) -> dict[str, str]:
    """Key fields as clean text, dropping empty ones. Accepts a dict or JSON text."""
    if isinstance(value, (str, bytes, bytearray)):
        import json

        try:
            value = json.loads(value)
        except ValueError:
            return {}
    if not isinstance(value, dict):
        return {}
    return {str(k): _text(v).strip() for k, v in value.items() if v is not None and _text(v).strip()}


def rows_to_docs(kind: str, rows: Iterable[tuple]) -> list[Doc]:
    docs = []
    for row in rows:
        title, text, link, source_url, verified, score, country = row[:7]
        if score is None or score < MIN_SCORE:
            continue
        facts = _facts(row[7]) if len(row) > 7 else {}
        docs.append(Doc(kind=kind, title=_text(title) or "", text=(_text(text) or "")[:1500], link=_text(link) or "/",
                        source_url=_text(source_url), verified=bool(verified), score=float(score),
                        meta={"country": _text(country), "facts": facts}))
    return docs


def rank(docs: list[Doc], limit: int) -> list[Doc]:
    """Best first, at most `limit`, and no more than 3 from one kind so answers stay balanced."""
    out: list[Doc] = []
    per_kind: dict[str, int] = {}
    for d in sorted(docs, key=lambda d: d.score, reverse=True):
        if per_kind.get(d.kind, 0) >= 3:
            continue
        out.append(d)
        per_kind[d.kind] = per_kind.get(d.kind, 0) + 1
        if len(out) >= limit:
            break
    return out


def retrieve(question: str, connect: Callable[[], Any], limit: int = 6) -> list[Doc]:
    """Search every source and return the best matches. `connect` returns a psycopg connection."""
    q = clean_question(question)
    if not q:
        return []
    intents = detect_intents(q)
    found: list[Doc] = []
    with connect() as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT name FROM countries WHERE is_active")
            known = [_text(r[0]) or "" for r in cur.fetchall()]
            params = {"q": q, "countries": detect_countries(q, known)}
            for kind, sql in SOURCES.items():
                query = sql.replace("bb_query(%(q)s)", TSQUERY.format(p="%(q)s"))
                cur.execute(f"SELECT * FROM ({query}) t(title, text, link, source_url, verified, score, country, facts) "
                            "ORDER BY score DESC LIMIT 5", params)
                docs = rows_to_docs(kind, cur.fetchall())
                if kind in intents:
                    for d in docs:
                        d.score += INTENT_BOOST
                found.extend(docs)
    return rank(found, limit)


def focus_docs(docs: list[Doc], question: str, limit: int = 3) -> list[Doc]:
    """For answers without an AI model: if the question names a country, keep only records about
    that country (when there are any), and show just the few best ones."""
    wanted = set(detect_countries(question))
    if wanted:
        inside = [d for d in docs if (d.meta or {}).get("country") in wanted]
        if inside:
            docs = inside
    return docs[:limit]
