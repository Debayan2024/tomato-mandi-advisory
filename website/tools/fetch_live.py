"""Download current tomato mandi prices from data.gov.in into site/data/live.json.

Runs inside GitHub Actions. The API key comes from the DATA_GOV_API_KEY
environment variable and is never written to the site. Any failure writes an
empty file, so the website still deploys and runs on the model alone.
"""
import json
import os
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "site" / "data" / "live.json"
URL = "https://api.data.gov.in/resource/9ef84268-d588-465a-a308-a864a43d0070"
FIELDS = ("state", "district", "market", "variety", "modal_price", "arrival_date")
PAGE = 1000
MAX_PAGES = 20


def fetch(key):
    records = []
    for page in range(MAX_PAGES):
        query = urllib.parse.urlencode({
            "api-key": key,
            "format": "json",
            "filters[commodity]": "Tomato",
            "limit": PAGE,
            "offset": page * PAGE,
        })
        with urllib.request.urlopen(f"{URL}?{query}", timeout=60) as resp:
            batch = json.load(resp).get("records", [])
        if not batch:
            break
        records += [{f: r.get(f) for f in FIELDS} for r in batch]
    return records


def main():
    key = os.environ.get("DATA_GOV_API_KEY", "").strip()
    records = []
    if not key:
        print("No DATA_GOV_API_KEY set; publishing without government prices")
    else:
        try:
            records = fetch(key)
            print(f"Fetched {len(records)} tomato records")
        except Exception as e:  # do not print e: it can contain the URL with the key
            print(f"::warning::Government price fetch failed: {type(e).__name__}")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "records": records,
    }), encoding="utf-8")


if __name__ == "__main__":
    main()
