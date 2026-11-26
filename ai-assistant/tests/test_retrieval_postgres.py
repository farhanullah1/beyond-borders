"""Integration test: the search against real PostgreSQL with the real seed data.

Runs only when TEST_DATABASE_URL points at a database with the seeded tables, e.g. after
`npm run seed` on your laptop:  TEST_DATABASE_URL=postgresql://... pytest
"""
import os

import pytest

from app.retrieval import detect_intents, retrieve

DB = os.getenv("TEST_DATABASE_URL")
needs_db = pytest.mark.skipif(not DB, reason="set TEST_DATABASE_URL to run against a real database")


def connect():
    import psycopg

    return psycopg.connect(DB)


def kinds_and_titles(q):
    return [(d.kind, d.title) for d in retrieve(q, connect, 6)]


def test_intent_detection():
    assert detect_intents("Which universities are in China?") == {"university"}
    assert "visa" in detect_intents("How much is the blocked account?")
    assert detect_intents("hello") == set()


@needs_db
def test_finds_the_german_visa_for_blocked_account_questions():
    assert kinds_and_titles("How much money do I need for the German blocked account?")[0][0] == "visa"


@needs_db
def test_finds_stipendium_hungaricum():
    titles = [t for _, t in kinds_and_titles("Is there a scholarship for Pakistani students in Hungary?")]
    assert any("Stipendium Hungaricum" in t for t in titles)


@needs_db
def test_finds_universities_in_a_country():
    assert ("university", "Tsinghua University") in kinds_and_titles("Which universities are in China?")


@needs_db
def test_off_topic_questions_find_nothing():
    assert kinds_and_titles("what is the meaning of life") == []


@needs_db
def test_sql_injection_is_just_text():
    kinds_and_titles("Germany'; DROP TABLE countries; --")
    with connect() as c:
        assert c.execute("select count(*) from countries").fetchone()[0] > 0
