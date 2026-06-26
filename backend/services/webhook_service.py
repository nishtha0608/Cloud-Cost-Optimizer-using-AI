import json
import logging
import threading
from datetime import datetime
from pathlib import Path
from config import settings

logger = logging.getLogger(__name__)

_WEBHOOK_FILE = Path(settings.REPORTS_DIR) / "webhooks.json"
_lock = threading.Lock()


def get_config() -> dict:
    with _lock:
        if not _WEBHOOK_FILE.exists():
            return {}
        try:
            with open(_WEBHOOK_FILE, "r") as f:
                data = json.load(f)
            return data if isinstance(data, dict) else {}
        except Exception as e:
            logger.error(f"Failed to read webhook config: {e}")
            return {}


def save_config(config: dict) -> None:
    with _lock:
        try:
            _WEBHOOK_FILE.parent.mkdir(parents=True, exist_ok=True)
            with open(_WEBHOOK_FILE, "w") as f:
                json.dump(config, f)
        except Exception as e:
            logger.error(f"Failed to write webhook config: {e}")


def send_alert(event_type: str, payload: dict) -> bool:
    config = get_config()
    if not config or not config.get("enabled") or not config.get("url"):
        return False
    events = config.get("events", [])
    if events and event_type not in events:
        return False

    body = {
        "event": event_type,
        "data": payload,
        "timestamp": datetime.utcnow().isoformat(),
    }
    try:
        import httpx
        with httpx.Client(timeout=10) as client:
            resp = client.post(config["url"], json=body)
        return resp.status_code < 400
    except Exception as e:
        logger.error(f"Webhook send failed: {e}")
        return False
