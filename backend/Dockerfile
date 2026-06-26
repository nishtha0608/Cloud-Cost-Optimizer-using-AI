FROM python:3.12-slim

WORKDIR /app

# Install system deps for matplotlib/reportlab
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    g++ \
    libfreetype6-dev \
    libpng-dev \
    pkg-config \
    && rm -rf /var/lib/apt/lists/*

# Install heavy scientific packages first (separate layer — cached on retry)
RUN pip install --no-cache-dir --timeout 300 \
    numpy==2.1.0 \
    pandas==2.2.2 \
    matplotlib==3.9.2 \
    Pillow==10.4.0

# Install web framework + remaining packages
RUN pip install --no-cache-dir --timeout 300 \
    fastapi==0.115.0 \
    "uvicorn[standard]==0.30.6" \
    python-multipart==0.0.9 \
    reportlab==4.2.2 \
    httpx==0.27.2 \
    pydantic==2.8.2 \
    pydantic-settings==2.4.0 \
    aiofiles==24.1.0 \
    openpyxl==3.1.5 \
    python-dateutil==2.9.0

COPY . .

RUN mkdir -p /app/data/uploads /app/data/reports

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/api/health')" || exit 1

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "2", "--log-level", "info"]
