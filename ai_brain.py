"""Gemini-powered AI Bidding Brain for IPL Auction Game."""
import json
import random
import urllib.error
import urllib.request


def fallback_valuations(player: dict, teams: list):
    """Fast deterministic valuation fallback (amounts in lakh)."""
    need_map = {"BAT": 7, "WK": 3, "AR": 5, "BOWL": 8}
    role = player.get("role", "BAT")
    rating = float(player.get("r", 70))
    base = float(player.get("base", 30))
    vals = []
    for t in teams:
        same = t.get("same_role_count", 0)
        squad_len = t.get("squad_len", 0)
        purse_left = float(t.get("purse_left", 12000))
        need = need_map.get(role, 5)
        v = (30 + (max(0.0, rating - 55.0) / 40.0) ** 3 * 2000.0) * (1.15 if same < need else 0.55) * (0.75 + random.random() * 0.6)
        if squad_len < 15:
            v = max(v, base)
        vals.append(round(min(v, purse_left * 0.3)))
    note = f"{player.get('n')} ({role}, Rating {int(rating)}) — valued on role demand & performance."
    return {"valuations": vals, "scoutingNote": note, "source": "fallback"}


def evaluate_player_with_gemini(api_key: str, player: dict, teams: list):
    """Ask Google Gemini to analyze player name & performance and set max bid per team."""
    if not api_key:
        return fallback_valuations(player, teams)

    prompt = (
        "You are the AI Auction Brain for an IPL Cricket Mega Auction (currency in INR Lakhs, 100 Lakh = 1 Crore).\n"
        f"Player on the block: {player.get('n')} | Role: {player.get('role')} | Country: {player.get('c')} | "
        f"Base Price: {player.get('base')} L | Rating: {player.get('r')}/100 | "
        f"Stats: {player.get('m')} matches, {player.get('runs')} runs, SR {player.get('sr')}, {player.get('wk')} wickets.\n\n"
        "Teams (index 0..9) with remaining purse (Lakh), squad size (max 25, min 15), overseas count (max 8), and current count of this player's role:\n"
        + "\n".join(
            f"- Team {i} ({t['name']}): purse={t['purse_left']}L, squad={t['squad_len']}/25, os={t['os_len']}/8, sameRole={t['same_role_count']}, isHuman={t['is_human']}"
            for i, t in enumerate(teams)
        )
        + "\n\nAnalyze the player's real-world reputation, stats, and each team's needs/purse. "
        "Return ONLY valid JSON with keys:\n"
        '{"valuations": [int_0, ..., int_9], "scoutingNote": "concise 1-sentence scouting report"}\n'
        "Each valuation is the max bid in Lakhs (0 if team shouldn't bid, or capped at 35% of their purse_left)."
    )

    body = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.4, "responseMimeType": "application/json"},
    }).encode("utf-8")

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        parsed = json.loads(text)
        vals = parsed.get("valuations")
        if isinstance(vals, list) and len(vals) == len(teams):
            clamped = [max(0, min(int(v), int(teams[i]["purse_left"] * 0.4))) for i, v in enumerate(vals)]
            return {
                "valuations": clamped,
                "scoutingNote": str(parsed.get("scoutingNote") or f"Gemini AI evaluated {player.get('n')}."),
                "source": "gemini",
            }
    except Exception:
        pass

    return fallback_valuations(player, teams)
