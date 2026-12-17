# backend/app/main.py
import os
from pathlib import Path
from dotenv import load_dotenv

# Explicitly load backend/.env regardless of where start.bat is run from
ENV_PATH = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(dotenv_path=ENV_PATH)

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .database import database, models
from .routers import (
    auth,
    ingestion,
    logs,
    masters,
    metadata,
    reports,
    search,
    similarity,
)

# Create any missing database tables on startup
models.Base.metadata.create_all(bind=database.engine)

app = FastAPI(title="Jewelry OS API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve uploaded & cropped images from STORAGE_DIR
BASE_STORAGE = os.getenv("STORAGE_DIR", "storage")
os.makedirs(BASE_STORAGE, exist_ok=True)
app.mount("/storage", StaticFiles(directory=BASE_STORAGE), name="storage")

# Public & admin auth routes
app.include_router(auth.router)
app.include_router(auth.admin_router)

# Protected workspace routes (require valid login token)
auth_dependency = [Depends(auth.get_current_user)]
app.include_router(ingestion.router, dependencies=auth_dependency)
app.include_router(metadata.router, dependencies=auth_dependency)
app.include_router(search.router, dependencies=auth_dependency)
app.include_router(logs.router, dependencies=auth_dependency)
app.include_router(reports.router, dependencies=auth_dependency)
app.include_router(similarity.router, dependencies=auth_dependency)
app.include_router(masters.router, dependencies=auth_dependency)


@app.get("/api/health")
def read_root():
    return {"status": "online", "message": "Jewelry OS API is running"}


# Serve built React frontend (kept last so it never shadows /api or /storage)
FRONTEND_DIST = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "../../frontend/dist")
)
if os.path.exists(FRONTEND_DIST):
    app.mount("/", StaticFiles(directory=FRONTEND_DIST, html=True), name="frontend")