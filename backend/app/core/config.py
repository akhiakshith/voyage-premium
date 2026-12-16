import os


APP_NAME = "voyage-api"
SUPABASE_URL = os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_ANON_KEY") or os.getenv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY")
FRONTEND_URLS = [
    value.strip()
    for value in os.getenv("FRONTEND_URL", "http://localhost:3000").split(",")
    if value.strip()
]
RATE_LIMIT = int(os.getenv("RATE_LIMIT_PER_MINUTE", "100"))
