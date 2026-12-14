"""Tests for OpenAI LLM/Whisper fallback and Twilio WhatsApp + Voice adapters & webhooks."""

import json
import pytest
from sqlalchemy import select

from app.adapters.channels.base import OutboundChoicePrompt
from app.adapters.channels.exotel_voice import trigger_exotel_outbound_call
from app.adapters.channels.whatsapp_bsp import send_whatsapp_prompt
from app.adapters.lyzr.client import LyzrCallResult
from app.adapters.speech.bhashini import transcribe_audio
from app.config import get_settings
from app.models.catalogue import Product
from app.models.governance import AgentEvent, UsageMeter
from app.models.people import Member, SHG
from app.services.pricing import PricingBreakdown, analyze_and_draft_pricing


def test_openai_fallback_for_pricing_and_intake_router(client, db_session, monkeypatch):
    shg = db_session.scalar(select(SHG))
    member = db_session.scalar(select(Member).where(Member.shg_id == shg.id, Member.role == "member"))
    assert member is not None

    monkeypatch.setenv("LYZR_API_KEY", "")
    monkeypatch.setenv("LYZR_ROUTER_AGENT_ID", "")
    monkeypatch.setenv("LYZR_PRICING_AGENT_ID", "")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-openai")
    get_settings.cache_clear()
    monkeypatch.setattr(get_settings(), "whatsapp_gateway_keys", {"test-whatsapp": "*"})

    def fake_openai(*, system_prompt: str, message: str, session_id: str) -> LyzrCallResult:
        if "RouteIntentSchema" in system_prompt:
            return LyzrCallResult(
                trace_id="chatcmpl-route-123",
                raw_response=json.dumps({"intent": "BLOCKER_REPORT", "confidence": 0.91, "reason": "Machine issue"}),
                total_tokens=110,
                provider="openai",
            )
        return LyzrCallResult(
            trace_id="chatcmpl-price-456",
            raw_response=json.dumps(
                {
                    "verdict": "COUNTER_OFFER",
                    "recommended_price_inr": 88.87,
                    "rationale": "Offer is below MVP of Rs 88.87/unit.",
                    "draft_message": "Thank you! Our minimum viable price is Rs 88.87/unit.",
                }
            ),
            total_tokens=150,
            provider="openai",
        )

    monkeypatch.setattr("app.adapters.lyzr.orchestrator.call_openai_json_agent", fake_openai)
    monkeypatch.setattr("app.adapters.lyzr.client.call_openai_json_agent", fake_openai)

    try:
        # 1. Ambiguous message (no keyword hit) routes via OpenAIRouterAgent
        res = client.post(
            "/api/webhooks/whatsapp",
            headers={"Authorization": "Bearer test-whatsapp"},
            json={"shg_id": shg.id, "sender_phone": member.phone_enc, "text": "aaj kaam ruk gaya hai"},
        )
        assert res.status_code == 200
        assert res.json()["status"] == "BLOCKER_REPORTED"
        assert res.json()["trace_id"] == "chatcmpl-route-123"

        ev = db_session.scalar(
            select(AgentEvent).where(
                AgentEvent.trace_id == "chatcmpl-route-123",
                AgentEvent.step_name == "route",
            )
        )
        assert ev is not None
        assert ev.agent_name == "OpenAIRouterAgent"

        usage = db_session.scalar(
            select(UsageMeter).where(UsageMeter.trace_id == "chatcmpl-route-123", UsageMeter.provider == "openai")
        )
        assert usage is not None
        assert usage.quantity == 110

        # 2. Pricing analyst falls back to OpenAIPricingAnalystAgent
        breakdown = PricingBreakdown(
            material_cost_per_unit_inr=39.0,
            labour_cost_per_unit_inr=30.0,
            overhead_per_unit_inr=8.28,
            margin_per_unit_inr=11.59,
            market_trend_adjustment_inr=0.0,
            market_trend_is_placeholder=True,
            market_trend_note="No trend data",
            minimum_viable_price_per_unit_inr=88.87,
            buyer_offer_per_unit_inr=75.0,
            gap_pct=-15.61,
            recommendation="COUNTER_OFFER",
        )
        pricing_res = analyze_and_draft_pricing(
            breakdown,
            shg_id=shg.id,
            order_code="ORD-OAI1",
            product_name="Cotton Tote Bag",
            quantity=40,
        )
        assert pricing_res["engine"] == "openai"
        assert pricing_res["agent_name"] == "OpenAIPricingAnalystAgent"
        assert pricing_res["trace_id"] == "chatcmpl-price-456"
        assert pricing_res["tokens"] == 150
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_openai_whisper_asr_fallback(monkeypatch):
    monkeypatch.setenv("BHASHINI_API_KEY", "")
    monkeypatch.setenv("BHASHINI_USER_ID", "")
    monkeypatch.setenv("SARVAM_API_KEY", "")
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-whisper")
    get_settings.cache_clear()

    class _FakeResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {"text": "40 cotton tote bags needed"}

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, **kwargs):
            assert url.endswith("/audio/transcriptions")
            return _FakeResp()

    monkeypatch.setattr("app.adapters.speech.bhashini.httpx.AsyncClient", _FakeAsyncClient)
    try:
        out = await transcribe_audio(b"RIFF....WAVE", source_language="kn")
        assert out.provider == "openai_whisper"
        assert out.transcript == "40 cotton tote bags needed"
        assert out.confidence > 0.8
    finally:
        get_settings.cache_clear()


@pytest.mark.asyncio
async def test_twilio_outbound_whatsapp_and_voice(monkeypatch):
    monkeypatch.setenv("WHATSAPP_PROVIDER", "twilio")
    monkeypatch.setenv("VOICE_PROVIDER", "twilio")
    monkeypatch.setenv("TWILIO_ACCOUNT_SID", "AC12345")
    monkeypatch.setenv("TWILIO_AUTH_TOKEN", "secret-token")
    monkeypatch.setenv("TWILIO_WHATSAPP_FROM", "whatsapp:+14155238886")
    monkeypatch.setenv("TWILIO_VOICE_FROM", "+14155550100")
    get_settings.cache_clear()

    called_urls: list[str] = []

    class _FakeResp:
        def raise_for_status(self):
            return None

        def json(self):
            return {"sid": "SM_TEST_123"}

    class _FakeAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def post(self, url, **kwargs):
            called_urls.append(url)
            return _FakeResp()

    monkeypatch.setattr("app.adapters.channels.whatsapp_bsp.httpx.AsyncClient", _FakeAsyncClient)
    monkeypatch.setattr("app.adapters.channels.exotel_voice.httpx.AsyncClient", _FakeAsyncClient)

    try:
        prompt = OutboundChoicePrompt(fact="Test fact", action="Test action", request="Test request", language="en")
        wa_res = await send_whatsapp_prompt("+919800000005", prompt)
        assert wa_res["status"] == "SENT"
        assert wa_res["provider"] == "twilio"

        voice_res = await trigger_exotel_outbound_call("+919800000002", "https://example.com/exoml")
        assert voice_res["status"] == "CALL_INITIATED"
        assert voice_res["provider"] == "twilio"

        assert any("AC12345/Messages.json" in u for u in called_urls)
        assert any("AC12345/Calls.json" in u for u in called_urls)
    finally:
        get_settings.cache_clear()


def test_twilio_inbound_whatsapp_and_voice_webhooks(client, db_session):
    shg = db_session.scalar(select(SHG))
    member = db_session.scalar(select(Member).where(Member.shg_id == shg.id, Member.role == "member"))
    assert member is not None

    # 1. Twilio WhatsApp form-encoded inbound
    wa = client.post(
        f"/api/webhooks/twilio/whatsapp?shg_id={shg.id}",
        data={
            "From": f"whatsapp:{member.phone_enc}",
            "Body": "Sewing machine broken need help",
            "MessageSid": "SM999",
        },
    )
    assert wa.status_code == 200
    assert "<Response><Message>" in wa.text
    assert "BLOCKER_REPORTED" in wa.text

    # 2. Twilio Voice form-encoded inbound -> Member Self-Service IVR
    voice = client.post(
        f"/api/webhooks/twilio/voice?shg_id={shg.id}",
        data={"From": member.phone_enc, "CallSid": "CA999"},
    )
    assert voice.status_code == 200
    assert "<Gather" in voice.text
    assert "Press 1 for your current job allocation" in voice.text
