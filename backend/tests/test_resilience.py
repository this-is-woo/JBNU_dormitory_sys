"""서버가 예상 밖의 상황에서도 멈추지 않고 알아들을 수 있는 응답을 주는지"""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import supabase_client


@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c


def test_bad_supabase_config_does_not_break_health(client, monkeypatch):
    from app.config import Settings

    monkeypatch.setattr(supabase_client, "get_settings", lambda: Settings(supabase_url="not a url", supabase_secret_key="x"))
    supabase_client.get_supabase.cache_clear()
    try:
        assert supabase_client.get_supabase() is None
        monkeypatch.setattr(supabase_client, "_last_keepalive", 0.0)
        assert client.get("/health").status_code == 200
    finally:
        supabase_client.get_supabase.cache_clear()
