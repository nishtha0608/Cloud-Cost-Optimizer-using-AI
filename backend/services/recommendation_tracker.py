import json
import logging
import threading
from pathlib import Path
from config import settings

logger = logging.getLogger(__name__)

_TRACKER_FILE = Path(settings.REPORTS_DIR) / "rec_tracker.json"
_lock = threading.Lock()


def _load() -> dict:
    if not _TRACKER_FILE.exists():
        return {}
    try:
        with open(_TRACKER_FILE, "r") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception as e:
        logger.error(f"Failed to read rec tracker: {e}")
        return {}


def _save(data: dict) -> None:
    try:
        _TRACKER_FILE.parent.mkdir(parents=True, exist_ok=True)
        with open(_TRACKER_FILE, "w") as f:
            json.dump(data, f)
    except Exception as e:
        logger.error(f"Failed to write rec tracker: {e}")


def get_statuses(report_id: str) -> dict:
    with _lock:
        data = _load()
        return dict(data.get(report_id, {}))


def set_status(report_id: str, rec_id: str, status: str) -> None:
    with _lock:
        data = _load()
        report = data.get(report_id, {})
        report[rec_id] = status
        data[report_id] = report
        _save(data)
