"""The per-network limit on conversions: 20 batches an hour, counted through the shared limiter in app/limits.py."""

ACTION = "invoices-convert"
CONVERSIONS_PER_HOUR = 20
WINDOW_SECONDS = 3600
