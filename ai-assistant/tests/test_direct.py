"""Direct answers from Beyond Borders' records (no AI model), tested on the real seed data."""
import datetime as dt
import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.direct import direct_answer, find_countries, find_scholarships, months_in, usd
from app.knowledge import Knowledge, KnowledgeCache, load_knowledge
from app.main import create_app
from app.retrieval import Doc

DATA = Path(__file__).resolve().parents[2] / "server" / "prisma" / "data"
pytestmark = pytest.mark.skipif(not (DATA / "countries.json").exists(), reason="seed data not found")

TODAY = dt.date(2026, 12, 24)
PROFILE = ["CGPA: 3.65 out of 4", "Preferred destination: Germany"]
EPOS = {"name": "DAAD Development-Related Postgraduate Courses (EPOS)", "country": "Germany", "degree_level": "Master/PhD",
        "status": "Upcoming", "opens": "2027-06-01", "closes": "2027-10-31", "label": "Strong potential match",
        "met": ["Nationality is eligible (Pakistan)"], "not_met": [], "check": ["IELTS 6.0"], "link": "/scholarships/22",
        "verified": False}


def seed_knowledge() -> Knowledge:
    def load(name):
        return json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))

    return Knowledge(
        countries=[{**c, "id": i + 1, "is_active": True} for i, c in enumerate(load("countries"))],
        visas=load("visa_guides"),
        scholarships=[{**s, "id": i + 1} for i, s in enumerate(load("scholarships"))],
        universities=load("universities"),
        guides=load("guides"),
    )


KB = seed_knowledge() if (DATA / "countries.json").exists() else Knowledge()


def ask(question, history=(), profile=PROFILE, matches=(EPOS,)):
    return direct_answer(question, KB, list(history), list(profile), list(matches), TODAY)


def after(previous, question):
    return ask(question, history=[{"role": "user", "content": previous}, {"role": "assistant", "content": "…"}])


# ----------------------------------------------------------------- every question gets its own answer

SUGGESTED = [
    "Which scholarships match my profile?",
    "How much money do I need for the German blocked account?",
    "Which fully funded scholarships can Pakistani students get?",
    "How much bank balance do I need for a UK student visa?",
    "Can I work part-time while studying in Canada?",
    "When does the Türkiye Scholarships application open?",
    "Which countries let me work for 2 years after graduating?",
]


def test_each_suggested_question_gets_a_different_direct_answer():
    answers = [ask(q) for q in SUGGESTED]
    assert all(a.answered for a in answers)
    assert len({a.text for a in answers}) == len(SUGGESTED)
    assert len({a.text.splitlines()[0] for a in answers}) == len(SUGGESTED)  # not one shared opening line


def test_blocked_account_gives_the_amount_and_providers():
    a = ask("How much money do I need for the German blocked account?")
    assert a.topic == "funds"
    assert a.text.startswith("To get a student visa for **Germany** you need to show **€11,904 / year (€992 / month)**.")
    assert "Expatrio, Fintiba, Coracle" in a.text
    assert [s["link"] for s in a.sources] == ["/countries/germany", "/visa/de"]


def test_uk_bank_balance():
    assert "**£1,203 / month outside London (£1,570 in London)**" in ask("How much bank balance do I need for a UK student visa?").text


def test_part_time_work_says_yes_with_the_limit():
    a = ask("Can I work part-time while studying in Canada?")
    assert a.text.startswith("**Yes, within limits.** In **Canada**:")
    assert "24 hours a week" in a.text


def test_named_scholarship_gets_its_dates_not_the_match_list():
    a = ask("When does the Türkiye Scholarships application open?")
    assert a.text.startswith("**Türkiye Scholarships (Türkiye Bursları)** opens on **10 Jan 2027** and closes on **20 Feb 2027**")
    assert "fit your profile" not in a.text and "EPOS" not in a.text
    assert a.for_me is False


def test_countries_with_two_years_after_graduating():
    a = ask("Which countries let me work for 2 years after graduating?")
    bullets = [line for line in a.text.splitlines() if line.startswith("- **")]
    named = [line.split("**")[1] for line in bullets]
    assert {"United Kingdom", "Canada", "Australia", "Ireland", "Finland"} <= set(named)
    assert "Germany" not in named and "Italy" not in named  # 18 and 12 months


def test_fully_funded_list_for_pakistani_students_skips_closed_rounds():
    a = ask("Which fully funded scholarships can Pakistani students get?")
    assert a.text.startswith("Beyond Borders has **")
    assert "fully funded scholarships that Pakistani students can apply for" in a.text
    assert "Fulbright" not in a.text  # closed on 15 May 2026
    assert "Europe, Master" in a.text  # no nested brackets in place names


def test_profile_question_lists_the_matches_with_reasons():
    a = ask("Which scholarships match my profile?")
    assert a.for_me is True
    assert "**DAAD Development-Related Postgraduate Courses (EPOS)**" in a.text
    assert "still to check: IELTS 6.0" in a.text


def test_profile_question_without_matches_explains_what_to_add():
    a = ask("Which scholarships match my profile?", matches=())
    assert a.text.startswith("I couldn't match an open scholarship to your profile yet.")


# ----------------------------------------------------------------- follow-ups and defaults

def test_follow_up_with_another_country_keeps_the_topic():
    assert "**CAD 23,448 / year living costs (plus tuition)**" in after("How much money do I need for the German blocked account?", "and for Canada?").text
    a = after("Can I work part-time while studying in Canada?", "What about Italy?")
    assert a.topic == "work" and "20 hours per week" in a.text


def test_question_without_a_country_uses_the_last_one_then_the_preferred_destination():
    assert "**United Kingdom**" in after("Tell me about the UK", "How long does the visa take?").text
    a = ask("How long does the visa take?")
    assert "**Germany**" in a.text and "your preferred destination" in a.text


def test_there_means_the_last_country_but_is_there_does_not():
    assert "Stipendium Hungaricum" in after("Tell me about Hungary", "What about scholarships there?").text
    a = after("Tell me about Hungary", "Is there a fully funded scholarship?")
    assert "in Hungary" not in a.text.splitlines()[0]


def test_lowercase_us_is_not_the_united_states():
    assert find_countries("Can you tell us the cheapest country?", KB) == []
    assert find_countries("Is the US cheaper than Canada?", KB) == ["United States", "Canada"]
    assert find_countries("Studying in Türkiye or turkey", KB) == ["Türkiye"]


# ----------------------------------------------------------------- worked-out answers

def test_cheapest_country_adds_tuition_and_a_year_of_living():
    a = ask("What is the cheapest country to study in?")
    first = [line for line in a.text.splitlines() if line.startswith("- ")][0]
    assert first == "- **Türkiye**: from about **$5,900 a year** (tuition from $500, living from $450 a month)"
    assert "No tuition at most public universities: **Germany**" in a.text


def test_compare_two_countries_ends_with_a_summary():
    a = ask("Which is cheaper, Hungary or Italy?")
    assert a.topic == "compare"
    assert "- Cheaper to start: **Hungary** (from about $8,000 a year, against $9,200 for Italy)" in a.text


def test_best_country_question_is_not_mistaken_for_matches():
    a = ask("Which country is best for me?")
    assert a.topic == "best_country"
    assert a.text.startswith("It depends on your budget")


def test_scholarships_without_their_own_english_test():
    a = ask("Which scholarships don't need IELTS?")
    assert a.topic == "scholarships"
    assert "that don't ask for their own English test" in a.text
    assert "Türkiye Scholarships" in a.text and "DAAD Study" not in a.text


def test_local_language_question_leads_with_the_language_rule():
    assert ask("Do I need to learn German?").text.startswith("For **Germany**: Many Master's programmes are taught in English")


def test_visa_documents_come_as_a_numbered_checklist():
    a = ask("What documents do I need for a German visa?")
    assert a.text.splitlines()[1].startswith("1. **APS Certificate")


def test_named_scholarships_closed_open_and_ambiguous():
    assert "closed on **15 May 2026**" in ask("What is the GPA requirement for Fulbright?").text
    assert "- Minimum CGPA: **3.0**" in ask("What is the GPA requirement for Fulbright?").text
    assert "days left" in ask("DAAD Study Scholarships deadline").text
    assert ask("DAAD deadline").text.startswith("I found 2 scholarships with that name")
    assert [s["name"] for s in find_scholarships("When does the DAAD EPOS open?", KB)] == [EPOS["name"]]


def test_universities_and_subject_rankings():
    a = ask("Best universities in Japan for computer science")
    assert "**University of Tokyo** (Tokyo)" in a.text
    assert "doesn't rank universities by subject yet" in a.text


def test_places_the_site_does_not_cover():
    a = ask("Is there a scholarship in Spain?")
    assert a.text.startswith("Beyond Borders doesn't have a guide for Spain yet.")
    assert "Erasmus Mundus" in a.text


def test_greeting_thanks_and_unknown_questions():
    assert ask("hi").text.startswith("Hi! I'm the Beyond Borders assistant.")
    assert ask("thanks!").text.startswith("You're welcome!")
    assert ask("Can I bring my family?").answered is False
    assert direct_answer("Germany?", Knowledge()).answered is False  # no records loaded


def test_durations_and_money_helpers():
    assert months_in("an 18-month residence permit") == 18
    assert months_in("a PGWP of up to 3 years") == 36
    assert months_in("the one-year orientation year") == 12
    assert months_in("There is no general job-seeker permit.") == 0
    assert usd(5940) == "$5,900" and usd(450, 1) == "$450"


# ----------------------------------------------------------------- the /chat endpoint

TOKEN = "test-token"
SETTINGS = Settings(database_url="", service_token=TOKEN, xai_api_key="", xai_model="", xai_base_url="")
H = {"X-Service-Token": TOKEN}
OTHER = Doc("visa", "Germany: National Visa D", "Blocked account EUR 11,904.", "/visa/de", None, verified=False, score=0.9)


def chat(message, llm=None, retriever=lambda q: [OTHER], **extra):
    c = TestClient(create_app(SETTINGS, llm=llm, retriever=retriever, knowledge=lambda: KB))
    return c.post("/chat", json={"message": message, "today": "2026-12-24", **extra}, headers=H).json()


def test_chat_without_ai_answers_directly_without_searching():
    def no_search(q):
        raise AssertionError("the direct answer needs no full-text search")

    r = chat("Can I work part-time while studying in Canada?", retriever=no_search, profile_facts=PROFILE)
    assert r["used_ai"] is False
    assert "24 hours a week" in r["answer"]
    assert [s["link"] for s in r["sources"]] == ["/countries/canada"]


def test_chat_without_ai_shows_the_closest_records_for_questions_it_cannot_answer():
    r = chat("Can I bring my family?", matches=[EPOS])
    assert r["answer"].startswith("I don't have a direct answer to that in Beyond Borders' records.")
    assert "EPOS" not in r["answer"]  # not a question about the student's matches


def test_ai_gets_the_worked_out_facts_and_their_pages():
    seen = {}

    def fake_llm(messages):
        seen["context"] = messages[1]["content"]
        return "Türkiye is the cheapest."

    r = chat("What is the cheapest country to study in?", llm=fake_llm)
    assert "FACTS WORKED OUT FOR THIS QUESTION" in seen["context"]
    assert "from about **$5,900 a year**" in seen["context"]
    assert r["used_ai"] is True and "/countries/turkiye" in [s["link"] for s in r["sources"]]


def test_failed_ai_call_falls_back_to_the_direct_answer():
    def broken(messages):
        raise RuntimeError("quota exceeded")

    r = chat("When does the Türkiye Scholarships application open?", llm=broken, matches=[EPOS])
    assert r["used_ai"] is False
    assert r["answer"].startswith("**Türkiye Scholarships (Türkiye Bursları)** opens on **10 Jan 2027**")


# ----------------------------------------------------------------- loading the records

class Cursor:
    TABLES = {
        "countries": [("id", "name", "slug", "is_active"), [(1, "Germany", "germany", True)]],
        "visa_guides": [("id", "country", "country_code"), [(5, "Germany", "DE")]],
        "visa_checklist_items": [("id", "visa_guide_id", "title"), [(9, 5, "APS")]],
        "scholarships": [("id", "name", "opening_date", "closing_date"), [(3, "DAAD", dt.datetime(2026, 8, 15), dt.datetime(2027, 1, 15))]],
        "scholarship_eligibility": [("scholarship_id", "min_cgpa"), [(3, 3.0)]],
        "universities": [("id", "name", "country"), [(1, "TUM", "Germany")]],
        "application_guides": [("id", "slug", "country"), [(2, "germany", "Germany")]],
        "guide_steps": [("id", "guide_id", "step_number", "title"), [(1, 2, 1, "Choose")]],
    }

    def __init__(self):
        self.description, self.rows = None, []

    def execute(self, sql):
        if "country_intakes" in sql:
            raise RuntimeError('relation "country_intakes" does not exist')
        table = next(t for t in sorted(self.TABLES, key=len, reverse=True) if f"FROM {t}" in sql)
        cols, self.rows = self.TABLES[table]
        self.description = [type("Col", (), {"name": c}) for c in cols]

    def fetchall(self):
        return self.rows

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


class Conn:
    autocommit = False

    def cursor(self):
        return Cursor()

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def test_records_are_loaded_whole_and_nested_even_if_a_table_is_missing():
    kb = load_knowledge(lambda: Conn())
    assert kb.countries[0]["intakes"] == []  # country_intakes missing: skipped, not fatal
    assert kb.visas[0]["checklist"][0]["title"] == "APS"
    assert kb.scholarships[0]["eligibility"]["min_cgpa"] == 3.0
    assert kb.scholarships[0]["closing_date"] == "2027-01-15"
    assert kb.guide_for("Germany")["steps"][0]["title"] == "Choose"


def test_cache_keeps_the_last_good_copy_when_the_database_fails():
    calls = {"n": 0}

    def connect():
        calls["n"] += 1
        if calls["n"] > 1:
            raise RuntimeError("database down")
        return Conn()

    cache = KnowledgeCache(connect, ttl=0)
    assert cache().countries[0]["name"] == "Germany"
    assert cache().countries[0]["name"] == "Germany"  # reload failed: last good copy
