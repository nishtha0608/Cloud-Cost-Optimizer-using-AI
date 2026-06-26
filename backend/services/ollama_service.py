import httpx
import json
import logging
from typing import List, Optional, AsyncGenerator
from config import settings
from models.schemas import AnalysisSummary, ServiceCost, Recommendation

logger = logging.getLogger(__name__)

# Timeouts
HEALTH_TIMEOUT = 5.0
GENERATE_TIMEOUT = 90.0
CHAT_TIMEOUT = 120.0

# Shared inference options — temperature/top_p are already set in the Modelfile,
# but we can override per-call. num_predict caps output length for speed.
BASE_OPTIONS = {
    "temperature": 0.15,
    "top_p": 0.85,
    "repeat_penalty": 1.12,
}


async def check_ollama_health() -> bool:
    try:
        async with httpx.AsyncClient(timeout=HEALTH_TIMEOUT) as client:
            resp = await client.get(f"{settings.OLLAMA_BASE_URL}/api/tags")
            return resp.status_code == 200
    except Exception:
        return False


async def ensure_model_available() -> bool:
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(f"{settings.OLLAMA_BASE_URL}/api/tags")
            if resp.status_code == 200:
                models = resp.json().get("models", [])
                names = [m.get("name", "").split(":")[0] for m in models]
                target = settings.OLLAMA_MODEL.split(":")[0]
                return target in names
    except Exception:
        pass
    return False


def _top_services_text(services: List[ServiceCost]) -> str:
    return "\n".join(
        f"• {s.display_name}: ${s.total_cost:,.2f}/mo ({s.percentage:.1f}%)"
        for s in services[:5]
    )


def _top_recs_text(recs: List[Recommendation]) -> str:
    return "\n".join(
        f"• {r.title}: save ${r.estimated_monthly_savings:,.2f}/mo"
        for r in recs[:4]
    )


async def generate_ai_summary(
    summary: AnalysisSummary,
    top_services: List[ServiceCost],
    recommendations: List[Recommendation],
) -> Optional[str]:
    prompt = f"""AWS Cost Report — {summary.billing_period_start} to {summary.billing_period_end}
Total: ${summary.total_cost:,.2f}/mo | Potential savings: ${summary.potential_savings:,.2f}/mo ({summary.savings_percentage:.1f}%)
Top service: {summary.top_service} | Idle resources: {summary.idle_resource_count}

Top spenders:
{_top_services_text(top_services)}

Top opportunities:
{_top_recs_text(recommendations)}

Write a 3-sentence executive summary: key cost driver, biggest saving opportunity, and one immediate action. Be specific with numbers."""

    return await _generate(prompt, num_predict=200)


async def generate_ai_insights(
    summary: AnalysisSummary,
    top_services: List[ServiceCost],
) -> Optional[List[str]]:
    prompt = f"""AWS spend: ${summary.total_cost:,.2f}/mo across {summary.total_resources} resources.
Top services: {_top_services_text(top_services)}
Savings opportunity: ${summary.potential_savings:,.2f}/mo

Return ONLY a JSON array of exactly 4 short insight strings (one sentence each, include specific numbers).
Example format: ["insight 1", "insight 2", "insight 3", "insight 4"]"""

    text = await _generate(prompt, num_predict=300)
    if not text:
        return None
    try:
        start, end = text.find("["), text.rfind("]") + 1
        if start >= 0 and end > start:
            return json.loads(text[start:end])
    except Exception:
        pass
    return None


async def explain_recommendation(rec: Recommendation) -> Optional[str]:
    prompt = f"""Recommendation: {rec.title}
Current cost: ${rec.current_monthly_cost:,.2f}/mo → Save ${rec.estimated_monthly_savings:,.2f}/mo ({rec.confidence} confidence)

In 2 sentences: explain the business impact and WHY this saves money. Be concrete, no filler."""

    return await _generate(prompt, num_predict=150)


async def _generate(prompt: str, num_predict: int = 256) -> Optional[str]:
    try:
        async with httpx.AsyncClient(timeout=GENERATE_TIMEOUT) as client:
            resp = await client.post(
                f"{settings.OLLAMA_BASE_URL}/api/generate",
                json={
                    "model": settings.OLLAMA_MODEL,
                    "prompt": prompt,
                    "stream": False,
                    "options": {**BASE_OPTIONS, "num_predict": num_predict},
                },
            )
            if resp.status_code == 200:
                return resp.json().get("response", "").strip() or None
    except Exception as e:
        logger.error(f"Ollama generate error: {e}")
    return None


async def chat_with_context(
    messages: List[dict],
    context: str,
) -> AsyncGenerator[str, None]:
    # System prompt is already baked into cloudcostadvisor model,
    # so we only add the report context as a brief user-facing system note.
    system_note = f"Current report context:\n{context}"

    ollama_messages = [{"role": "system", "content": system_note}]
    for msg in messages:
        ollama_messages.append({"role": msg["role"], "content": msg["content"]})

    try:
        async with httpx.AsyncClient(timeout=CHAT_TIMEOUT) as client:
            async with client.stream(
                "POST",
                f"{settings.OLLAMA_BASE_URL}/api/chat",
                json={
                    "model": settings.OLLAMA_MODEL,
                    "messages": ollama_messages,
                    "stream": True,
                    "options": {
                        **BASE_OPTIONS,
                        "num_predict": 400,   # longer for chat turns
                        "num_ctx": 4096,
                    },
                },
            ) as response:
                async for line in response.aiter_lines():
                    if not line.strip():
                        continue
                    try:
                        data = json.loads(line)
                        content = data.get("message", {}).get("content", "")
                        if content:
                            yield content
                        if data.get("done", False):
                            break
                    except json.JSONDecodeError:
                        continue
    except Exception as e:
        logger.error(f"Ollama chat error: {e}")
        yield "Unable to connect to the AI service. Ensure Ollama is running."
