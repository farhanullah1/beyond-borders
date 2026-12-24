"""Beyond Borders' own records as plain Python data.

Used for answers that come straight from the database (no AI model needed) and for facts that
have to be worked out across records, such as the cheapest country or the longest stay after
graduating. The tables are small, so they are read whole and kept for two minutes.
"""
from __future__ import annotations

import datetime as dt
import logging
import threading
import time
from dataclasses import dataclass, field
from decimal import Decimal
from typing import Any, Callable

log = logging.getLogger("beyond_borders.ai")


@dataclass
class Knowledge:
    countries: list[dict] = field(default_factory=list)     # active countries, each with "intakes"
    visas: list[dict] = field(default_factory=list)         # visa guides, each with "checklist"
    scholarships: list[dict] = field(default_factory=list)  # published scholarships, each with "eligibility"
    universities: list[dict] = field(default_factory=list)
    guides: list[dict] = field(default_factory=list)        # application guides, each with "steps" and "country"

    def country(self, name: str | None) -> dict | None:
        return next((c for c in self.countries if c.get("name") == name), None)

    def visa(self, country: str | None) -> dict | None:
        return next((v for v in self.visas if v.get("country") == country), None)

    def universities_in(self, country: str) -> list[dict]:
        return [u for u in self.universities if u.get("country") == country]

    def guide_for(self, country: str | None) -> dict | None:
        """The country's application guide, or the general one."""
        if country:
            found = next((g for g in self.guides if g.get("country") == country), None)
            if found:
                return found
        return next((g for g in self.guides if not g.get("country")), None)

    @property
    def names(self) -> list[str]:
        return [c["name"] for c in self.countries if c.get("name")]


def _clean(value: Any) -> Any:
    """Database values as plain JSON-like Python values (dates become YYYY-MM-DD)."""
    if isinstance(value, dt.datetime):
        return value.date().isoformat()
    if isinstance(value, dt.date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, (bytes, bytearray, memoryview)):
        return bytes(value).decode("utf-8", errors="replace")
    return value


def _rows(cur: Any, *queries: str) -> list[dict]:
    """Rows of the first query that works, as dicts. Older databases may lack a table or
    column, so each alternative is tried in turn and an empty list means none worked."""
    for sql in queries:
        try:
            cur.execute(sql)
        except Exception as exc:  # noqa: BLE001 - try the next form of the query
            log.info("knowledge query skipped: %s", str(exc).splitlines()[0][:160])
            continue
        cols = [c.name for c in cur.description]
        return [{k: _clean(v) for k, v in zip(cols, row)} for row in cur.fetchall()]
    return []


def load_knowledge(connect: Callable[[], Any]) -> Knowledge:
    """Read every table the direct answers use. `connect` returns a psycopg connection."""
    with connect() as conn:
        conn.autocommit = True  # a failed alternative query must not abort the others
        with conn.cursor() as cur:
            countries = _rows(cur, "SELECT * FROM countries WHERE is_active ORDER BY display_order, name",
                              "SELECT * FROM countries ORDER BY name")
            intakes = _rows(cur, "SELECT * FROM country_intakes ORDER BY country_id, display_order, id")
            visas = _rows(cur, "SELECT * FROM visa_guides ORDER BY country")
            checklist = _rows(cur, "SELECT * FROM visa_checklist_items ORDER BY visa_guide_id, display_order, id")
            scholarships = _rows(cur, "SELECT * FROM scholarships WHERE is_published ORDER BY closing_date, id",
                                 "SELECT * FROM scholarships ORDER BY closing_date, id")
            eligibility = _rows(cur, "SELECT * FROM scholarship_eligibility")
            universities = _rows(cur, "SELECT id, name, country, city, official_website FROM universities ORDER BY country, name")
            guides = _rows(cur, "SELECT g.*, c.name AS country FROM application_guides g "
                                "LEFT JOIN countries c ON c.id = g.country_id WHERE g.is_active ORDER BY g.display_order, g.id",
                           "SELECT g.*, c.name AS country FROM application_guides g LEFT JOIN countries c ON c.id = g.country_id "
                           "ORDER BY g.id")
            steps = _rows(cur, "SELECT id, guide_id, step_number, title, summary, estimated_time, is_optional "
                               "FROM guide_steps ORDER BY guide_id, step_number")

    by_country: dict[Any, list[dict]] = {}
    for i in intakes:
        by_country.setdefault(i.get("country_id"), []).append(i)
    for c in countries:
        c["intakes"] = by_country.get(c.get("id"), [])

    by_visa: dict[Any, list[dict]] = {}
    for item in checklist:
        by_visa.setdefault(item.get("visa_guide_id"), []).append(item)
    for v in visas:
        v["checklist"] = by_visa.get(v.get("id"), [])

    elig = {e.get("scholarship_id"): e for e in eligibility}
    for s in scholarships:
        s["eligibility"] = elig.get(s.get("id")) or {}

    by_guide: dict[Any, list[dict]] = {}
    for st in steps:
        by_guide.setdefault(st.get("guide_id"), []).append(st)
    for g in guides:
        g["steps"] = by_guide.get(g.get("id"), [])

    return Knowledge(countries=countries, visas=visas, scholarships=scholarships, universities=universities, guides=guides)


class KnowledgeCache:
    """Calls load_knowledge at most every `ttl` seconds. If the database is down, the last
    good copy is used (or an empty one), and loading is tried again 15 seconds later."""

    def __init__(self, connect: Callable[[], Any], ttl: float = 120.0):
        self._connect = connect
        self.ttl = ttl
        self._kb: Knowledge | None = None
        self._at = 0.0
        self._lock = threading.Lock()

    def _fresh(self) -> bool:
        return self._kb is not None and time.monotonic() - self._at < self.ttl

    def __call__(self) -> Knowledge:
        if self._fresh():
            return self._kb  # type: ignore[return-value]
        with self._lock:
            if self._fresh():
                return self._kb  # type: ignore[return-value]
            try:
                self._kb = load_knowledge(self._connect)
                self._at = time.monotonic()
            except Exception:  # noqa: BLE001
                log.exception("could not load records for direct answers")
                self._kb = self._kb or Knowledge()
                self._at = time.monotonic() - self.ttl + 15
            return self._kb
