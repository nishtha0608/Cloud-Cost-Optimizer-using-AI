import base64
import logging
import secrets
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from routers import upload, analysis, reports, budgets, extras, aws_api
from config import settings

logger = logging.getLogger(__name__)

# Paths that never require auth
_AUTH_EXEMPT = {"/api/health", "/api/docs", "/api/redoc", "/api/openapi.json"}


class BasicAuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        if not settings.ADMIN_PASSWORD:
            return await call_next(request)
        path = request.url.path
        if request.method == "OPTIONS" or path in _AUTH_EXEMPT or not path.startswith("/api"):
            return await call_next(request)

        header = request.headers.get("Authorization", "")
        if header.startswith("Basic "):
            try:
                decoded = base64.b64decode(header[6:]).decode("utf-8")
                _, _, password = decoded.partition(":")
                if secrets.compare_digest(password.encode(), settings.ADMIN_PASSWORD.encode()):
                    return await call_next(request)
            except Exception:
                pass
        return JSONResponse(
            status_code=401,
            content={"detail": "Invalid credentials"},
            headers={"WWW-Authenticate": "Basic"},
        )

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)

app = FastAPI(
    title="Cloud Cost Optimizer API",
    description="AI-powered AWS cloud cost analysis and optimization using Ollama",
    version="1.0.0",
    docs_url="/api/docs",
    redoc_url="/api/redoc",
)

if settings.ADMIN_PASSWORD:
    app.add_middleware(BasicAuthMiddleware)
    logger.info("Admin password set — Basic auth enabled on /api routes")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
Path(settings.REPORTS_DIR).mkdir(parents=True, exist_ok=True)

app.include_router(upload.router, prefix="/api", tags=["Upload"])
app.include_router(analysis.router, prefix="/api", tags=["Analysis"])
app.include_router(reports.router, prefix="/api", tags=["Reports"])
app.include_router(budgets.router, prefix="/api", tags=["Budgets"])
app.include_router(extras.router, prefix="/api", tags=["Extras"])
app.include_router(aws_api.router, prefix="/api", tags=["AWS"])


@app.get("/api/health", tags=["Health"])
async def health_check():
    return {
        "status": "healthy",
        "version": "1.0.0",
        "ollama_url": settings.OLLAMA_BASE_URL,
        "model": settings.OLLAMA_MODEL,
    }


@app.on_event("startup")
async def on_startup():
    logger.info("Cloud Cost Optimizer API starting up...")
    logger.info(f"Ollama URL: {settings.OLLAMA_BASE_URL}")
    logger.info(f"Model: {settings.OLLAMA_MODEL}")
