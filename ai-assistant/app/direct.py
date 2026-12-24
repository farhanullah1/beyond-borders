"""Answers written straight from Beyond Borders' records, without an AI model.

Each question is matched to a topic (work while studying, money for the visa, the cheapest
country, a named scholarship...) and answered from the exact fields for that topic, so every
question gets its own answer. A follow-up such as "and Canada?" reuses the last topic; a question
without a country uses the one asked about last, or the student's preferred destination.
With an AI model switched on, the same worked-out facts are handed to the model as context.
"""
from __future__ import annotations

import datetime as dt
import re
import unicodedata
from dataclasses import dataclass, field
from typing import Any, Iterable

from .knowledge import Knowledge
from .retrieval import COUNTRY_ALIASES

# ---------------------------------------------------------------------------- text helpers

_SPECIAL = str.maketrans({"ı": "i", "ß": "ss", "ø": "o", "æ": "ae", "ł": "l", "’": "'", "‘": "'"})


def fold(text: Any) -> str:
    """Lower case without accents, so "Türkiye", "TURKIYE" and "turkiye" all match."""
    text = unicodedata.normalize("NFKD", str(text or "").translate(_SPECIAL))
    return "".join(ch for ch in text if not unicodedata.combining(ch)).lower()


def _has(text: str, phrase: str) -> bool:
    return bool(re.search(rf"(?<![a-z0-9]){re.escape(phrase)}(?![a-z0-9])", text))


def clip(text: Any, limit: int) -> str:
    """At most `limit` characters, ending on a whole word."""
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    if len(text) <= limit:
        return text
    return text[:limit].rsplit(" ", 1)[0].rstrip(",;:(-–") + "…"


def sentences(text: Any, count: int = 2, limit: int = 340) -> str:
    """The first `count` sentences, at most `limit` characters."""
    text = re.sub(r"\s+", " ", str(text or "")).strip()
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z0-9(])", text)
    return clip(" ".join(parts[:count]), limit)


def _date(value: Any) -> dt.date | None:
    try:
        return dt.date.fromisoformat(str(value)[:10]) if value else None
    except ValueError:
        return None


def nice_date(value: Any) -> str:
    d = value if isinstance(value, dt.date) else _date(value)
    return f"{d.day} {d.strftime('%b %Y')}" if d else ""


def usd(amount: float, step: int = 100) -> str:
    """US dollars, rounded to `step` (yearly totals) or exact (monthly amounts: step=1)."""
    return f"${int(round(float(amount) / step) * step):,}"


def plural(n: int, word: str, many: str | None = None) -> str:
    return f"{n} {word if n == 1 else (many or word + 's')}"


def _similar(a: Any, b: Any) -> bool:
    """True if one text mostly repeats the other (so it isn't worth showing twice)."""
    wa, wb = set(re.findall(r"[a-z0-9]+", fold(a))), set(re.findall(r"[a-z0-9]+", fold(b)))
    if not wa or not wb:
        return True
    return len(wa & wb) / min(len(wa), len(wb)) > 0.6


_SCORE = re.compile(r"\b((?:IELTS|TOEFL|PTE|Duolingo)(?: Academic| iBT| English Test)?\s*(?:\d+(?:\.\d)?)(?:\s*[-–]\s*\d+(?:\.\d)?)?\+?)")


def bold_scores(text: str) -> str:
    return _SCORE.sub(r"**\1**", text)


_NUM_WORDS = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "nine": 9,
              "twelve": 12, "eighteen": 18}
_DURATION = re.compile(r"\b(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|nine|twelve|eighteen)[\s-]*(years?|months?)\b")


def months_in(text: Any) -> int:
    """The longest stay mentioned in a text, in months ("an 18-month permit" -> 18)."""
    best = 0.0
    for num, unit in _DURATION.findall(fold(text)):
        n = float(num) if num[0].isdigit() else _NUM_WORDS.get(num, 0)
        best = max(best, n * 12 if unit.startswith("year") else n)
    return int(best)


def months_label(months: int) -> str:
    if months and months % 12 == 0:
        return plural(months // 12, "year")
    return plural(months, "month")


def bold_durations(text: str) -> str:
    return re.sub(r"\b(\d+(?:\.\d+)?[\s-]*(?:years?|months?))\b", r"**\1**", text)


# ------------------------------------------------------------------------------ countries

_EXTRA_PLACES = {
    "american": "United States", "u.s.a": "United States", "the states": "United States",
    "wales": "United Kingdom", "london": "United Kingdom", "manchester": "United Kingdom", "edinburgh": "United Kingdom",
    "berlin": "Germany", "munich": "Germany", "hamburg": "Germany", "frankfurt": "Germany", "aachen": "Germany",
    "milan": "Italy", "rome": "Italy", "bologna": "Italy", "turin": "Italy", "padua": "Italy",
    "budapest": "Hungary", "debrecen": "Hungary", "szeged": "Hungary",
    "beijing": "China", "shanghai": "China", "new york": "United States", "boston": "United States",
    "toronto": "Canada", "vancouver": "Canada", "montreal": "Canada", "sydney": "Australia", "melbourne": "Australia",
    "istanbul": "Türkiye", "ankara": "Türkiye", "seoul": "South Korea", "tokyo": "Japan", "osaka": "Japan",
    "paris": "France", "lyon": "France", "amsterdam": "Netherlands", "rotterdam": "Netherlands", "delft": "Netherlands",
    "stockholm": "Sweden", "lund": "Sweden", "dublin": "Ireland", "helsinki": "Finland", "kuala lumpur": "Malaysia",
}
_NOT_COVERED = ["spain", "portugal", "poland", "austria", "belgium", "denmark", "norway", "switzerland", "new zealand",
                "singapore", "russia", "uae", "dubai", "saudi arabia", "qatar", "cyprus", "czech republic", "czechia",
                "estonia", "lithuania", "latvia", "romania", "greece", "taiwan", "thailand", "indonesia", "kazakhstan",
                "kyrgyzstan", "uzbekistan", "egypt", "iceland", "luxembourg", "slovakia", "slovenia", "croatia", "bulgaria"]


def find_countries(question: str, kb: Knowledge) -> list[str]:
    """Destinations named in the question, in the order they appear (only ones on the site)."""
    fq = fold(question)
    known = set(kb.names)
    hits: list[tuple[int, str]] = []

    def scan(alias: str, name: str) -> None:
        if name in known:
            m = re.search(rf"(?<![a-z]){re.escape(alias)}(?![a-z])", fq)
            if m:
                hits.append((m.start(), name))

    for alias, name in COUNTRY_ALIASES.items():
        if alias != "us":  # "us" is usually the pronoun; the country is matched below in capitals
            scan(fold(alias), name)
    for alias, name in _EXTRA_PLACES.items():
        scan(alias, name)
    for name in known:
        scan(fold(name), name)
    m = re.search(r"\b(US|USA|U\.S\.)(?![a-z])", question)
    if m and "United States" in known:
        hits.append((m.start(), "United States"))
    out: list[str] = []
    for _, name in sorted(hits):
        if name not in out:
            out.append(name)
    return out


def not_covered(question: str) -> str | None:
    fq = fold(question)
    return next((c.title() for c in _NOT_COVERED if _has(fq, c)), None)


def _country_words(kb: Knowledge) -> set[str]:
    words = {fold(k) for k in COUNTRY_ALIASES} | {fold(n) for n in kb.names}
    return words | {"pakistan", "pakistani", "europe", "european"}


# ---------------------------------------------------------------------------- scholarships

_GENERIC = set("""scholarship scholarships programme program the for and of in to at a an study studies student students
international foreign master masters phd doctoral degree award awards fund funds funding fully funded government
university universities research graduate postgraduate undergraduate global excellence joint course courses all
academic disciplines discipline bilateral embassy recommendation professionals professional education development
related regional scholars institute foundation tuition fee waiver free open opens new grant grants fellowship""".split())


def _singular(text: str) -> str:
    return re.sub(r"\bscholarships\b", "scholarship", text)


def _name_phrases(s: dict, country_words: set[str]) -> set[str]:
    name = _singular(fold(s.get("name")))
    base = re.split(r"\s+(?:-|–|\()", name)[0].strip()
    out = {name, base}
    out.update(x.strip() for x in re.findall(r"\(([^)]+)\)", name))
    out.update(x.strip() for x in re.findall(r"\(([^)]+)\)", fold(s.get("funding_organization"))))
    stripped = re.sub(r"\b(scholarship|programme|program|awards?|fellowships?|scholars|grants?)\b", " ", base)
    out.add(re.sub(r"\s+", " ", stripped).strip())
    words = [w for w in re.findall(r"[a-z][a-z'-]*", base)]
    for a, b in zip(words, words[1:]):  # "aga khan", "erasmus mundus", "gates cambridge"
        if a not in _GENERIC and b not in _GENERIC and not (a in country_words and b in country_words):
            out.add(f"{a} {b}")
    return {p for p in out if len(p) >= 3 and p not in country_words and p not in _GENERIC}


def _name_tokens(s: dict, country_words: set[str]) -> set[str]:
    out = set()
    for word in re.findall(r"[^\W\d_][\w'-]*", str(s.get("name") or "")):
        f = fold(word).strip("-'")
        if f in _GENERIC or f in country_words:
            continue
        if len(f) >= 5 or (word.isupper() and 3 <= len(word) <= 6):
            out.add(f)
    return out


def find_scholarships(question: str, kb: Knowledge) -> list[dict]:
    """Scholarships the question names ("Türkiye Scholarships", "DAAD", "Chevening"), best first."""
    fq = _singular(fold(question))
    cw = _country_words(kb)
    scored: list[tuple[int, dict]] = []
    for s in kb.scholarships:
        score = sum(len(p) for p in _name_phrases(s, cw) if _has(fq, p))
        score += sum(len(t) for t in _name_tokens(s, cw) if _has(fq, t))
        if score >= 3:
            scored.append((score, s))
    if not scored:
        return []
    scored.sort(key=lambda x: -x[0])
    top = scored[0][0]
    return [s for score, s in scored if score >= max(3, top * 0.75)][:4]


_OPEN_NATIONALITY = re.compile(r"\b(all|any|international|developing|partner|eligible|non-eu|commonwealth|foreign|worldwide)\b")


def open_to_pakistan(s: dict) -> bool:
    nats = (s.get("eligibility") or {}).get("eligible_nationalities") or []
    if isinstance(nats, str):
        nats = [nats]
    if not nats:
        return True
    return any("pakistan" in fold(n) or _OPEN_NATIONALITY.search(fold(n)) for n in nats)


def status_of(s: dict, today: dt.date) -> str:
    opens, closes = _date(s.get("opening_date")), _date(s.get("closing_date"))
    if closes and closes < today:
        return "closed"
    if opens and opens > today:
        return "upcoming"
    return "open"


def when_text(s: dict, today: dt.date) -> str:
    st = status_of(s, today)
    if st == "closed":
        return f"closed on {nice_date(s.get('closing_date'))}"
    if st == "upcoming":
        return f"opens {nice_date(s.get('opening_date'))}, closes {nice_date(s.get('closing_date'))}"
    return f"open now, closes {nice_date(s.get('closing_date'))}"


def _sort_key(s: dict, today: dt.date) -> tuple:
    st = status_of(s, today)
    key_date = s.get("closing_date") if st == "open" else s.get("opening_date")
    return (0 if st == "open" else 1, str(key_date or ""))


# ------------------------------------------------------------------------------- topics

def _rx(pattern: str) -> re.Pattern[str]:
    return re.compile(pattern)


R: dict[str, re.Pattern[str]] = {
    "greeting": _rx(r"^\W*(hi+|hello+|hey+|salam|salaam|assalam\w*( o alaikum| alaikum| u alaikum)?|aoa|good (morning|afternoon|evening|night)"
                    r"|thanks?( you| a lot| so much)?|thank u|thx|shukriya|jazak\w*( allah)?( khair)?|ok(ay)?|nice|great|cool|perfect)\W*$"),
    "thanks": _rx(r"\b(thanks?|thank u|thx|shukriya|jazak\w*)\b"),
    "about": _rx(r"\b(what can you do|who are you|what (do|can) you (know|help with|answer)|how (do|can) you help|what (should|can) i ask|help me)\b"),
    "for_me": _rx(r"\b(for me|my profile|match(es|ing)? (for )?(me|my)|my match(es)?|(am i|i am|i'm) eligible|eligible for me|do i qualify|can i qualify"
                  r"|suits? me|suitable for me|should i apply|best (for|fit for) me|my chances?|(can|could|should) i (get|apply for|win)( a| any)? scholarship)\b"),
    "compare": _rx(r"\b(compare|comparison|versus|vs\.?|difference between|better than|which (one )?is better|better for)\b"),
    "best_country": _rx(r"\b(best|top|good|recommend\w*|suggest\w*|ideal|right) (study )?(country|countries|destinations?|place)\b"
                        r"|\bwhich (country|destination) (should|is best|is good)\b|\bwhere should i (study|go)\b"),
    "funds": _rx(r"\b(blocked account|sperrkonto|proof of funds?|bank (balance|statement|account)|show(ing)? (money|funds|balance)"
                 r"|how much (money|funds?|balance)|financial (requirements?|proof|evidence|documents?)|funds? (required|needed|to show)"
                 r"|maintenance (funds?|requirement)|gic|money (do|should) i (need|have|show))\b"),
    "post": _rx(r"(after (i )?(graduat\w*|finish\w*|complet\w*|my (degree|studies|study|masters?|bachelors?|phd))|post[- ]?(study|graduation|grad)\b"
                r"|\bpsw\b|graduate (route|visa|programme)|stay[- ]?back|stay (and|to) work|work after|\bpgwp\b|\bopt\b|job[- ]?seek\w*"
                r"|(look|search)(ing)? for (a )?(job|work) after|settle (there|abroad|in)|permanent residen\w*|\bpr\b)"),
    "work": _rx(r"\b(part[- ]?time|work(ing)? (while|during|alongside|and) (i )?(am |i'm )?(study\w*|my studies|university|uni)|work(ing)? hours"
                r"|hours (a|per) (week|fortnight)|jobs? (while|during|for students)|earn (money )?(while|during)|can (i|students) (work|do a job|get a job|earn)"
                r"|allowed to work|student jobs?)\b"),
    "no_test": _rx(r"\b(without|no|skip|waive\w*|exempt\w*|instead of|alternative to|(don'?t|do not|doesn'?t|does not|not) (need|require|ask for))\b[^?.]*\b(ielts|toefl|pte|duolingo|english test)\b"
                   r"|\b(ielts|toefl|pte|english test)\b[^?.]*\b(not (required|needed|necessary|compulsory|mandatory)|waive\w*|exempt\w*)\b"),
    "language": _rx(r"\b(ielts|toefl|pte|duolingo|det|english (tests?|requirements?|proficiency|level|scores?|certificate)|language (tests?|requirements?|courses?|of instruction)"
                    r"|moi|medium of instruction|testdaf|dsh|goethe|(german|french|italian|turkish|chinese|japanese|korean|swedish|finnish|dutch|hungarian) language"
                    r"|learn (german|french|italian|turkish|chinese|japanese|korean)|hsk|jlpt|topik|taught in english|english[- ]taught)\b"),
    "education": _rx(r"\b(how long|duration|how many years)\b.*\b(degree|masters?|bachelors?|phd|programmes?|programs?|courses?|bs|ms)\b"
                     r"|\b(education system|degree (types|structure)|types of degrees)\b"),
    "visa_time": _rx(r"\b(how long|processing time|how many (days|weeks|months)|how much time|takes? (long|to process)|waiting time|decision time|how (fast|quickly|soon))\b"),
    "visa_where": _rx(r"\b(where (do|can|should|to) (i )?(apply|submit)|which embassy|embassy|consulate|vfs|appointments?|biometrics?|visa interview)\b"),
    "insurance": _rx(r"\b(health insurance|insurance|medical cover\w*|ihs|oshc)\b"),
    "docs": _rx(r"\b(documents?|checklist|papers?|requirements?|what do i need|what is needed|what's needed)\b"),
    "scholar": _rx(r"\b(scholarships?|funding|funded|stipends?|grants?|fellowships?|financial aid|fee waivers?|bursar\w*)\b"),
    "cheapest": _rx(r"\b(cheap(est|er)?|affordable|low[- ]?cost|lowest|least expensive|inexpensive|budget|free (tuition|education|study|universit\w*)"
                    r"|tuition[- ]free|no tuition|without (tuition|fees))\b"),
    "intake": _rx(r"\b(intakes?|semesters?|sessions?|when (does|do|can|should|will) (i |we )?(the )?(semester|classes|studies|study|course|admissions?|applications?|apply|start)"
                  r"|application (window|period|dates?)|admissions? (open|deadline|dates?)|start dates?|deadlines?)\b"),
    "living": _rx(r"\b(living (costs?|expenses?)|cost of living|rent|accommodation|hostel|dorm\w*|monthly (expenses?|costs?|budget)|groceries|expenses|per month)\b"),
    "tuition": _rx(r"\b(tuition|fees?|costs?|how much (does|is|will|would) (it|studying|study|a degree)|price|expensive|afford)\b"),
    "unis": _rx(r"\b(universit(y|ies)|unis?|colleges?|institutes?|campus(es)?|where (to|can i|should i) study|rankings?|ranked)\b"),
    "steps": _rx(r"\b(how (do|can|should|to) (i )?(apply|start|begin|get (an )?admission)|application (process|steps|procedure)|steps?|process|procedure"
                 r"|get (an )?admission|admission process|roadmap|timeline)\b"),
    "visa": _rx(r"\b(visa|study permit|student permit|residence permit|student pass|immigration)\b"),
    "when": _rx(r"\b(when|deadline|last date|open(s|ing)?|close(s|d)?|closing|due|dates?|start(s|ing)?)\b"),
    "cover": _rx(r"\b(cover(s|ed|age)?|stipend|pay(s)?|amount|benefits?|includ\w*|allowance|how much|value|worth)\b"),
    "elig": _rx(r"\b(eligib\w*|requirements?|criteria|cgpa|gpa|grades?|marks|who can (apply|get)|qualif\w*|age limit|ielts|toefl)\b"),
    "apply": _rx(r"\b(how (do|can|to) (i )?apply|apply(ing)? (for|to) it|application (process|procedure)|procedure|portal)\b"),
    "global": _rx(r"\b(which|what|where) (countr(y|ies)|destinations?|places?)\b|\bcountries\b|\bany country\b|\bwhere can i\b|\ball (the )?countries\b"
                  r"|\beach country\b|\bdestinations\b"),
    "there": _rx(r"(?<!\bis )(?<!\bare )\b(there|that country|this country)\b(?! (is|are|any)\b)"),
    "subject": _rx(r"\b(computer science|cs|software|ai|artificial intelligence|data science|engineering|medicine|mbbs|business|mba|economics|law|physics"
                   r"|chemistry|biology|mathematics|maths|architecture|pharmacy|nursing)\b"),
}

# Topics answered country by country (the rest are lists, named scholarships or small talk).
COUNTRY_TOPICS = {"funds", "post", "work", "language", "no_test", "education", "visa_time", "visa_where", "insurance",
                  "visa_docs", "visa", "intake", "living", "cost", "universities", "steps", "snapshot"}


def topic_of(fq: str, named: list[dict], countries: list[str]) -> str | None:
    """The topic of a folded question, most specific first."""
    if R["greeting"].match(fq):
        return "greeting"
    if named:
        return "scholarship"
    if R["best_country"].search(fq) and not countries and not R["scholar"].search(fq):
        return "best_country"
    if R["for_me"].search(fq):
        return "for_me"
    specific = ("funds", "post", "work", "language", "visa_time", "visa_where", "insurance")
    if len(countries) >= 2 and (R["compare"].search(fq) or re.search(r"\bor\b", fq)) and not any(R[k].search(fq) for k in specific):
        return "compare"
    for key in ("funds", "post", "work"):
        if R[key].search(fq):
            return key
    if R["scholar"].search(fq) and (R["no_test"].search(fq) or R["language"].search(fq)):
        return "scholarships"
    if R["no_test"].search(fq):
        return "no_test"
    if R["language"].search(fq):
        return "language"
    if R["education"].search(fq) and not R["visa"].search(fq):
        return "education"
    if R["visa_time"].search(fq) and (R["visa"].search(fq) or not R["steps"].search(fq)):
        return "visa_time"
    if R["visa_where"].search(fq):
        return "visa_where"
    if R["insurance"].search(fq):
        return "insurance"
    if R["visa"].search(fq) and R["docs"].search(fq):
        return "visa_docs"
    if R["scholar"].search(fq):
        return "scholarships"
    if R["cheapest"].search(fq):
        return "compare" if len(countries) >= 2 else "cheapest"
    if R["intake"].search(fq):
        return "intake"
    if R["living"].search(fq):
        return "living"
    if R["tuition"].search(fq):
        return "cost"
    if R["visa"].search(fq):
        return "visa"
    if R["unis"].search(fq):
        return "universities"
    if R["steps"].search(fq) or R["docs"].search(fq):
        return "steps"
    if R["about"].search(fq) and not countries:
        return "about"
    return None


# -------------------------------------------------------------------------------- answers

@dataclass
class Direct:
    text: str
    sources: list[dict] = field(default_factory=list)  # {title, link, source_url, verified}
    topic: str | None = None
    countries: list[str] = field(default_factory=list)
    answered: bool = True       # False: nothing in the records answers this question directly
    for_me: bool = False        # the answer is about the student's own scholarship matches


CHECK_LINE = "Confirm on the official page (linked below) before you pay or apply."


class _Answerer:
    def __init__(self, question: str, kb: Knowledge, history: Iterable[dict], profile_facts: Iterable[str],
                 matches: list[dict], today: dt.date):
        self.q = re.sub(r"\s+", " ", question or "").strip()
        self.fq = fold(self.q)
        self.kb = kb
        self.today = today
        self.matches = matches
        self.sources: list[dict] = []
        self.named = find_scholarships(self.q, kb)
        self.countries = find_countries(self.q, kb)
        self.topic = topic_of(self.fq, self.named, self.countries)
        self.used_preferred = False

        prev = next((t.get("content", "") for t in reversed(list(history)) if t.get("role") == "user"), "")
        self.prev_countries = find_countries(prev, kb) if prev else []
        if self.topic is None and self.countries and prev:
            # "And Canada?" / "What about Italy?": same question as before, for another country.
            prev_topic = topic_of(fold(prev), [], self.prev_countries)
            if prev_topic in COUNTRY_TOPICS | {"compare"}:
                self.topic = prev_topic
        self.preferred = None
        for fact in profile_facts:
            m = re.match(r"\s*Preferred destination:\s*(.+)$", str(fact))
            if m:
                found = find_countries(m.group(1), kb)
                self.preferred = found[0] if found else None

    # ----- sources

    def _verified(self, rec: dict) -> bool:
        if not rec.get("last_verified_at"):
            return False
        nxt = _date(rec.get("next_review_date"))
        return nxt is None or nxt >= self.today

    def _add(self, title: str, link: str, source_url: Any, verified: bool) -> None:
        if link and all(s["link"] != link for s in self.sources):
            self.sources.append({"title": title, "link": link, "source_url": source_url or None, "verified": verified})

    def src_country(self, c: dict) -> None:
        self._add(c["name"], f"/countries/{c.get('slug') or fold(c['name']).replace(' ', '-')}", c.get("official_source_url"), self._verified(c))

    def src_visa(self, v: dict) -> None:
        self._add(f"{v['country']} visa guide", f"/visa/{str(v.get('country_code') or '').lower()}", v.get("official_source_url"), self._verified(v))

    def src_scholarship(self, s: dict) -> None:
        self._add(s["name"], f"/scholarships/{s.get('id')}", s.get("official_application_url"), self._verified(s))

    def src_guide(self, g: dict) -> None:
        self._add(g.get("title") or "Application guide", f"/guides/{g.get('slug')}", g.get("official_source_url"), self._verified(g))

    def src_university(self, u: dict) -> None:
        self._add(u["name"], f"/universities/{u.get('id')}", u.get("official_website"), False)

    # ----- which countries an answer is about

    def targets(self) -> list[dict]:
        names = self.countries
        if not names and not R["global"].search(self.fq):
            if self.prev_countries:
                names = self.prev_countries
            elif self.preferred:
                names = [self.preferred]
                self.used_preferred = True
        return [c for c in (self.kb.country(n) for n in names[:3]) if c]

    @staticmethod
    def _place(s: dict) -> str:
        return str(s.get("country") or "").split(" (")[0]

    def open_scholarships(self, country: str | None = None) -> list[dict]:
        items = [s for s in self.kb.scholarships if status_of(s, self.today) != "closed"]
        if country:
            items = [s for s in items if s.get("country") == country]
        return sorted(items, key=lambda s: _sort_key(s, self.today))

    # ----- run

    def answer(self) -> Direct:
        topic = self.topic
        if topic not in ("greeting", "about") and not self.countries and not self.named:
            missing = not_covered(self.q)
            if missing:
                return self._done(self.not_covered(missing), "not_covered")
        if topic is None and self.countries:
            topic = "snapshot"
        if topic is None:
            missing = not_covered(self.q)
            if missing:
                return self._done(self.not_covered(missing), "not_covered")
            return Direct(text="", topic=None, answered=False)
        handler = getattr(self, f"a_{topic}")
        if topic in COUNTRY_TOPICS:
            chosen = self.targets()
            if not chosen:
                missing = not_covered(self.q)
                if missing:
                    return self._done(self.not_covered(missing), "not_covered")
                text = getattr(self, f"g_{topic}", lambda: None)()
                if text is None:
                    return Direct(text="", topic=topic, answered=False)
                return self._done(text, topic)
            parts = [handler(c) for c in chosen]
            return self._done("\n\n".join(p for p in parts if p), topic, [c["name"] for c in chosen])
        return self._done(handler(), topic)

    def _done(self, text: str, topic: str, countries: list[str] | None = None) -> Direct:
        if text.strip() and self.used_preferred and self.preferred:
            text = text.rstrip() + (f"\nI answered for **{self.preferred}**, your preferred destination. "
                                    "Name another country if you meant somewhere else.")
        return Direct(text=text.strip(), sources=self.sources[:6], topic=topic, countries=countries or self.countries,
                      answered=bool(text.strip()), for_me=topic == "for_me")

    def lead_name(self, c: dict) -> str:
        return f"**{c['name']}**"

    # ----- small talk

    def a_greeting(self) -> str:
        if R["thanks"].search(self.fq):
            return "You're welcome! Ask me anything else about studying abroad: costs, scholarships, visas, work rights or intakes."
        return self._intro("Hi! I'm the Beyond Borders assistant.")

    def a_about(self) -> str:
        return self._intro("I answer questions about studying abroad from Beyond Borders' own records, with the pages I used listed under each answer.")

    def _intro(self, first: str) -> str:
        n = len(self.kb.countries)
        examples = [
            "How much money do I need for a German student visa?",
            "Which fully funded scholarships are open now?",
            "Can I work part-time while studying in Canada?",
            "What is the cheapest country to study in?",
            "Which countries let me work for 2 years after graduating?",
        ]
        lines = [f"{first} I can help with costs, scholarships, visas, work rights, intakes and universities"
                 f"{f' in {n} countries' if n else ''}. For example:"]
        lines += [f"- {e}" for e in examples[:4]]
        return "\n".join(lines)

    def not_covered(self, place: str) -> str:
        names = self.kb.names
        listed = ", ".join(names[:-1]) + f" and {names[-1]}" if len(names) > 1 else ", ".join(names)
        text = (f"Beyond Borders doesn't have a guide for {place} yet. It covers {plural(len(names), 'country', 'countries')}: "
                f"{listed}. Ask me about any of them.")
        if R["scholar"].search(self.fq):
            wide = [s for s in self.open_scholarships() if re.search(r"\b(any|several|europe|multiple)\b", fold(s.get("country")))]
            if wide:
                text += "\nScholarships on Beyond Borders that aren't tied to one country:"
                for s in wide[:3]:
                    self.src_scholarship(s)
                    text += f"\n- **{s['name']}** ({self._place(s)}): {when_text(s, self.today)}"
        return text

    # ----- money, work, life after study

    def a_funds(self, c: dict) -> str:
        v = self.kb.visa(c["name"])
        self.src_country(c)
        if not v:
            return f"Beyond Borders doesn't have a visa guide for {c['name']} yet. Its cost of living is {c.get('living_cost_summary') or 'not listed'}."
        self.src_visa(v)
        lines = [f"To get a student visa for {self.lead_name(c)} you need to show **{v.get('financial_amount_formatted')}**."]
        if v.get("financial_details"):
            lines.append(sentences(v["financial_details"], 2))
        if v.get("financial_type"):
            lines.append(f"- How to show it: {v['financial_type']}")
        if v.get("approved_providers"):
            providers = v["approved_providers"] if isinstance(v["approved_providers"], str) else ", ".join(v["approved_providers"])
            lines.append(f"- Approved providers: {providers}")
        if c.get("tuition_summary"):
            lines.append(f"- Tuition (on top of this): {c['tuition_summary']}")
        if v.get("processing_time"):
            lines.append(f"- Visa processing time: {v['processing_time']}")
        lines.append(CHECK_LINE)
        return "\n".join(lines)

    def g_funds(self) -> str:
        lines = ["Money you need to show for a student visa, by country:"]
        for v in sorted(self.kb.visas, key=lambda v: self._order(v.get("country"))):
            lines.append(f"- **{v['country']}**: {clip(v.get('financial_amount_formatted'), 90)}")
        lines.append("Ask about one country (for example \"blocked account Germany\") for the details and approved providers.")
        return "\n".join(lines)

    def _order(self, name: Any) -> int:
        names = self.kb.names
        return names.index(name) if name in names else len(names)

    @staticmethod
    def _allowed(text: str) -> bool:
        t = fold(text)
        yes = re.search(r"\b(up to|\d+\s*(hours?|hrs|days?|half days)|full[- ]time|no fixed limit|no limit|unlimited|may work|can (usually )?work"
                        r"|allowed to work|are allowed|permitted)\b", t)
        no = re.search(r"\b(not allowed|not permitted|cannot work|can't work|no work rights|prohibited|generally restricted|is restricted)\b", t)
        return bool(yes and not no)

    def a_work(self, c: dict) -> str:
        v = self.kb.visa(c["name"])
        text = c.get("part_time_work") or (v or {}).get("part_time_work")
        self.src_country(c)
        if not text:
            return f"Beyond Borders doesn't have the work rules for {c['name']} yet."
        lead = ("**Yes, within limits.** " if self._allowed(text) else "") + f"In {self.lead_name(c)}: {bold_durations(text)}"
        lines = [lead]
        if v and v.get("part_time_work") and not _similar(v["part_time_work"], text):
            self.src_visa(v)
            lines.append(f"- Visa rule: {v['part_time_work']}")
        if c.get("post_study_work"):
            lines.append(f"- After you graduate: {clip(c['post_study_work'], 170)}")
        return "\n".join(lines)

    def g_work(self) -> str:
        lines = ["Work while studying, by country:"]
        for c in self.kb.countries:
            if c.get("part_time_work"):
                lines.append(f"- **{c['name']}**: {clip(c['part_time_work'], 120)}")
        lines.append("Ask about one country for the full rule.")
        return "\n".join(lines)

    def a_post(self, c: dict) -> str:
        v = self.kb.visa(c["name"])
        text = c.get("post_study_work") or (v or {}).get("post_study_work")
        self.src_country(c)
        if not text:
            return f"Beyond Borders doesn't have the rules for working in {c['name']} after graduating yet."
        lines = [f"In {self.lead_name(c)}: {bold_durations(text)}"]
        if v and v.get("post_study_work") and not _similar(v["post_study_work"], text):
            self.src_visa(v)
            lines.append(f"- Visa route: {v['post_study_work']}")
        return "\n".join(lines)

    def g_post(self) -> str:
        want = months_in(self.q)
        ranked = sorted(((months_in(c.get("post_study_work")), c) for c in self.kb.countries if c.get("post_study_work")),
                        key=lambda x: (-x[0], self._order(x[1]["name"])))
        if want:
            hits = [(m, c) for m, c in ranked if m >= want]
            if hits:
                lines = [f"{plural(len(hits), 'destination')} on Beyond Borders let you stay and work for about {months_label(want)} or more "
                         "after graduating. The length often depends on your degree, so read each rule:"]
            else:
                hits = ranked[:3]
                lines = [f"None of the destinations on Beyond Borders clearly offers {months_label(want)}. The longest are:"]
        else:
            hits = [(m, c) for m, c in ranked if m]
            lines = ["How long you can stay and work after graduating, longest first:"]
        for _, c in hits[:8]:
            self.src_country(c)
            lines.append(f"- **{c['name']}**: {clip(c['post_study_work'], 190)}")
        if not want:
            none = [c["name"] for m, c in ranked if not m]
            if none:
                lines.append(f"No general post-study work visa (you need a job offer first): {', '.join(none)}.")
        return "\n".join(lines)

    # ----- language

    def a_language(self, c: dict) -> str:
        self.src_country(c)
        eng, lang = c.get("english_requirements"), c.get("language_requirements")
        if not eng and not lang:
            return f"Beyond Borders doesn't list the language requirements for {c['name']} yet."
        local = re.search(r"\b(german|french|italian|turkish|chinese|japanese|korean|swedish|finnish|dutch|hungarian|learn|local language"
                          r"|language of (teaching|instruction))\b", self.fq)
        if local and lang:
            lines = [f"For {self.lead_name(c)}: {lang}"]
            if eng and not _similar(eng, lang):
                lines.append(f"- English-taught programmes: {bold_scores(eng)}")
        else:
            lines = [f"For {self.lead_name(c)}: {bold_scores(eng or lang)}"]
            if eng and lang and not _similar(eng, lang):
                lines.append(f"Language of teaching: {lang}")
        extra = [s for s in self.open_scholarships(c["name"]) if (s.get("eligibility") or {}).get("english_requirement_type")][:3]
        if extra:
            lines.append("For scholarships there:")
            for s in extra:
                self.src_scholarship(s)
                lines.append(f"- {s['name']}: {bold_scores(clip(s['eligibility']['english_requirement_type'], 140))}")
        return "\n".join(lines)

    def g_language(self) -> str:
        lines = ["English test scores most programmes ask for, by country:"]
        for c in self.kb.countries:
            if c.get("english_requirements"):
                lines.append(f"- **{c['name']}**: {bold_scores(clip(c['english_requirements'], 110))}")
        lines.append("Each programme sets its own minimum, so check the course page too.")
        return "\n".join(lines)

    _NO_TEST = re.compile(r"[^.]*\b(english[- ]medium|medium of instruction|moi|previous english|instead|waive\w*|exempt\w*|own (proficiency )?(exam|test)"
                          r"|own entrance test|not needed|not required|preparatory|one-year (english|language))\b[^.]*\.?")

    def _no_test_lines(self, c: dict) -> list[str]:
        out = []
        for field_name in ("english_requirements", "language_requirements"):
            for m in self._NO_TEST.finditer(str(c.get(field_name) or "")):
                sentence = m.group(0).strip()
                if sentence and not any(_similar(sentence, o) for o in out):
                    out.append(sentence)
        return out

    def a_no_test(self, c: dict) -> str:
        self.src_country(c)
        found = self._no_test_lines(c)
        if found:
            lines = [f"**Possibly.** For {self.lead_name(c)}, Beyond Borders' records say:"] + [f"- {s}" for s in found[:3]]
        else:
            lines = [f"Beyond Borders' records for {self.lead_name(c)} don't mention a way to skip the English test: "
                     f"{bold_scores(clip(c.get('english_requirements') or 'no requirement listed', 200))}",
                     "Ask each university whether it accepts an English-medium (MOI) letter from your Pakistani university."]
        waived = [s for s in self.open_scholarships(c["name"])
                  if re.search(r"not (needed|required)", fold((s.get("eligibility") or {}).get("english_requirement_type")))]
        for s in waived[:2]:
            self.src_scholarship(s)
            lines.append(f"- {s['name']}: {s['eligibility']['english_requirement_type']}")
        return "\n".join(lines)

    def g_no_test(self) -> str:
        rows = [(c, self._no_test_lines(c)) for c in self.kb.countries]
        rows = [(c, found) for c, found in rows if found]
        if not rows:
            return ("Beyond Borders' records don't list a country that waives the English test. Some universities accept an "
                    "English-medium (MOI) letter instead, so ask each university.")
        lines = ["Countries where Beyond Borders' records mention another way to prove your English:"]
        for c, found in rows[:8]:
            self.src_country(c)
            lines.append(f"- **{c['name']}**: {clip(found[0], 170)}")
        lines.append("Each university decides, so confirm with the programme before you apply.")
        return "\n".join(lines)

    def a_education(self, c: dict) -> str:
        self.src_country(c)
        text = c.get("education_system")
        if not text:
            return self.a_snapshot(c)
        lines = [f"How degrees work in {self.lead_name(c)}: {sentences(text, 3, 420)}"]
        programs = c.get("degree_programs") or []
        if isinstance(programs, list) and programs:
            lines.append(f"- Programmes: {', '.join(str(p) for p in programs[:6])}")
        return "\n".join(lines)

    # ----- visas

    def _visa_or_none(self, c: dict) -> dict | None:
        self.src_country(c)
        v = self.kb.visa(c["name"])
        if v:
            self.src_visa(v)
        return v

    def a_visa_time(self, c: dict) -> str:
        v = self._visa_or_none(c)
        if not v:
            return f"Beyond Borders doesn't have a visa guide for {c['name']} yet."
        lines = [f"Student visa processing time for {self.lead_name(c)}: **{v.get('processing_time')}**."]
        if v.get("visa_title") and fold(v["visa_title"]) not in ("student visa", "study visa"):
            lines.append(f"- Visa: {v['visa_title']}")
        if v.get("embassy_name"):
            lines.append(f"- Where to apply: {v['embassy_name']}")
        if v.get("appointment_system"):
            lines.append(f"- Appointments: {clip(v['appointment_system'], 160)}")
        if v.get("financial_amount_formatted"):
            lines.append(f"- Money to show: {v['financial_amount_formatted']}")
        lines.append("Apply as soon as you have your admission letter and documents, because appointment slots fill up.")
        return "\n".join(lines)

    def g_visa_time(self) -> str:
        lines = ["Student visa processing times, by country:"]
        for v in sorted(self.kb.visas, key=lambda v: self._order(v.get("country"))):
            lines.append(f"- **{v['country']}**: {clip(v.get('processing_time'), 90)}")
        return "\n".join(lines)

    def a_visa_where(self, c: dict) -> str:
        v = self._visa_or_none(c)
        if not v:
            return f"Beyond Borders doesn't have a visa guide for {c['name']} yet."
        lines = [f"You apply for a student visa for {self.lead_name(c)} at **{v.get('embassy_name')}**."]
        if v.get("appointment_system"):
            lines.append(f"- Appointments: {v['appointment_system']}")
        if v.get("processing_time"):
            lines.append(f"- Processing time: {v['processing_time']}")
        return "\n".join(lines)

    def g_visa_where(self) -> str:
        lines = ["Where students from Pakistan apply for a study visa:"]
        for v in sorted(self.kb.visas, key=lambda v: self._order(v.get("country"))):
            lines.append(f"- **{v['country']}**: {clip(v.get('embassy_name'), 110)}")
        return "\n".join(lines)

    def a_insurance(self, c: dict) -> str:
        v = self._visa_or_none(c)
        if not v or not v.get("health_insurance"):
            return f"Beyond Borders doesn't list the health insurance rules for {c['name']} yet."
        return f"Health insurance for {self.lead_name(c)}: {v['health_insurance']}"

    def a_visa_docs(self, c: dict) -> str:
        v = self._visa_or_none(c)
        if not v:
            return f"Beyond Borders doesn't have a visa guide for {c['name']} yet."
        items = sorted(v.get("checklist") or [], key=lambda i: (not i.get("is_mandatory", True), i.get("display_order") or 0))
        lines = [f"Checklist for the student visa for {self.lead_name(c)}, the {v.get('visa_title')}:"]
        for i, item in enumerate(items[:9], 1):
            optional = "" if item.get("is_mandatory", True) else " (if it applies)"
            lines.append(f"{i}. **{item.get('title')}**{optional}: {clip(item.get('description'), 110)}")
        if not items:
            lines.append("- The checklist for this visa hasn't been added yet.")
        lines.append(f"Money to show: **{v.get('financial_amount_formatted')}**. Processing time: {v.get('processing_time')}.")
        return "\n".join(lines)

    def a_visa(self, c: dict) -> str:
        v = self._visa_or_none(c)
        if not v:
            return f"Beyond Borders doesn't have a visa guide for {c['name']} yet."
        lines = [f"The student visa for {self.lead_name(c)} is the **{v.get('visa_title')}**."]
        for label, key in (("Money to show", "financial_amount_formatted"), ("Processing time", "processing_time"),
                           ("Where to apply", "embassy_name"), ("Work while studying", "part_time_work"),
                           ("After graduation", "post_study_work")):
            if v.get(key):
                lines.append(f"- {label}: {clip(v[key], 160)}")
        steps = len(v.get("checklist") or [])
        if steps:
            lines.append(f"The visa guide has a {steps}-item checklist you can tick off as you go.")
        return "\n".join(lines)

    def g_visa(self) -> str:
        lines = ["Student visas on Beyond Borders:"]
        for v in sorted(self.kb.visas, key=lambda v: self._order(v.get("country"))):
            lines.append(f"- **{v['country']}**: {v.get('visa_title')}, money to show {clip(v.get('financial_amount_formatted'), 70)}")
        lines.append("Ask about one country for its documents, processing time and where to apply.")
        return "\n".join(lines)

    # ----- dates and costs

    def a_intake(self, c: dict) -> str:
        self.src_country(c)
        intakes = c.get("intakes") or []
        if not intakes:
            return f"Beyond Borders doesn't list the intakes for {c['name']} yet."
        lines = [f"{self.lead_name(c)} has {plural(len(intakes), 'main intake')}:"]
        for i in intakes:
            bits = []
            if i.get("study_start"):
                bits.append(f"classes start in {i['study_start']}")
            if i.get("application_window"):
                bits.append(f"apply {i['application_window'][0].lower() + i['application_window'][1:]}")
            lines.append(f"- **{i.get('name')}**: {'; '.join(bits) or 'dates not listed'}")
        lines.append("Each university sets its own deadline, so check the programme page as well.")
        return "\n".join(lines)

    def g_intake(self) -> str:
        lines = ["Main intakes by country (when classes start):"]
        for c in self.kb.countries:
            if c.get("intakes"):
                lines.append(f"- **{c['name']}**: " + ", ".join(f"{i.get('name')} ({i.get('study_start')})" for i in c["intakes"][:3]))
        lines.append("Ask about one country for its application windows.")
        return "\n".join(lines)

    @staticmethod
    def yearly(c: dict) -> tuple[float, float] | None:
        try:
            lo = float(c["tuition_min_usd"]) + 12 * float(c["living_cost_monthly_min_usd"])
            hi = float(c["tuition_max_usd"]) + 12 * float(c["living_cost_monthly_max_usd"])
        except (KeyError, TypeError, ValueError):
            return None
        return lo, hi

    def _cost(self, c: dict, focus: str) -> str:
        self.src_country(c)
        t, l = c.get("tuition_summary"), c.get("living_cost_summary")
        if focus == "tuition" and t:
            lines = [f"Tuition in {self.lead_name(c)}: **{t}**."]
            if c.get("tuition_notes"):
                lines.append(sentences(c["tuition_notes"], 2))
        elif focus == "living" and l:
            lines = [f"Living costs in {self.lead_name(c)}: **{l}**."]
        else:
            lines = [f"Studying in {self.lead_name(c)} costs: tuition **{t or 'not listed'}**, plus living costs of **{l or 'not listed'}**."]
            if c.get("tuition_notes"):
                lines.append(sentences(c["tuition_notes"], 1))
        span = self.yearly(c)
        if span and focus != "tuition":
            lines.append(f"- All in: roughly **{usd(span[0])} to {usd(span[1])} a year** (tuition plus 12 months of living, in US dollars)")
        elif span and focus == "tuition" and l:
            lines.append(f"- Living costs on top: {l}")
        v = self.kb.visa(c["name"])
        if v and v.get("financial_amount_formatted"):
            lines.append(f"- Money to show for the visa: {v['financial_amount_formatted']}")
        return "\n".join(lines)

    def _focus(self) -> str:
        if re.search(r"\b(tuition|fees?)\b", self.fq):
            return "tuition"
        if R["living"].search(self.fq):
            return "living"
        return "total"

    def a_cost(self, c: dict) -> str:
        return self._cost(c, self._focus())

    def a_living(self, c: dict) -> str:
        return self._cost(c, "living")

    def g_cost(self) -> str:
        return self.a_cheapest()

    def g_living(self) -> str:
        return self.a_cheapest()

    def a_cheapest(self) -> str:
        focus = self._focus()
        rows = []
        for c in self.kb.countries:
            try:
                if focus == "tuition":
                    key = float(c["tuition_min_usd"])
                elif focus == "living":
                    key = float(c["living_cost_monthly_min_usd"])
                else:
                    span = self.yearly(c)
                    if not span:
                        continue
                    key = span[0]
            except (KeyError, TypeError, ValueError):
                continue
            rows.append((key, c))
        if not rows:
            return ""
        rows.sort(key=lambda x: x[0])
        if focus == "tuition":
            lines = ["Lowest tuition on Beyond Borders, starting from the cheapest:"]
        elif focus == "living":
            lines = ["Lowest living costs on Beyond Borders, starting from the cheapest:"]
        else:
            lines = ["Cheapest destinations on Beyond Borders, by the lowest tuition plus a year of living costs:"]
        for key, c in rows[:5]:
            self.src_country(c)
            if focus == "tuition":
                lines.append(f"- **{c['name']}**: {c.get('tuition_summary')}")
            elif focus == "living":
                lines.append(f"- **{c['name']}**: {c.get('living_cost_summary')}")
            else:
                tuition = "no tuition at public universities" if not c.get("tuition_min_usd") else f"tuition from {usd(c['tuition_min_usd'])}"
                lines.append(f"- **{c['name']}**: from about **{usd(key)} a year** ({tuition}, living from "
                             f"{usd(c['living_cost_monthly_min_usd'], 1)} a month)")
        shown = {c["name"] for _, c in rows[:5]}
        free = [c["name"] for c in self.kb.countries if c.get("tuition_min_usd") == 0 and c["name"] not in shown]
        if free and focus != "living":
            lines.append(f"No tuition at most public universities: **{' and '.join(free[:2])}**, but living costs there are higher.")
        expensive = [c["name"] for _, c in rows[-2:]]
        lines.append(f"Most expensive: {' and '.join(expensive)}. These are starting figures; your city and university change the total.")
        return "\n".join(lines)

    # ----- comparing and choosing

    def a_compare(self) -> str:
        chosen = [c for c in (self.kb.country(n) for n in (self.countries or self.prev_countries)[:3]) if c]
        if len(chosen) < 2:
            return self.a_snapshot(chosen[0]) if chosen else self.a_cheapest()
        lines: list[str] = []
        for c in chosen:
            self.src_country(c)
            v = self.kb.visa(c["name"])
            lines.append(f"**{c['name']}**")
            lines.append(f"- Tuition: {c.get('tuition_summary') or 'not listed'}")
            lines.append(f"- Living costs: {c.get('living_cost_summary') or 'not listed'}")
            span = self.yearly(c)
            if span:
                lines.append(f"- All in, per year: from about {usd(span[0])}")
            if c.get("part_time_work"):
                lines.append(f"- Work while studying: {clip(c['part_time_work'], 120)}")
            if c.get("post_study_work"):
                lines.append(f"- After graduation: {clip(c['post_study_work'], 130)}")
            if v and v.get("financial_amount_formatted"):
                lines.append(f"- Money for the visa: {clip(v['financial_amount_formatted'], 80)}")
            lines.append("")
        summary = []
        costs = [(self.yearly(c), c) for c in chosen if self.yearly(c)]
        if len(costs) >= 2:
            costs.sort(key=lambda x: x[0][0])
            summary.append(f"- Cheaper to start: **{costs[0][1]['name']}** (from about {usd(costs[0][0][0])} a year, "
                           f"against {usd(costs[1][0][0])} for {costs[1][1]['name']})")
        stays = sorted(((months_in(c.get("post_study_work")), c) for c in chosen), key=lambda x: -x[0])
        if stays[0][0] and stays[0][0] > stays[-1][0]:
            summary.append(f"- Longer stay to work after graduating: **{stays[0][1]['name']}** (up to about {months_label(stays[0][0])})")
        counts = sorted(((len(self.open_scholarships(c["name"])), c) for c in chosen), key=lambda x: -x[0])
        if counts[0][0] and counts[0][0] > counts[-1][0]:
            summary.append(f"- More scholarships open or opening on Beyond Borders: **{counts[0][1]['name']}** ({counts[0][0]})")
        if summary:
            lines.append("In short:")
            lines += summary
        return "\n".join(lines)

    def a_best_country(self) -> str:
        lines = ["It depends on your budget, subject and plans. From Beyond Borders' records:"]
        cheap = sorted(((self.yearly(c), c) for c in self.kb.countries if self.yearly(c)), key=lambda x: x[0][0])[:3]
        if cheap:
            lines.append("- Lowest total cost: " + ", ".join(f"{c['name']} (from about {usd(s[0])} a year)" for s, c in cheap))
        stays = sorted(((months_in(c.get("post_study_work")), c) for c in self.kb.countries), key=lambda x: -x[0])[:3]
        if stays and stays[0][0]:
            lines.append("- Longest stay to work after graduating: " + ", ".join(f"{c['name']} (up to {months_label(m)})" for m, c in stays if m))
        counts = sorted(((len(self.open_scholarships(c["name"])), c) for c in self.kb.countries), key=lambda x: -x[0])[:3]
        if counts and counts[0][0]:
            lines.append("- Most scholarships open or opening: " + ", ".join(f"{c['name']} ({n})" for n, c in counts if n))
        free = [c["name"] for c in self.kb.countries if c.get("tuition_min_usd") == 0]
        if free:
            lines.append(f"- No tuition at most public universities: {', '.join(free)}")
        for _, c in cheap + [(None, c) for _, c in stays]:
            self.src_country(c)
        tail = "Tell me your budget, subject and degree level and I'll narrow it down"
        if self.preferred:
            tail += f", or ask \"tell me about {self.preferred}\" for your preferred destination"
        lines.append(tail + ".")
        return "\n".join(lines)

    def a_snapshot(self, c: dict) -> str:
        self.src_country(c)
        v = self.kb.visa(c["name"])
        lines = [f"{self.lead_name(c)}: {c.get('tagline') or sentences(c.get('overview'), 1)}"]
        for label, value in (("Tuition", c.get("tuition_summary")), ("Living costs", c.get("living_cost_summary")),
                             ("Work while studying", clip(c.get("part_time_work"), 140)),
                             ("After graduation", clip(c.get("post_study_work"), 140)),
                             ("Money for the visa", (v or {}).get("financial_amount_formatted"))):
            if value:
                lines.append(f"- {label}: {value}")
        if c.get("intakes"):
            i = c["intakes"][0]
            lines.append(f"- Main intake: {i.get('name')} (classes start in {i.get('study_start')})")
        open_now = self.open_scholarships(c["name"])
        if open_now:
            for s in open_now[:3]:
                self.src_scholarship(s)
            lines.append("- Scholarships on Beyond Borders: " + ", ".join(s["name"] for s in open_now[:3]))
        return "\n".join(lines)

    # ----- universities and applying

    def a_universities(self, c: dict) -> str:
        self.src_country(c)
        unis = self.kb.universities_in(c["name"])
        if not unis:
            return f"Beyond Borders doesn't list universities in {c['name']} yet."
        lines = [f"Beyond Borders lists {plural(len(unis), 'university', 'universities')} in {self.lead_name(c)}:"]
        for u in unis[:10]:
            self.src_university(u) if len(self.sources) < 4 else None
            lines.append(f"- **{u['name']}**" + (f" ({u['city']})" if u.get("city") else ""))
        if len(unis) > 10:
            lines.append(f"…and {len(unis) - 10} more on the Universities page.")
        if R["subject"].search(self.fq) or re.search(r"\b(best|top|rank\w*)\b", self.fq):
            lines.append("Beyond Borders doesn't rank universities by subject yet, so compare the programme pages of these "
                         "universities and check a subject ranking such as QS or THE.")
        return "\n".join(lines)

    def g_universities(self) -> str:
        counts: dict[str, int] = {}
        for u in self.kb.universities:
            counts[u.get("country")] = counts.get(u.get("country"), 0) + 1
        if not counts:
            return ""
        top = sorted(counts.items(), key=lambda x: -x[1])
        lines = [f"Beyond Borders lists {plural(len(self.kb.universities), 'university', 'universities')} in "
                 f"{plural(len(counts), 'country', 'countries')}. The most are in:"]
        lines += [f"- **{name}**: {n}" for name, n in top[:6]]
        lines.append("Ask about one country, for example \"universities in Italy\", to see the list.")
        return "\n".join(lines)

    def a_steps(self, c: dict) -> str:
        return self._steps(c["name"], c)

    def g_steps(self) -> str:
        return self._steps(None, None)

    def _steps(self, country: str | None, c: dict | None) -> str:
        g = self.kb.guide_for(country)
        if c:
            self.src_country(c)
        if not g or not g.get("steps"):
            return f"Beyond Borders doesn't have a step-by-step guide{' for ' + country if country else ''} yet."
        self.src_guide(g)
        where = f"to {self.lead_name(c)}" if c and g.get("country") else "abroad"
        timeline = f" ({g['estimated_timeline'][0].lower() + g['estimated_timeline'][1:]})" if g.get("estimated_timeline") else ""
        lines = [f"How to apply {where}, step by step{timeline}:"]
        steps = g["steps"]
        for st in steps[:8]:
            est = f" ({st['estimated_time']})" if st.get("estimated_time") else ""
            lines.append(f"{st.get('step_number')}. **{st.get('title')}**{est}: {clip(st.get('summary'), 110)}")
        if len(steps) > 8:
            lines.append(f"The full guide has {len(steps)} steps, with the documents and links for each.")
        return "\n".join(lines)

    # ----- scholarships

    def a_scholarship(self) -> str:
        found = self.named
        if len(found) > 1:
            lines = [f"I found {plural(len(found), 'scholarship')} with that name on Beyond Borders:"]
            for s in sorted(found, key=lambda s: _sort_key(s, self.today)):
                self.src_scholarship(s)
                lines.append(f"- **{s['name']}** ({self._place(s)}, {s.get('degree_level')}): {when_text(s, self.today)}")
            lines.append("Ask about one of them by its full name for the details.")
            return "\n".join(lines)
        s = found[0]
        self.src_scholarship(s)
        e = s.get("eligibility") or {}
        st = status_of(s, self.today)
        opens, closes = _date(s.get("opening_date")), _date(s.get("closing_date"))
        if st == "closed":
            status = (f"closed on **{nice_date(closes)}**. The next round isn't on Beyond Borders yet, so keep an eye on the "
                      "official page")
        elif st == "upcoming":
            days = (opens - self.today).days if opens else None
            status = f"opens on **{nice_date(opens)}** and closes on **{nice_date(closes)}**"
            if days is not None and days <= 60:
                status += f" (opens in {plural(days, 'day')})"
        else:
            days = (closes - self.today).days if closes else None
            status = f"is open now and closes on **{nice_date(closes)}**"
            if days is not None:
                status += f" ({plural(days, 'day')} left)"
        lines = [f"**{s['name']}** {status}."]

        def coverage() -> list[str]:
            out = [f"- Covers: {clip(s.get('financial_coverage_summary'), 220)}"] if s.get("financial_coverage_summary") else []
            for label, key in (("Monthly stipend", "monthly_stipend"), ("Tuition", "tuition_fee_coverage"),
                               ("Housing", "accommodation_support"), ("Travel", "travel_allowance")):
                if s.get(key):
                    out.append(f"- {label}: {clip(s[key], 120)}")
            return out

        def eligibility() -> list[str]:
            out = [f"- Level: {s.get('degree_level')}"] if s.get("degree_level") else []
            nats = e.get("eligible_nationalities") or []
            if isinstance(nats, list) and nats:
                out.append(f"- Who can apply: {', '.join(str(n) for n in nats[:4])}")
            if e.get("min_cgpa") is not None:
                note = f" ({e['cgpa_note']})" if e.get("cgpa_note") else ""
                out.append(f"- Minimum CGPA: **{e['min_cgpa']}**{note}")
            elif e.get("cgpa_note"):
                out.append(f"- Grades: {e['cgpa_note']}")
            if e.get("english_requirement_type"):
                out.append(f"- English: {bold_scores(clip(e['english_requirement_type'], 140))}")
            fields = e.get("eligible_fields") or []
            if isinstance(fields, list) and fields:
                out.append(f"- Fields: {', '.join(str(f) for f in fields[:5])}")
            if e.get("requires_professor_acceptance"):
                out.append("- You need a professor's acceptance before applying")
            if e.get("additional_notes"):
                out.append(f"- Also: {clip(e['additional_notes'], 180)}")
            return out

        def documents() -> list[str]:
            docs = s.get("required_documents") or []
            if not isinstance(docs, list) or not docs:
                return []
            return ["Documents you need:"] + [f"{i}. {d}" for i, d in enumerate(docs[:10], 1)]

        def procedure() -> list[str]:
            text = str(s.get("application_procedure") or "").strip()
            if not text:
                return []
            steps = [p.strip() for p in re.split(r"\s*(?=\b\d+\.\s)", text) if p.strip()]
            if len(steps) > 1:
                return ["How to apply:"] + steps[:6]
            return [f"How to apply: {clip(text, 260)}"]

        if R["cover"].search(self.fq):
            lines += coverage()
        elif R["elig"].search(self.fq):
            lines += eligibility()
        elif R["docs"].search(self.fq):
            lines += documents() or eligibility()
        elif R["apply"].search(self.fq):
            lines += procedure() or eligibility()
        else:
            if s.get("funding_organization"):
                lines.append(f"- Funded by: {s['funding_organization']}")
            lines += coverage()[:2]
            lines += [x for x in eligibility() if x.startswith(("- Level", "- Minimum CGPA", "- English", "- Grades"))]
            lines += procedure()[:1] if procedure() and not procedure()[0].endswith(":") else []
        mine = next((m for m in self.matches if fold(m.get("name")) == fold(s["name"])), None)
        if mine:
            lines.append(f"It's in your matches: {fold(mine.get('label'))[:1].upper()}{str(mine.get('label'))[1:]}.")
            if mine.get("not_met"):
                lines.append(f"- Not met yet: {'; '.join(str(x) for x in mine['not_met'][:2])}")
        lines.append(CHECK_LINE)
        return "\n".join(lines)

    _LEVELS = (("PhD", r"\b(phd|ph\.d|doctoral|doctorate)\b"), ("Master", r"\b(masters?|ms|msc|mphil|mba|postgraduate)\b"),
               ("Bachelor", r"\b(bachelors?|bs|bsc|undergraduate|ug)\b"))

    def a_scholarships(self) -> str:
        items = self.open_scholarships()
        words: list[str] = []
        where = ""
        names = self.countries
        if not names and self.prev_countries and R["there"].search(self.fq):
            names = self.prev_countries
        if not names and self.preferred and re.search(r"\bmy (preferred )?destination\b", self.fq):
            names = [self.preferred]
        if names:
            items = [s for s in items if s.get("country") in names]
            where = f" in {' or '.join(names)}"
        level = next((name for name, pattern in self._LEVELS if re.search(pattern, self.fq)), None)
        if level:
            items = [s for s in items if level.lower() in fold(s.get("degree_level")) or "all" in fold(s.get("degree_level"))]
            words.append(f"{level}'s" if level != "PhD" else "PhD")
        if re.search(r"\bfully[- ]?funded\b|\bfull (scholarship|funding)\b", self.fq):
            items = [s for s in items if "fully" in fold(s.get("scholarship_category"))]
            words.insert(0, "fully funded")
        no_test = bool(R["no_test"].search(self.fq))
        if no_test:
            items = [s for s in items if re.search(r"not (needed|required)|no separate|as required by",
                                                   fold((s.get("eligibility") or {}).get("english_requirement_type")))]
        pakistani = bool(re.search(r"\bpakistan(i|is)?\b", self.fq))
        if pakistani:
            items = [s for s in items if open_to_pakistan(s)]
        label = " ".join(words + ["scholarship"])
        test_note = " that don't ask for their own English test" if no_test else ""
        if not items:
            lines = [f"There are no {label}s{where}{test_note} open or opening soon on Beyond Borders right now."]
            others = self.open_scholarships()[:4]
            if others:
                lines.append("Other scholarships you can look at:")
                for s in others:
                    self.src_scholarship(s)
                    lines.append(f"- **{s['name']}** ({self._place(s)}): {when_text(s, self.today)}")
            return "\n".join(lines)
        who = " that Pakistani students can apply for" if pakistani else ""
        lines = [f"Beyond Borders has **{len(items)}** {label}{'s' if len(items) != 1 else ''}{where}{test_note}{who}, open now or opening soon:"]
        for s in items[:8]:
            self.src_scholarship(s)
            lines.append(f"- **{s['name']}** ({self._place(s)}, {s.get('degree_level')}): {when_text(s, self.today)}")
        if len(items) > 8:
            lines.append(f"…and {len(items) - 8} more on the Scholarships page.")
        if no_test:
            lines.append("Your university or programme may still ask for an English test or an English-medium (MOI) letter.")
        mine = [m for m in self.matches if not names or m.get("country") in names][:2]
        if mine:
            lines.append("Best fits for your profile: " + " and ".join(f"**{m.get('name')}**" for m in mine) + " (see Your matches).")
        return "\n".join(lines)

    def a_for_me(self) -> str:
        if not self.matches:
            lines = ["I couldn't match an open scholarship to your profile yet. Add your degree, CGPA and English test to your "
                     "profile and I'll match you automatically."]
            open_now = [s for s in self.open_scholarships() if open_to_pakistan(s)][:4]
            if open_now:
                lines.append("Meanwhile, these are open or opening soon for Pakistani students:")
                for s in open_now:
                    self.src_scholarship(s)
                    lines.append(f"- **{s['name']}** ({self._place(s)}): {when_text(s, self.today)}")
            return "\n".join(lines)
        from .prompts import match_when  # shared wording with the AI prompt

        lines = ["These open scholarships fit your profile best:"]
        for m in self.matches[:5]:
            self._add(str(m.get("name")), str(m.get("link")), None, bool(m.get("verified")))
            lines.append(f"- **{m.get('name')}** ({m.get('country')}, {m.get('degree_level')}): {m.get('label')}, {match_when(m)}.")
        top = self.matches[0]
        why = []
        if top.get("met"):
            why.append("you meet " + "; ".join(str(x)[:120] for x in top["met"][:2]))
        if top.get("not_met"):
            why.append("not met yet: " + "; ".join(str(x)[:120] for x in top["not_met"][:2]))
        if top.get("check"):
            why.append("still to check: " + "; ".join(str(x)[:120] for x in top["check"][:1]))
        if why:
            lines.append(f"Why **{top.get('name')}** is first: {', '.join(why)}.")
        lines.append("Eligibility checks are a guide only, so confirm each one on the official page.")
        return "\n".join(lines)


def direct_answer(question: str, kb: Knowledge, history: Iterable[dict] = (), profile_facts: Iterable[str] = (),
                  matches: list[dict] | None = None, today: dt.date | str | None = None) -> Direct:
    """The best answer Beyond Borders' records give for this question (answered=False if none)."""
    if isinstance(today, str):
        today = _date(today)
    day = today or dt.date.today()
    if not kb.countries and not kb.scholarships:
        return Direct(text="", answered=False)
    return _Answerer(question, kb, history, profile_facts, matches or [], day).answer()
