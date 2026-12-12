"""Python endpoints for the portfolio's demo projects.

Vercel forwards /api/py/* to this app with the original path, so every route lives
under the /api/py prefix. Later projects add their own routers to `api`.
"""

from fastapi import APIRouter, FastAPI

from app.invoices.router import router as invoices_router
from app.scraper.router import router as scraper_router

app = FastAPI(title="Portfolio backend", docs_url=None, redoc_url=None, openapi_url=None)

api = APIRouter(prefix="/api/py")


@api.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


api.include_router(invoices_router)
api.include_router(scraper_router)
app.include_router(api)
