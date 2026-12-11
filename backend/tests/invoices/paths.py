"""Where the sample invoices (published with the site) and the test-only PDFs live."""

from pathlib import Path

SAMPLES = Path(__file__).parents[3] / "frontend/public/downloads/invoices"
FIXTURES = Path(__file__).parents[1] / "fixtures"
