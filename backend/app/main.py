"""Python endpoints for the portfolio's demo projects.

Vercel forwards /api/py/* to this app with the original path, so every route lives
under the /api/py prefix. Later projects add their own routers to `api`.
"""

from fastapi import APIRouter, FastAPI

app = FastAPI(title="Portfolio backend", docs_url=None, redoc_url=None, openapi_url=None)

api = APIRouter(prefix="/api/py")


@api.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(api)
