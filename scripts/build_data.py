#!/usr/bin/env python3
"""
build_data.py
-------------
Merge cached NER0 roles, HLTV players, HLTV teams and HLTV coaches into the
static dataset used by the web interface.

Outputs:
    data/players.json     full snapshot (meta + players + coaches)
    data/players.js       the same snapshot as a plain <script> payload
    data/metadata.json    snapshot metadata
    data/players.csv      player spreadsheet export
    data/coaches.csv      coach spreadsheet export
    data/cs_players.db    SQLite relational database

Usage:
    python scripts/build_data.py
"""
from __future__ import annotations

import csv
import json
import sqlite3
from datetime import datetime
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
CACHE = PROJECT / ".cache"
DATA = PROJECT / "data"
ASSETS = PROJECT / "assets"
DATA.mkdir(parents=True, exist_ok=True)

STATUS_ZH = {"active": "现役", "free_agent": "自由人", "retired": "已退役", "inactive": "非现役", "former": "离任"}
ARCHIVE_ZH = {"active": "现役档案", "retired": "退役档案", "hall_of_fame": "名人堂补充", "event_supplement": "金/银赛事补充"}

ROLE_ZH = {
    "ct": {"AWPer": "狙击手", "Anchor": "包点锚点", "Rotator": "回防轮转", "Mixed": "混合补位"},
    "t": {"AWPer": "狙击手", "Flex": "灵活补位", "Lurker": "潜伏自由人", "Spacetaker": "空间占领者"},
}
OVERALL_ZH = {
    "AWPer": "狙击手", "Closer": "残局收尾", "IGL-AWPer": "指挥 / 狙击手",
    "IGL-Closer": "指挥 / 残局收尾", "IGL-Opener": "指挥 / 突破手", "IGL-Support": "指挥 / 辅助",
    "Opener": "突破手", "Support": "辅助",
}

COUNTRY_OVERRIDES = {
    "BA": "波黑", "PS": "巴勒斯坦", "HK": "中国香港", "MO": "中国澳门", "TW": "中国台湾",
    "EU": "欧洲", "NAM": "北美", "SAM": "南美", "ASI": "亚洲", "OCE": "大洋洲",
    "WLD": "世界/国际", "CIS": "独联体", "INT": "国际", "AFR": "非洲", "MEA": "中东",
}
TEAM_COUNTRY_ZH = {
    "Europe": "欧洲", "Other": "其他/国际", "World": "世界/国际", "North America": "北美",
    "South America": "南美", "Asia": "亚洲", "Oceania": "大洋洲", "International": "国际",
    "Unknown": "未知", "Serbia": "塞尔维亚", "Türkiye": "土耳其", "Turkey": "土耳其",
    "Czech Republic": "捷克", "North Macedonia": "北马其顿", "Bosnia and Herzegovina": "波黑",
    "United Kingdom": "英国", "United States": "美国", "South Africa": "南非",
    "Kazakhstan": "哈萨克斯坦", "Russia": "俄罗斯", "Brazil": "巴西", "Denmark": "丹麦",
    "Ukraine": "乌克兰", "Mongolia": "蒙古", "Sweden": "瑞典", "France": "法国",
    "Finland": "芬兰", "Spain": "西班牙", "Germany": "德国", "Hungary": "匈牙利",
    "Israel": "以色列", "Argentina": "阿根廷", "Norway": "挪威", "Poland": "波兰",
    "Belarus": "白俄罗斯", "Kosovo": "科索沃", "Australia": "澳大利亚", "Belgium": "比利时",
    "Albania": "阿尔巴尼亚", "Lithuania": "立陶宛", "Bulgaria": "保加利亚", "Canada": "加拿大",
    "Romania": "罗马尼亚", "Latvia": "拉脱维亚", "Colombia": "哥伦比亚", "Costa Rica": "哥斯达黎加",
    "China": "中国", "Indonesia": "印度尼西亚", "Singapore": "新加坡", "Malaysia": "马来西亚",
    "Thailand": "泰国", "Vietnam": "越南", "Japan": "日本", "South Korea": "韩国",
    "India": "印度", "New Zealand": "新西兰", "Mexico": "墨西哥", "Chile": "智利",
    "Peru": "秘鲁", "Uruguay": "乌拉圭", "Venezuela": "委内瑞拉", "Netherlands": "荷兰",
    "Italy": "意大利", "Switzerland": "瑞士", "Austria": "奥地利", "Greece": "希腊",
    "Georgia": "格鲁吉亚", "Armenia": "亚美尼亚", "Azerbaijan": "阿塞拜疆", "Moldova": "摩尔多瓦",
    "Slovenia": "斯洛文尼亚", "Croatia": "克罗地亚", "Montenegro": "黑山", "Cyprus": "塞浦路斯",
    "Luxembourg": "卢森堡", "Egypt": "埃及", "Morocco": "摩洛哥", "Tunisia": "突尼斯",
    "Algeria": "阿尔及利亚", "Nigeria": "尼日利亚", "Kenya": "肯尼亚", "Iraq": "伊拉克",
    "Iran": "伊朗", "Jordan": "约旦", "Saudi Arabia": "沙特阿拉伯", "United Arab Emirates": "阿联酋",
    "Qatar": "卡塔尔", "Kuwait": "科威特", "Lebanon": "黎巴嫩", "Syria": "叙利亚",
}

# Intl.DisplayNames zh-CN mapping, generated from Node.js.
COUNTRY_ZH = json.loads((PROJECT / "scripts" / "country_names_zh.json").read_text(encoding="utf-8"))
COUNTRY_ZH.update(COUNTRY_OVERRIDES)


def country_zh(code, name):
    code = (code or "").upper()
    return COUNTRY_ZH.get(code) or TEAM_COUNTRY_ZH.get(name or "") or name or "未知"


def clean_role(value):
    if value is None:
        return ""
    value = str(value).strip()
    if not value or value.startswith("%"):
        return ""
    return value


def parse_dmy(date_text):
    try:
        return datetime.strptime(date_text, "%d/%m/%Y").date()
    except Exception:
        return None


def build():
    roles_rows = json.loads((CACHE / "ner0_roles.json").read_text(encoding="utf-8"))
    players_cache = {
        str(p["hltvId"]): p
        for p in (json.loads(path.read_text(encoding="utf-8")) for path in sorted((CACHE / "hltv_players").glob("*.json")))
    }
    teams_cache = {
        str(t["id"]): t
        for t in (json.loads(path.read_text(encoding="utf-8")) for path in sorted((CACHE / "hltv_teams").glob("*.json")))
    }
    coaches_cache = {
        str(c["id"]): c
        for c in (json.loads(path.read_text(encoding="utf-8")) for path in sorted((CACHE / "hltv_coaches").glob("*.json")))
    }
    role_by_id = {str(row["playerID"]): row for row in roles_rows}
    hof_path = CACHE / "hltv_hall_of_fame.json"
    hof_entries = []
    if hof_path.exists():
        hof_entries = json.loads(hof_path.read_text(encoding="utf-8")).get("inductees", [])
    hof_by_id = {str(entry["id"]): entry for entry in hof_entries}
    event_path = CACHE / "hltv_event_participants.json"
    event_mapping = {}
    event_filters = {}
    if event_path.exists():
        event_document = json.loads(event_path.read_text(encoding="utf-8"))
        event_mapping = event_document.get("players", {})
        event_filters = event_document.get("filters", {})
    warnings = []

    def team_payload(team_id, fallback_name=""):
        data = teams_cache.get(str(team_id)) if team_id else None
        if data and data.get("status") != "missing":
            name = data.get("name") or fallback_name
            country = data.get("country") or "Unknown"
            code = (data.get("countryCode") or "").upper()
        else:
            name = fallback_name
            country = "Unknown"
            code = ""
        return {
            "id": str(team_id) if team_id else None,
            "name": name,
            "country": country,
            "countryCode": code,
            "countryZh": country_zh(code, country),
        }

    players = []
    for pid, source in players_cache.items():
        role_row = role_by_id.get(pid)
        code = (source.get("countryCode") or "").upper()
        player_country = source.get("country") or (role_row.get("Country") if role_row else "") or ""
        current = None
        if source.get("currentTeam"):
            current = team_payload(source["currentTeam"].get("id"), source["currentTeam"].get("name") or "")

        teams = []
        seen = set()
        for item in source.get("teams", []):
            tid = str(item.get("id") or "")
            if tid and tid in seen:
                continue
            if tid:
                seen.add(tid)
            payload = team_payload(tid, item.get("name") or "")
            teams.append({
                **payload,
                "periods": item.get("periods") or [],
                "current": bool(current and tid and current.get("id") == tid),
            })
        if current and current.get("id") and current["id"] not in seen:
            teams.insert(0, {**current, "periods": ["Present"], "current": True})
        if current and current.get("id"):
            for team in teams:
                team["current"] = team.get("id") == current["id"]

        major_wins_raw = source.get("majorWins", [])
        major_mvps = []
        for mvp in source.get("majorMvps", []):
            match = next(
                (
                    m for m in source.get("majorAppearances", [])
                    if (mvp.get("eventId") and m.get("eventId") == mvp.get("eventId")) or m.get("event") == mvp.get("event")
                ),
                None,
            )
            major_mvps.append({
                "event": mvp.get("event") or "",
                "eventId": mvp.get("eventId"),
                "year": mvp.get("year"),
                "team": match.get("team") if match else None,
            })
        mvp_keys = {(m.get("eventId"), m.get("event")) for m in major_mvps}
        major_wins = [
            {
                "event": win.get("event") or "",
                "eventId": win.get("eventId"),
                "year": win.get("year"),
                "team": win.get("team"),
                "teamId": win.get("teamId"),
                "mvp": (win.get("eventId"), win.get("event")) in mvp_keys,
            }
            for win in major_wins_raw
        ]
        major_wins.sort(key=lambda m: (m.get("year") or 0, m.get("event") or ""))
        major_mvps.sort(key=lambda m: (m.get("year") or 0, m.get("event") or ""))
        top20 = sorted(
            [{"year": t["year"], "rank": t["rank"], "url": t.get("url") or ""} for t in source.get("top20", [])],
            key=lambda t: t["year"],
        )

        roles = None
        if role_row:
            map_roles = {}
            for map_name, values in (role_row.get("mapRoles") or {}).items():
                ct = clean_role(values.get("ct"))
                t = clean_role(values.get("t"))
                if ct or t:
                    map_roles[map_name] = {"ct": ct, "t": t}
            roles = {
                "ct": clean_role(role_row.get("CT Role")),
                "t": clean_role(role_row.get("T Role")),
                "overall": clean_role(role_row.get("currentRole")),
                "igl": str(role_row.get("IGL", "")).lower() == "true",
                "ctScore": float(role_row["CT Score"]) if role_row.get("CT Score") not in (None, "") else None,
                "tScore": float(role_row["T Score"]) if role_row.get("T Score") not in (None, "") else None,
                "ctRoundWinPct": float(role_row["CT RW%"]) if role_row.get("CT RW%") not in (None, "") else None,
                "tRoundWinPct": float(role_row["T RW%"]) if role_row.get("T RW%") not in (None, "") else None,
                "mapRoles": map_roles,
                "lastUpdate": role_row.get("lastUpdate"),
            }

        photo_path = ASSETS / "players" / f"{pid}.webp"
        photo_local = f"assets/players/{pid}.webp" if photo_path.exists() and photo_path.stat().st_size > 300 else ""
        age = source.get("age")
        if age is None and role_row and str(role_row.get("Age", "")).isdigit():
            age = int(role_row["Age"])
        hof_entry = hof_by_id.get(pid)
        event_entry = event_mapping.get(pid) or {}
        major_event = event_entry.get("majorEvent") or {}
        big_event = event_entry.get("bigEvent") or {}
        player = {
            "id": pid,
            "hltvId": pid,
            "nickname": (role_row.get("Name") if role_row else None) or source.get("nickname") or "",
            "hltvNickname": source.get("nickname") or "",
            "realName": source.get("realName") or "",
            "country": player_country,
            "countryCode": code,
            "countryZh": country_zh(code, player_country),
            "photo": source.get("photo") or "",
            "photoLocal": photo_local,
            "archive": source.get("archive") or "active",
            "status": source.get("status") or "active",
            "statusZh": STATUS_ZH.get(source.get("status") or "active", source.get("status") or ""),
            "hallOfFame": bool(hof_entry),
            "hallOfFameYear": hof_entry.get("year") if hof_entry else None,
            "hallOfFameUrl": hof_entry.get("hofUrl") if hof_entry else None,
            "majorEventMaps": major_event.get("maps") if major_event else None,
            "majorEventRating": major_event.get("rating") if major_event else None,
            "bigEventMaps": big_event.get("maps") if big_event else None,
            "bigEventRating": big_event.get("rating") if big_event else None,
            "eventParticipant": bool((major_event.get("maps") or 0) > 0 or (big_event.get("maps") or 0) > 0),
            "retiredOn": source.get("retiredOn"),
            "bench": bool(source.get("bench")),
            "age": age,
            "currentTeam": current if source.get("status") == "active" else None,
            "teams": teams,
            "roles": roles,
            "roleCoverage": bool(roles),
            "isIGL": roles.get("igl") if roles else None,
            "top20": top20,
            "top20Count": len(top20),
            "bestTop20Rank": min((t["rank"] for t in top20), default=None),
            "majorWins": major_wins,
            "majorCount": len(major_wins),
            "majorMvps": major_mvps,
            "majorMvpCount": len(major_mvps),
            "majorAppearances": source.get("majorAppearances", []),
            "majorAppearancesCount": len(source.get("majorAppearances", [])),
            "coachProfile": source.get("coachProfile"),
            "lastUpdate": role_row.get("lastUpdate") if role_row else None,
            "hltvUrl": source.get("finalUrl") or f"https://www.hltv.org/player/{pid}/x",
            "fetchedAt": source.get("fetchedAt"),
        }
        players.append(player)

    if len(players) != len(players_cache):
        raise RuntimeError("Player cache length mismatch.")

    # Coaches
    players_by_id = {p["id"]: p for p in players}
    coaches = []
    for cid, source in coaches_cache.items():
        code = (source.get("countryCode") or "").upper()
        country = source.get("country") or ""
        current = None
        if source.get("currentTeam"):
            current = team_payload(source["currentTeam"].get("id"), source["currentTeam"].get("name") or "")
        teams = []
        seen = set()
        for item in source.get("teamsCoached", []):
            tid = str(item.get("id") or "")
            if tid and tid in seen:
                continue
            if tid:
                seen.add(tid)
            teams.append({
                **team_payload(tid, item.get("name") or ""),
                "periods": item.get("periods") or [],
                "current": bool(current and tid and current.get("id") == tid),
            })
        if current and current.get("id") and current["id"] not in seen:
            teams.insert(0, {**current, "periods": ["Present"], "current": True})
        if current and current.get("id"):
            for team in teams:
                team["current"] = team.get("id") == current["id"]

        player_profile = source.get("playerProfile")
        linked_player = players_by_id.get(cid)
        if not player_profile and linked_player:
            player_profile = {"id": cid, "url": linked_player["hltvUrl"]}
        if player_profile:
            player_profile = {
                **player_profile,
                "inDatabase": bool(linked_player),
                "name": linked_player.get("nickname") if linked_player else None,
            }

        status = "active" if current else "former"
        photo_path = ASSETS / "coaches" / f"{cid}.webp"
        photo_local = f"assets/coaches/{cid}.webp" if photo_path.exists() and photo_path.stat().st_size > 300 else ""
        major_wins = source.get("majorWins", [])
        major_appearances = source.get("majorAppearances", [])
        coaches.append({
            "id": cid,
            "nickname": source.get("nickname") or "",
            "realName": source.get("realName") or "",
            "country": country,
            "countryCode": code,
            "countryZh": country_zh(code, country),
            "photo": source.get("photo") or "",
            "photoLocal": photo_local,
            "age": source.get("age"),
            "status": status,
            "statusZh": "现役教练" if status == "active" else "离任教练",
            "currentTeam": current if status == "active" else None,
            "teamsCoached": teams,
            "teamsCoachedCount": len(teams),
            "majorWins": major_wins,
            "majorCount": len(major_wins),
            "majorAppearances": major_appearances,
            "majorAppearancesCount": len(major_appearances),
            "playerProfile": player_profile,
            "hltvUrl": source.get("hltvUrl") or f"https://www.hltv.org/coach/{cid}/x",
            "fetchedAt": source.get("fetchedAt"),
        })

    # If a player's coach link points to a coach that was not collected, keep the link
    # intact; the UI falls back to the HLTV coach profile URL.
    for player in players:
        if player.get("coachProfile") and player["coachProfile"].get("id") in coaches_cache:
            player["coachProfile"] = {
                **player["coachProfile"],
                "inDatabase": True,
            }

    players.sort(key=lambda p: p["nickname"].lower())
    coaches.sort(key=lambda c: c["nickname"].lower())

    team_ids = {}
    for p in players:
        for t in p.get("teams", []):
            if t.get("id"):
                team_ids[t["id"]] = t
    for c in coaches:
        for t in c.get("teamsCoached", []):
            if t.get("id"):
                team_ids[t["id"]] = t

    last_dates = [d for d in (parse_dmy(str(row.get("lastUpdate", ""))) for row in roles_rows) if d]
    role_last_update = max(last_dates).isoformat() if last_dates else ""
    now = datetime.now().astimezone()
    generated_at = now.isoformat(timespec="seconds")
    generated_label = now.date().isoformat()

    counts = {
        "players": len(players),
        "activePlayers": sum(1 for p in players if p["status"] == "active"),
        "freeAgents": sum(1 for p in players if p["status"] == "free_agent"),
        "retiredPlayers": sum(1 for p in players if p["status"] == "retired"),
        "inactivePlayers": sum(1 for p in players if p["status"] == "inactive"),
        "activeArchive": sum(1 for p in players if p["archive"] == "active"),
        "retiredArchive": sum(1 for p in players if p["archive"] == "retired"),
        "hallOfFamePlayers": sum(1 for p in players if p.get("hallOfFame")),
        "hallOfFameSupplement": sum(1 for p in players if p["archive"] == "hall_of_fame"),
        "hallOfFameInductees": len(hof_entries),
        "eventSupplement": sum(1 for p in players if p["archive"] == "event_supplement"),
        "eventParticipants": sum(1 for p in players if p.get("eventParticipant")),
        "majorEventParticipants": sum(1 for p in players if (p.get("majorEventMaps") or 0) > 0),
        "bigEventParticipants": sum(1 for p in players if (p.get("bigEventMaps") or 0) > 0),
        "coaches": len(coaches),
        "activeCoaches": sum(1 for c in coaches if c["status"] == "active"),
        "formerCoaches": sum(1 for c in coaches if c["status"] != "active"),
        "roleCovered": sum(1 for p in players if p["roles"]),
        "roleMissing": sum(1 for p in players if not p["roles"]),
        "majorWinners": sum(1 for p in players if p["majorCount"] > 0),
        "majorMvpPlayers": sum(1 for p in players if p["majorMvpCount"] > 0),
        "top20Players": sum(1 for p in players if p["top20Count"] > 0),
        "coachMajorWinners": sum(1 for c in coaches if c["majorCount"] > 0),
        "teams": len(team_ids),
        "countries": len({p["countryCode"] for p in players if p["countryCode"]} | {c["countryCode"] for c in coaches if c["countryCode"]}),
        "activeTeams": len({p["currentTeam"]["id"] for p in players if p.get("currentTeam") and p["currentTeam"].get("id")} | {c["currentTeam"]["id"] for c in coaches if c.get("currentTeam") and c["currentTeam"].get("id")}),
    }

    missing_ner0 = [pid for pid in role_by_id if pid not in players_by_id]
    if missing_ner0:
        warnings.append(f"NER0 players not in HLTV archive: {', '.join(missing_ner0[:20])}")
    missing_hof = [pid for pid in hof_by_id if pid not in players_by_id]
    if missing_hof:
        warnings.append(f"Hall of Fame inductees not in the player cache: {', '.join(missing_hof[:20])}")
    missing_event = [pid for pid in event_mapping if pid not in players_by_id]
    if missing_event:
        warnings.append(f"Major/Big-event candidates not in the player cache: {len(missing_event)}")
    missing_team_data = [tid for tid in team_ids if str(tid) not in teams_cache]
    if missing_team_data:
        warnings.append(f"Teams without fetched metadata: {len(missing_team_data)}")

    meta = {
        "generatedAt": generated_at,
        "generatedAtLabel": generated_label,
        "roleLastUpdate": role_last_update,
        "playerCount": len(players),
        "coachCount": len(coaches),
        "counts": counts,
        "roleSource": {
            "name": "NER0 Positions Database [@NER0cs]",
            "author": "Harry 'NER0' Richards",
            "url": "https://public.tableau.com/app/profile/harry.richards4213/viz/PositionsDatabaseNER0cs/PositionsDatabaseNER0cs",
            "workbook": "PositionsDatabaseNER0cs",
            "worksheet": "Roles",
            "coverage": "NER0 Roles 工作表当前覆盖的选手；不是全部 HLTV 选手都有职责数据。",
        },
        "sources": {
            "hltv": "https://www.hltv.org/players/archive/active",
            "hltvRetired": "https://www.hltv.org/players/archive/retired",
            "hltvPlayer": "https://www.hltv.org/player/{id}/x",
            "hltvTeam": "https://www.hltv.org/team/{id}/x",
            "hltvCoach": "https://www.hltv.org/coach/{id}/x",
            "hltvHallOfFame": "https://www.hltv.org/hall-of-fame",
            "hltvEventsMajors": f"https://www.hltv.org/stats/players?startDate={event_filters.get('startDate', '2012-01-01')}&endDate={event_filters.get('endDate', generated_label)}&matchType=Majors&minMapCount=0",
            "hltvEventsBig": f"https://www.hltv.org/stats/players?startDate={event_filters.get('startDate', '2012-01-01')}&endDate={event_filters.get('endDate', generated_label)}&matchType=BigEvents&minMapCount=0",
        },
        "coverage": {
            "players": "HLTV Active / Retired 选手档案，另以 HLTV Hall of Fame 和 HLTV Majors / Big events 统计作为补充",
            "hallOfFame": f"Hall of Fame 页面当前列出 {len(hof_entries)} 位入选者；其中 {counts['hallOfFameSupplement']} 位未进入 Active / Retired 列表，作为补充档案收录",
            "eventSupplement": f"HLTV Majors / Big events 统计筛选中至少有一张地图记录的选手共 {counts['eventParticipants']} 位；其中 {counts['eventSupplement']} 位未进入 Active / Retired / Hall of Fame，作为金/银赛事补充档案收录",
            "coaches": "从 HLTV 战队页现任教练与拥有教练档案的前选手入口发现的可关联教练档案；HLTV 没有公开的教练总目录",
            "roles": f"NER0 Roles 工作表覆盖 {counts['roleCovered']} / {counts['players']} 位选手；其余选手标注为职责数据暂缺",
        },
        "notes": [
            "选手主名单为 HLTV Active / Retired 两个档案列表，另以 HLTV Hall of Fame 和 HLTV Majors / Big events 统计作为补充；不是 sitemap 中全部历史/业余注册玩家。",
            "Hall of Fame 补充选手没有现役队伍；选手页未标为退役的补充选手状态记为非现役，页面明确标注名人堂身份与入选年份。",
            "金/银赛事补充按 HLTV 统计筛选 Majors + Big events（全部 CS:GO / CS2，时间 2012-01-01 至抓取日，minMapCount=0）判定；只要在任一筛选中至少有一张地图记录即满足条件。",
            "Major 冠军取 HLTV Major achievements 中最终名次为 1st 的赛事；教练取教练页 Major 记录中名次为 1st 的赛事。",
            "Major MVP 取选手 MVP 记录与 Major 出场记录按赛事 ID / 名称匹配的结果。",
            "Top20 保存年份、名次与原文链接；一名选手可多次入选。",
            "队伍归属来自 HLTV 战队页，国际队伍可能显示 Europe / Other 等。",
            "教练收录范围由 HLTV 可发现入口决定，不保证包含所有历史上出现过的教练。",
            "没有任何 NER0 职责数据的选手，其 CT/T、地图职责与 IGL 字段保持为空，不会用推测填充。",
        ],
        "warnings": warnings,
    }
    payload = {"meta": meta, "players": players, "coaches": coaches}

    (DATA / "players.json").write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    (DATA / "metadata.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    (DATA / "players.js").write_text("window.CS_DB = " + json.dumps(payload, ensure_ascii=False) + ";\n", encoding="utf-8")

    # CSV: players
    with (DATA / "players.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([
            "游戏ID", "姓名", "国籍", "国籍代码", "状态", "档案", "现役战队", "现役战队国家/地区",
            "CT方职责", "T方职责", "综合定位", "IGL", "职责数据覆盖", "年龄",
            "Major冠军次数", "Major冠军赛事", "Major MVP次数", "Major MVP赛事",
            "HLTV Top20次数", "Top20年份与名次", "效力过的队伍", "HLTV链接", "职责数据更新",
            "Hall of Fame", "Hall of Fame 年份",
            "Major/Big 赛事参赛", "Major 赛事地图", "Major 赛事 Rating", "Big events 地图", "Big events Rating",
        ])
        for p in players:
            current = p.get("currentTeam")
            writer.writerow([
                p["nickname"], p["realName"], p["countryZh"], p["countryCode"],
                p["statusZh"], ARCHIVE_ZH.get(p["archive"], p["archive"]),
                current["name"] if current else (p["statusZh"] if p["status"] == "retired" else "自由人"),
                current["countryZh"] if current else "",
                ROLE_ZH["ct"].get(p["roles"]["ct"], p["roles"]["ct"]) if p["roles"] else "暂无",
                ROLE_ZH["t"].get(p["roles"]["t"], p["roles"]["t"]) if p["roles"] else "暂无",
                OVERALL_ZH.get(p["roles"]["overall"], p["roles"]["overall"]) if p["roles"] else "暂无",
                ("是" if p["roles"]["igl"] else "否") if p["roles"] else "暂无",
                "NER0 已覆盖" if p["roles"] else "暂无职责数据",
                p["age"] if p["age"] is not None else "",
                p["majorCount"],
                " | ".join(f"{m.get('year') or ''} {m['event']}" + (" [MVP]" if m.get("mvp") else "") for m in p["majorWins"]),
                p["majorMvpCount"],
                " | ".join(f"{m.get('year') or ''} {m['event']}" for m in p["majorMvps"]),
                p["top20Count"],
                " | ".join(f"{t['year']} #{t['rank']}" for t in p["top20"]),
                " | ".join(f"{t['name']} ({t['countryZh']})" for t in p["teams"]),
                p["hltvUrl"], p["lastUpdate"] or "",
                "是" if p.get("hallOfFame") else "否", p.get("hallOfFameYear") or "",
                "是" if p.get("eventParticipant") else "否", p.get("majorEventMaps") or "",
                p.get("majorEventRating") if p.get("majorEventRating") is not None else "",
                p.get("bigEventMaps") or "", p.get("bigEventRating") if p.get("bigEventRating") is not None else "",
            ])

    # CSV: coaches
    with (DATA / "coaches.csv").open("w", encoding="utf-8-sig", newline="") as f:
        writer = csv.writer(f)
        writer.writerow([
            "教练ID", "姓名", "国籍", "国籍代码", "状态", "现役战队", "现役战队国家/地区",
            "执教Major冠军次数", "执教Major冠军赛事", "执教Major出场次数", "执教队伍数",
            "执教过的队伍", "前职业选手", "选手档案链接", "HLTV教练页",
        ])
        for c in coaches:
            current = c.get("currentTeam")
            writer.writerow([
                c["nickname"], c["realName"], c["countryZh"], c["countryCode"], c["statusZh"],
                current["name"] if current else "离任", current["countryZh"] if current else "",
                c["majorCount"],
                " | ".join(f"{m.get('year') or ''} {m['event']}" for m in c["majorWins"]),
                c["majorAppearancesCount"], c["teamsCoachedCount"],
                " | ".join(f"{t['name']} ({t['countryZh']})" for t in c["teamsCoached"]),
                "是" if c["playerProfile"] else "否",
                c["playerProfile"].get("url") if c["playerProfile"] else "", c["hltvUrl"],
            ])

    # SQLite
    db_path = DATA / "cs_players.db"
    if db_path.exists():
        db_path.unlink()
    conn = sqlite3.connect(db_path)
    conn.executescript("""
        CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE players (
            id TEXT PRIMARY KEY, hltv_id TEXT, nickname TEXT, real_name TEXT, country TEXT, country_code TEXT,
            country_zh TEXT, archive TEXT, status TEXT, status_zh TEXT, retired_on TEXT, bench INTEGER, age INTEGER,
            photo TEXT, photo_local TEXT, current_team_id TEXT, current_team_name TEXT,
            current_team_country TEXT, current_team_country_code TEXT, current_team_country_zh TEXT,
            has_ner0_roles INTEGER, ct_role TEXT, ct_role_zh TEXT, t_role TEXT, t_role_zh TEXT,
            overall_role TEXT, overall_role_zh TEXT, is_igl INTEGER, major_count INTEGER, major_mvp_count INTEGER,
            top20_count INTEGER, best_top20_rank INTEGER, major_appearances_count INTEGER,
            coach_profile_id TEXT, coach_profile_url TEXT, last_update TEXT, hltv_url TEXT, fetched_at TEXT,
            hall_of_fame INTEGER, hall_of_fame_year INTEGER, hall_of_fame_url TEXT,
            major_event_maps INTEGER, major_event_rating REAL, big_event_maps INTEGER, big_event_rating REAL,
            event_participant INTEGER
        );
        CREATE TABLE teams (
            id TEXT PRIMARY KEY, name TEXT, country TEXT, country_code TEXT, country_zh TEXT
        );
        CREATE TABLE player_teams (
            player_id TEXT, team_id TEXT, team_name TEXT, country TEXT, country_code TEXT, country_zh TEXT,
            is_current INTEGER, periods TEXT
        );
        CREATE TABLE major_appearances (
            player_id TEXT, event_id TEXT, event TEXT, year INTEGER, placement TEXT, team TEXT, team_id TEXT,
            is_win INTEGER, is_mvp INTEGER
        );
        CREATE TABLE major_mvps (player_id TEXT, event_id TEXT, event TEXT, year INTEGER, team TEXT);
        CREATE TABLE top20 (player_id TEXT, year INTEGER, rank INTEGER, url TEXT);
        CREATE TABLE map_roles (player_id TEXT, map TEXT, ct_role TEXT, t_role TEXT);
        CREATE TABLE coaches (
            id TEXT PRIMARY KEY, nickname TEXT, real_name TEXT, country TEXT, country_code TEXT, country_zh TEXT,
            status TEXT, status_zh TEXT, age INTEGER, photo TEXT, photo_local TEXT, current_team_id TEXT,
            current_team_name TEXT, current_team_country TEXT, current_team_country_code TEXT,
            current_team_country_zh TEXT, major_count INTEGER, major_appearances_count INTEGER,
            teams_coached_count INTEGER, player_profile_id TEXT, player_profile_url TEXT, hltv_url TEXT, fetched_at TEXT
        );
        CREATE TABLE coach_teams (
            coach_id TEXT, team_id TEXT, team_name TEXT, country TEXT, country_code TEXT, country_zh TEXT,
            is_current INTEGER, periods TEXT
        );
        CREATE TABLE coach_major_appearances (
            coach_id TEXT, event_id TEXT, event TEXT, year INTEGER, placement TEXT, team TEXT, team_id TEXT, is_win INTEGER
        );
        CREATE INDEX idx_players_country ON players(country_code);
        CREATE INDEX idx_players_team ON players(current_team_id);
        CREATE INDEX idx_players_hof ON players(hall_of_fame);
        CREATE INDEX idx_players_event_participant ON players(event_participant);
        CREATE INDEX idx_player_teams_player ON player_teams(player_id);
        CREATE INDEX idx_top20_player ON top20(player_id);
        CREATE INDEX idx_major_player ON major_appearances(player_id);
        CREATE INDEX idx_coaches_country ON coaches(country_code);
        CREATE INDEX idx_coach_teams_coach ON coach_teams(coach_id);
    """)
    conn.execute("INSERT INTO meta(key, value) VALUES (?, ?)", ("generated_at", generated_at))
    conn.execute("INSERT INTO meta(key, value) VALUES (?, ?)", ("role_last_update", role_last_update))
    conn.execute("INSERT INTO meta(key, value) VALUES (?, ?)", ("snapshot", json.dumps(meta, ensure_ascii=False)))

    def team_key(team):
        return team.get("id") or (str(team.get("name") or "unknown") + "|" + str(team.get("country") or ""))

    for team in team_ids.values():
        conn.execute(
            "INSERT INTO teams(id, name, country, country_code, country_zh) VALUES (?,?,?,?,?) ON CONFLICT(id) DO NOTHING",
            (team_key(team), team.get("name"), team.get("country"), team.get("countryCode"), team.get("countryZh")),
        )
    for p in players:
        current = p.get("currentTeam") or {}
        roles = p.get("roles")
        conn.execute("""
            INSERT INTO players VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, (
            p["id"], p["hltvId"], p["nickname"], p["realName"], p["country"], p["countryCode"], p["countryZh"],
            p["archive"], p["status"], p["statusZh"], p.get("retiredOn"), 1 if p.get("bench") else 0, p["age"],
            p["photo"], p["photoLocal"], current.get("id"), current.get("name"), current.get("country"),
            current.get("countryCode"), current.get("countryZh"), 1 if roles else 0,
            roles.get("ct") if roles else None, ROLE_ZH["ct"].get(roles.get("ct"), roles.get("ct")) if roles else None,
            roles.get("t") if roles else None, ROLE_ZH["t"].get(roles.get("t"), roles.get("t")) if roles else None,
            roles.get("overall") if roles else None, OVERALL_ZH.get(roles.get("overall"), roles.get("overall")) if roles else None,
            (1 if roles.get("igl") else 0) if roles else None, p["majorCount"], p["majorMvpCount"], p["top20Count"],
            p["bestTop20Rank"], p["majorAppearancesCount"], (p.get("coachProfile") or {}).get("id"),
            (p.get("coachProfile") or {}).get("url"), p["lastUpdate"], p["hltvUrl"], p["fetchedAt"],
            1 if p.get("hallOfFame") else 0, p.get("hallOfFameYear"), p.get("hallOfFameUrl"),
            p.get("majorEventMaps"), p.get("majorEventRating"), p.get("bigEventMaps"), p.get("bigEventRating"),
            1 if p.get("eventParticipant") else 0,
        ))
        for team in p["teams"]:
            conn.execute("""
                INSERT INTO player_teams VALUES (?,?,?,?,?,?,?,?)
            """, (
                p["id"], team_key(team), team.get("name"), team.get("country"), team.get("countryCode"),
                team.get("countryZh"), 1 if team.get("current") else 0, " | ".join(team.get("periods") or []),
            ))
        mvp_keys = {(m.get("eventId"), m.get("event")) for m in p["majorMvps"]}
        for m in p["majorAppearances"]:
            conn.execute("INSERT INTO major_appearances VALUES (?,?,?,?,?,?,?,?,?)", (
                p["id"], m.get("eventId"), m.get("event"), m.get("year"), m.get("placement"), m.get("team"),
                m.get("teamId"), 1 if str(m.get("placement", "")).lower() in {"1st", "winner"} else 0,
                1 if (m.get("eventId"), m.get("event")) in mvp_keys else 0,
            ))
        for m in p["majorMvps"]:
            conn.execute("INSERT INTO major_mvps VALUES (?,?,?,?,?)", (
                p["id"], m.get("eventId"), m.get("event"), m.get("year"), m.get("team"),
            ))
        for t in p["top20"]:
            conn.execute("INSERT INTO top20 VALUES (?,?,?,?)", (p["id"], t["year"], t["rank"], t.get("url")))
        if roles:
            for map_name, values in roles.get("mapRoles", {}).items():
                conn.execute("INSERT INTO map_roles VALUES (?,?,?,?)", (
                    p["id"], map_name, values.get("ct"), values.get("t"),
                ))

    for c in coaches:
        current = c.get("currentTeam") or {}
        pp = c.get("playerProfile") or {}
        conn.execute("""
            INSERT INTO coaches VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
        """, (
            c["id"], c["nickname"], c["realName"], c["country"], c["countryCode"], c["countryZh"],
            c["status"], c["statusZh"], c["age"], c["photo"], c["photoLocal"], current.get("id"),
            current.get("name"), current.get("country"), current.get("countryCode"), current.get("countryZh"),
            c["majorCount"], c["majorAppearancesCount"], c["teamsCoachedCount"], pp.get("id"), pp.get("url"),
            c["hltvUrl"], c["fetchedAt"],
        ))
        for team in c["teamsCoached"]:
            conn.execute("INSERT INTO coach_teams VALUES (?,?,?,?,?,?,?,?)", (
                c["id"], team_key(team), team.get("name"), team.get("country"), team.get("countryCode"),
                team.get("countryZh"), 1 if team.get("current") else 0, " | ".join(team.get("periods") or []),
            ))
        for m in c["majorAppearances"]:
            conn.execute("INSERT INTO coach_major_appearances VALUES (?,?,?,?,?,?,?,?)", (
                c["id"], m.get("eventId"), m.get("event"), m.get("year"), m.get("placement"), m.get("team"),
                m.get("teamId"), 1 if str(m.get("placement", "")).lower() in {"1st", "winner"} else 0,
            ))
    conn.commit()
    conn.close()

    print(json.dumps({
        "counts": counts,
        "roleLastUpdate": role_last_update,
        "warnings": warnings,
        "csvPlayers": str(DATA / "players.csv"),
        "csvCoaches": str(DATA / "coaches.csv"),
        "db": str(db_path),
    }, ensure_ascii=False, indent=2))
    return payload


if __name__ == "__main__":
    build()
