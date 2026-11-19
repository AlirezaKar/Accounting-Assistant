"""
Backend tests for Accounting Assistant.
Run from backend/ directory: venv/bin/pytest tests/ -v
"""
import os
import tempfile

import pytest
from fastapi.testclient import TestClient

# Use a temp SQLite DB for tests so we don't clobber the real accounting.db
tmpdb = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["DATABASE_URL"] = f"sqlite:///{tmpdb.name}"
os.environ["DEBUG"] = "true"
os.environ["SECRET_KEY"] = "test-secret-key"
os.environ["CORS_ORIGINS"] = "http://localhost:3000"

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    return TestClient(app)


@pytest.fixture
def profile(client):
    r = client.post("/profiles/", json={"name": "Test Profile", "color": "classic"})
    assert r.status_code == 201, r.text
    return r.json()


def test_health(client):
    r = client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_create_profile(client):
    r = client.post("/profiles/", json={"name": "Profile A", "color": "blue"})
    assert r.status_code == 201
    data = r.json()
    assert data["name"] == "Profile A"
    assert "id" in data


def test_list_profiles(client):
    r = client.get("/profiles/")
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_create_transaction(client, profile):
    payload = {
        "tx_type": "income",
        "title": "Salary",
        "amount_toman": 5000000,
        "category": "salary",
        "account": "main_card",
        "merchant": "Employer",
        "iso_date": "2024-01-15",
        "jalali_date": "1402/10/25",
        "necessity": "essential",
        "tags": "work",
        "notes": "Monthly salary",
        "profile_id": profile["id"],
    }
    r = client.post("/transactions/", json=payload)
    assert r.status_code == 201, r.text
    tx = r.json()
    assert tx["title"] == "Salary"
    assert tx["sort_order"] == 0
    assert tx["profile_id"] == profile["id"]
    return tx


def test_list_transactions(client, profile):
    # Create a few transactions
    for i, title in enumerate(["Alpha", "Beta", "Gamma"]):
        client.post(
            "/transactions/",
            json={
                "tx_type": "expense",
                "title": title,
                "amount_toman": 1000 * (i + 1),
                "category": "groceries",
                "account": "main_card",
                "merchant": "",
                "iso_date": f"2024-01-{10 + i:02d}",
                "jalali_date": "1402/10/20",
                "necessity": "essential",
                "tags": "",
                "notes": "",
                "profile_id": profile["id"],
            },
        )
    r = client.get("/transactions/", params={"profile_id": profile["id"]})
    assert r.status_code == 200
    txs = r.json()
    assert len(txs) >= 3


def test_filter_by_type(client, profile):
    r = client.get(
        "/transactions/",
        params={"profile_id": profile["id"], "tx_type": "income"},
    )
    assert r.status_code == 200
    for tx in r.json():
        assert tx["tx_type"] == "income"


def test_get_transaction(client, profile):
    r = client.post(
        "/transactions/",
        json={
            "tx_type": "expense",
            "title": "Single Tx",
            "amount_toman": 1234,
            "category": "transport",
            "account": "main_card",
            "merchant": "",
            "iso_date": "2024-02-01",
            "jalali_date": "1402/11/12",
            "necessity": "essential",
            "tags": "",
            "notes": "",
            "profile_id": profile["id"],
        },
    )
    tx_id = r.json()["id"]
    r = client.get(f"/transactions/{tx_id}", params={"profile_id": profile["id"]})
    assert r.status_code == 200
    assert r.json()["id"] == tx_id


def test_update_transaction(client, profile):
    r = client.post(
        "/transactions/",
        json={
            "tx_type": "expense",
            "title": "To Update",
            "amount_toman": 100,
            "category": "food",
            "account": "main_card",
            "merchant": "",
            "iso_date": "2024-03-01",
            "jalali_date": "1402/12/11",
            "necessity": "essential",
            "tags": "",
            "notes": "",
            "profile_id": profile["id"],
        },
    )
    tx_id = r.json()["id"]
    r = client.put(
        f"/transactions/{tx_id}",
        json={
            "tx_type": "expense",
            "title": "Updated Title",
            "amount_toman": 999,
            "category": "food",
            "account": "main_card",
            "merchant": "",
            "iso_date": "2024-03-01",
            "jalali_date": "1402/12/11",
            "necessity": "essential",
            "tags": "",
            "notes": "",
            "profile_id": profile["id"],
        },
    )
    assert r.status_code == 200
    assert r.json()["title"] == "Updated Title"
    assert r.json()["amount_toman"] == 999


def test_delete_transaction(client, profile):
    r = client.post(
        "/transactions/",
        json={
            "tx_type": "expense",
            "title": "To Delete",
            "amount_toman": 50,
            "category": "food",
            "account": "main_card",
            "merchant": "",
            "iso_date": "2024-03-02",
            "jalali_date": "1402/12/12",
            "necessity": "essential",
            "tags": "",
            "notes": "",
            "profile_id": profile["id"],
        },
    )
    tx_id = r.json()["id"]
    r = client.delete(f"/transactions/{tx_id}", params={"profile_id": profile["id"]})
    assert r.status_code == 204
    r = client.get(f"/transactions/{tx_id}", params={"profile_id": profile["id"]})
    assert r.status_code == 404


def test_reorder_transactions(client, profile):
    # Create 3 transactions
    ids = []
    for title in ["First", "Second", "Third"]:
        r = client.post(
            "/transactions/",
            json={
                "tx_type": "income",
                "title": title,
                "amount_toman": 1000,
                "category": "salary",
                "account": "main_card",
                "merchant": "",
                "iso_date": "2024-04-01",
                "jalali_date": "1403/1/12",
                "necessity": "essential",
                "tags": "",
                "notes": "",
                "profile_id": profile["id"],
            },
        )
        ids.append(r.json()["id"])

    # Reorder: Third, First, Second
    r = client.post(
        "/transactions/reorder",
        params={"profile_id": profile["id"]},
        json={"transaction_ids": [ids[2], ids[0], ids[1]]},
    )
    assert r.status_code == 200, r.text
    ordered = r.json()
    assert [t["title"] for t in ordered] == ["Third", "First", "Second"]
    assert [t["sort_order"] for t in ordered] == [0, 1, 2]

    # Verify list order respects sort_order
    r = client.get(
        "/transactions/",
        params={"profile_id": profile["id"], "order_by_sort": "true"},
    )
    assert r.status_code == 200
    listed = r.json()
    titles = [t["title"] for t in listed]
    # The three reordered ones should appear first in the new order
    assert titles[:3] == ["Third", "First", "Second"], titles


def test_available_periods(client, profile):
    r = client.get(
        "/transactions/periods/available",
        params={"period_type": "month", "profile_id": profile["id"]},
    )
    assert r.status_code == 200
    periods = r.json()
    assert isinstance(periods, list)


def test_delete_period(client, profile):
    # Create a tx in Jan 2024
    client.post(
        "/transactions/",
        json={
            "tx_type": "expense",
            "title": "Jan tx",
            "amount_toman": 100,
            "category": "food",
            "account": "main_card",
            "merchant": "",
            "iso_date": "2024-01-05",
            "jalali_date": "1402/10/15",
            "necessity": "essential",
            "tags": "",
            "notes": "",
            "profile_id": profile["id"],
        },
    )
    r = client.delete(
        "/transactions/period/month/m_2024_1",
        params={"profile_id": profile["id"]},
    )
    assert r.status_code == 200
    assert r.json()["deleted"] >= 1


def test_backup_export_import(client, profile):
    # Export
    r = client.post("/backup/export", json={"profile_id": profile["id"], "password": None})
    assert r.status_code == 200, r.text
    data = r.json()
    assert "encrypted" in data
    assert "data" in data

    # Create a new profile and import
    r2 = client.post("/profiles/", json={"name": "Import Profile", "color": "green"})
    assert r2.status_code == 201
    new_profile = r2.json()

    # Import via text endpoint
    import_payload = {
        "encrypted": data["encrypted"],
        "data": data["data"],
        "profile_id": new_profile["id"],
        "merge": True,
        "password": None,
    }
    r3 = client.post("/backup/import/text", json=import_payload)
    assert r3.status_code == 200, r3.text
    result = r3.json()
    assert result["imported_transactions"] >= 0


def test_crud_all_endpoints(client, profile):
    """Smoke test: goals, currencies, settings, cms, feedback."""
    # Goals
    r = client.post(
        "/goals/",
        json={
            "title": "Vacation",
            "target_toman": 1000000,
            "deadline": "2025-01-01",
            "notes": "",
            "profile_id": profile["id"],
        },
    )
    assert r.status_code == 201
    goal_id = r.json()["id"]
    r = client.get("/goals/", params={"profile_id": profile["id"]})
    assert r.status_code == 200

    # Currencies
    r = client.post(
        "/currencies/",
        json={
            "code": "USD",
            "symbol": "$",
            "flag": "🇺🇸",
            "name_fa": "دالر آمریکا",
            "name_en": "US Dollar",
            "rate_toman": 42000,
            "profile_id": profile["id"],
        },
    )
    assert r.status_code == 201, r.text

    # Settings
    r = client.post(
        "/settings/",
        json={"key": "theme", "value": "dark", "profile_id": profile["id"]},
    )
    assert r.status_code in (200, 201)

    # CMS
    r = client.post(
        "/cms/",
        json={
            "group_type": "tips",
            "code": "save_money",
            "name_fa": "ذخیره پول",
            "name_en": "Save Money",
            "profile_id": profile["id"],
        },
    )
    assert r.status_code == 201, r.text

    # Feedback
    r = client.post(
        "/feedback/",
        json={"body": "Great app", "contact": "test@test.com"},
    )
    assert r.status_code in (200, 201), r.text