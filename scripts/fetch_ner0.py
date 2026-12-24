#!/usr/bin/env python3
"""
fetch_ner0.py
-------------
Fetch the "Roles" worksheet underlying data from NER0's public Tableau
dashboard (Positions Database [@NER0cs]) and save a compact JSON snapshot.

This uses the public Tableau embedding endpoints, so no Tableau account or
browser is required. It only needs Python's standard library.

Output:
    .cache/ner0_roles.json

Usage:
    python scripts/fetch_ner0.py
"""
from __future__ import annotations

import argparse
import http.cookiejar
import json
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

WORKBOOK = "PositionsDatabaseNER0cs"
SHEET = "Roles"
VIEW_URL = f"https://public.tableau.com/views/{WORKBOOK}/{WORKBOOK}?:embed=y&:showVizHome=no"
BASE = f"https://public.tableau.com/vizql/w/{WORKBOOK}/v/{urllib.parse.quote(SHEET)}"
VIZ_PATH = f"/w/{WORKBOOK}#0"
UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

KEEP_COLUMNS = [
    "playerID", "Name", "Country", "Team", "currentRole", "CT Role", "T Role",
    "Age", "IGL", "lastUpdate", "HLTV WR", "T RW%", "CT RW%", "CT Score", "T Score",
]
MAPS = ["Ancient", "Cache", "Mirage", "Anubis", "Inferno", "Nuke", "Dust2"]


def request(opener, url, *, headers=None, data=None, method=None, timeout=120):
    req = urllib.request.Request(
        url,
        data=data,
        method=method,
        headers={"User-Agent": UA, "Accept-Language": "en-US,en;q=0.9", **(headers or {})},
    )
    return opener.open(req, timeout=timeout)


def multipart(fields):
    boundary = "----WebKitFormBoundary" + uuid.uuid4().hex
    chunks = []
    for name, value in fields:
        chunks.append(
            f"--{boundary}\r\nContent-Disposition: form-data; name=\"{name}\"\r\n\r\n{value}\r\n".encode("utf-8")
        )
    chunks.append(f"--{boundary}--\r\n".encode("utf-8"))
    return b"".join(chunks), f"multipart/form-data; boundary={boundary}"


def fetch_roles(timeout=180):
    jar = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))

    # Establish public cookies and load the view shell.
    request(opener, VIEW_URL, headers={"Accept": "text/html,application/xhtml+xml"}).read()

    # Start a public viewing session specifically on the "Roles" sheet.
    start = request(
        opener,
        BASE + "/startSession/viewing",
        data=b"",
        method="POST",
        headers={"Accept": "text/javascript", "Referer": VIEW_URL, "Tableau-Viz-Path": VIZ_PATH},
        timeout=90,
    )
    start_body = start.read()
    try:
        session = json.loads(start_body)
    except json.JSONDecodeError as exc:
        raise RuntimeError(
            f"Tableau startSession did not return JSON (HTTP {start.status}, {len(start_body)} bytes)."
        ) from exc
    session_id = session.get("sessionid")
    if not session_id:
        raise RuntimeError("Tableau startSession response did not include a session id.")
    global_header = start.headers.get("Global-Session-Header") or start.headers.get("global-session-header")
    common = {
        "Accept": "text/javascript",
        "Referer": VIEW_URL,
        "Tableau-Viz-Path": VIZ_PATH,
        "X-Session-Id": session_id,
    }
    if global_header:
        common["Global-Session-Header"] = global_header

    # Bootstrap the session. The response contains the workbook layout; data is fetched next.
    bootstrap_params = {
        "worksheetPortSize": json.dumps({"w": 1200, "h": 700}),
        "dashboardPortSize": json.dumps({"w": 1200, "h": 700}),
        "clientDimension": json.dumps({"w": 1200, "h": 700}),
        "renderMapsClientSide": "true",
        "isBrowserRendering": "true",
        "browserRenderingThreshold": "100",
        "formatDataValueLocally": "false",
        "clientNum": "",
        "navType": "Nav",
        "navSrc": "Parse",
        "devicePixelRatio": "1",
        "clientRenderPixelLimit": "16000000",
        "allowAutogenWorksheetPhoneLayouts": "false",
        "sheet_id": session.get("sheetId") or "Roles",
        "showParams": json.dumps({"checkpoint": False, "refresh": False, "refreshUnmodified": False}),
        "stickySessionKey": session.get("stickySessionKey", ""),
        "filterTileSize": "200",
        "locale": "en_US",
        "language": "en",
        "verboseMode": "false",
    }
    request(
        opener,
        f"{BASE}/bootstrapSession/sessions/{session_id}",
        data=urllib.parse.urlencode(bootstrap_params).encode("utf-8"),
        method="POST",
        headers={**common, "Content-Type": "application/x-www-form-urlencoded"},
        timeout=timeout,
    ).read()

    # Ask Tableau for the underlying (logical table) data of the Roles sheet.
    fields = [
        ("versionName", "1.0"),
        ("showDataTableId", "single-table-id-sentinel"),
        ("maxRows", "5000"),
        ("ignoreAliases", "false"),
        ("ignoreSelection", "false"),
        ("includeAllColumns", "true"),
        ("visualIdPresModel", json.dumps({"worksheet": SHEET})),
    ]
    body, ctype = multipart(fields)
    last_error = None
    for attempt in range(3):
        try:
            response = request(
                opener,
                f"{BASE}/sessions/{session_id}/commands/tabdoc/api-get-worksheet-underlying-logical-table-data",
                data=body,
                method="POST",
                headers={**common, "Content-Type": ctype},
                timeout=timeout,
            )
            payload = json.loads(response.read().decode("utf-8-sig"))
            break
        except (urllib.error.URLError, json.JSONDecodeError) as exc:
            last_error = exc
            if attempt == 2:
                raise RuntimeError(f"Tableau data request failed: {last_error}") from exc
            time.sleep(3 + attempt * 3)

    results = payload.get("vqlCmdResponse", {}).get("cmdResultList", [])
    if not results:
        raise RuntimeError("Tableau returned no command results.")
    command_return = results[0].get("commandReturn", {})
    data_table = command_return.get("dataTablePresModel")
    if not data_table:
        validation = command_return.get("commandValidationPresModel") or command_return
        raise RuntimeError(
            "Tableau did not return the Roles data table. "
            f"Response: {json.dumps(validation, ensure_ascii=False)[:500]}"
        )

    table = json.loads(data_table["showDataTable"])["table"]
    schema = [str(column).split("].[")[-1].rstrip("]") for column in table["schema"]]
    tuples = table.get("tuples", [])
    rows = [dict(zip(schema, values)) for values in tuples]

    compact = []
    for row in rows:
        item = {key: row.get(key) for key in KEEP_COLUMNS}
        item["mapRoles"] = {
            map_name: {"ct": row.get(f"CT {map_name}"), "t": row.get(f"T {map_name}")}
            for map_name in MAPS
        }
        compact.append(item)

    if not compact:
        raise RuntimeError("Tableau's Roles data table was empty.")
    if not any(item.get("CT Role") or item.get("T Role") for item in compact):
        raise RuntimeError("Tableau's Roles data table did not contain CT/T roles.")

    return compact


def main():
    parser = argparse.ArgumentParser(description="Fetch NER0 Positions Database roles data.")
    parser.add_argument("--out", default=".cache/ner0_roles.json", help="Output JSON path.")
    args = parser.parse_args()

    print("Fetching NER0 Positions Database (Roles sheet) ...", flush=True)
    roles = fetch_roles()
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(roles, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved {len(roles)} players with CT/T roles to {output.resolve()}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
