# Strežnik za obdelavo parcel (FastAPI). Gradi se v GitHub Actions in teče na Cloud Run.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8080

WORKDIR /srv
COPY requirements.txt .
RUN pip install -r requirements.txt

COPY app ./app

# brez korenskih pravic
RUN useradd --system --uid 10001 streznik
USER streznik

EXPOSE 8080
# en proces: opravila tečejo v ozadju istega procesa, Cloud Run doda instance po potrebi
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]
