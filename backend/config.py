from pydantic_settings import BaseSettings
from typing import List, Optional


class Settings(BaseSettings):
    OLLAMA_BASE_URL: str = "http://ollama:11434"
    OLLAMA_MODEL: str = "llama3.2"
    UPLOAD_DIR: str = "/app/data/uploads"
    REPORTS_DIR: str = "/app/data/reports"
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:80",
        "http://frontend:80",
        "http://frontend",
    ]
    MAX_FILE_SIZE_MB: int = 20
    ADMIN_PASSWORD: Optional[str] = None

    class Config:
        env_file = ".env"


settings = Settings()
