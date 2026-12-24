"""Python backend server for IPL Auction Game (Turso DB + Gemini AI Brain)."""
import base64
import hashlib
import hmac
import http.cookies
import json
import mimetypes
import os
import queue
import re
import secrets
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from ai_brain import evaluate_player_with_gemini
from db_turso import TursoClient

ROOT = Path(__file__).resolve().parent


def load_env():
    env_path = ROOT / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


load_env()

PORT = int(os.environ.get("PORT", "5555"))
TURSO_URL = os.environ.get("TURSO_DATABASE_URL", "")
TURSO_TOKEN = os.environ.get("TURSO_AUTH_TOKEN", "")
GEMINI_KEY = os.environ.get("GEMINI_API_KEY", "")
SESSION_SECRET = os.environ.get("SESSION_SECRET") or hashlib.sha256(
    (TURSO_TOKEN or "local-dev-secret").encode("utf-8")
).hexdigest()

db = TursoClient(TURSO_URL, TURSO_TOKEN)
try:
    if TURSO_URL and TURSO_TOKEN:
        db.init_schema()
        print("[DB] Connected to Turso & verified schema.")
except Exception as exc:
    print(f"[DB] Warning: Turso init_schema failed ({exc}); using in-memory fallback until reachable.")

room_locks_guard = threading.Lock()
room_locks = {}
room_subscribers = {}  # code -> set of queue.Queue
room_cache = {}  # code -> {"room_code", "host_id", "S", "msg", "updated_at"}
_admin_cache = {"data": None, "ts": 0.0}


def get_room_lock(code: str) -> threading.Lock:
    with room_locks_guard:
        if code not in room_locks:
            room_locks[code] = threading.Lock()
        return room_locks[code]


def get_room_cached(code: str):
    if code in room_cache:
        return room_cache[code]
    room = db.get_room(code)
    if room:
        room_cache[code] = room
    return room


def save_room_fast(code: str, host_id: str, state: dict, msg: str):
    room = {"room_code": code, "host_id": host_id, "S": state, "msg": msg, "updated_at": int(time.time())}
    room_cache[code] = room
    threading.Thread(target=db.save_room, args=(code, host_id, state, msg), daemon=True).start()
    return room


def notify_room(code: str, payload: dict):
    with room_locks_guard:
        subs = list(room_subscribers.get(code, ()))
    data_str = json.dumps(payload)
    for q in subs:
        try:
            q.put_nowait(data_str)
        except Exception:
            pass


def hash_password(user_id: str, password: str) -> str:
    return hashlib.sha256(f"{user_id}:{password}".encode("utf-8")).hexdigest()


def sign_session(user_id: str) -> str:
    sig = hmac.new(SESSION_SECRET.encode("utf-8"), user_id.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{user_id}.{sig}"


def verify_session(token: str):
    if not token or "." not in token:
        return None
    uid, sig = token.rsplit(".", 1)
    expected = hmac.new(SESSION_SECRET.encode("utf-8"), uid.encode("utf-8"), hashlib.sha256).hexdigest()
    return uid if hmac.compare_digest(sig, expected) else None


class AuctionHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        print(f"[HTTP] {self.address_string()} - {fmt % args}")

    def _send_json(self, status: int, payload: dict, cookie: str = None):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if cookie is not None:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def _read_json(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 10_000_000:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def _current_user(self):
        raw_cookie = self.headers.get("Cookie", "")
        c = http.cookies.SimpleCookie()
        c.load(raw_cookie)
        morsel = c.get("ipl_session")
        if not morsel:
            return None
        return verify_session(morsel.value)

    def do_HEAD(self):
        path = urlparse(self.path).path
        if path in ("/health", "/healthz"):
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path in ("/health", "/healthz"):
            return self._send_json(200, {"status": "ok", "service": "ipl-auction-game"})

        if path.startswith("/api/img/"):
            try:
                img_id = path[len("/api/img/"):].split("?", 1)[0].strip("/")
                if hasattr(db, "get_image"):
                    data_url = db.get_image(img_id)
                else:
                    rows = db.execute("SELECT data_url FROM ipl_images WHERE img_id = ?", [img_id])
                    data_url = rows[0]["data_url"] if rows else None
                if not data_url or "," not in data_url:
                    self.send_error(404, "Image not found")
                    return
                header, b64 = data_url.split(",", 1)
                ctype = header[5:].split(";", 1)[0] if (header.startswith("data:") and ";" in header) else "image/webp"
                b64_clean = b64.strip()
                b64_clean += "=" * (-len(b64_clean) % 4)
                raw = base64.b64decode(b64_clean)
                self.send_response(200)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "public, max-age=31536000")
                self.end_headers()
                self.wfile.write(raw)
            except Exception as exc:
                self.send_error(500, f"Image error: {exc}")
            return

        if path == "/api/me":
            uid = self._current_user()
            if not uid:
                return self._send_json(200, {"user": None})
            prof = db.get_user(uid)
            if not prof:
                return self._send_json(200, {"user": None})
            return self._send_json(200, {
                "user": {
                    "id": prof["user_id"],
                    "name": prof["name"],
                    "email": prof.get("email", ""),
                    "age": prof["age"],
                }
            })

        if path == "/api/game":
            uid = self._current_user()
            if not uid:
                return self._send_json(401, {"error": "Not authenticated"})
            return self._send_json(200, {"state": db.get_game(uid)})

        if path == "/api/room":
            qs = parse_qs(parsed.query)
            code = (qs.get("code") or [""])[0].strip().upper()
            if not code:
                return self._send_json(400, {"error": "Missing room code"})
            with get_room_lock(code):
                room = get_room_cached(code)
            if not room:
                return self._send_json(404, {"error": "Room not found"})
            client_v = (qs.get("v") or [None])[0]
            if client_v is not None and str(room["S"].get("v", 0)) == str(client_v):
                return self._send_json(200, {"unchanged": True, "v": room["S"].get("v", 0)})
            return self._send_json(200, {"room": room})

        if path == "/api/room/stream":
            qs = parse_qs(parsed.query)
            code = (qs.get("code") or [""])[0].strip().upper()
            if not code:
                return self._send_json(400, {"error": "Missing room code"})
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream")
            self.send_header("Cache-Control", "no-cache")
            self.send_header("Connection", "keep-alive")
            self.end_headers()
            q = queue.Queue(maxsize=32)
            with room_locks_guard:
                room_subscribers.setdefault(code, set()).add(q)
            try:
                with get_room_lock(code):
                    room = get_room_cached(code)
                if room:
                    self.wfile.write(f"data: {json.dumps({'S': room['S'], 'msg': room['msg']})}\n\n".encode("utf-8"))
                    self.wfile.flush()
                while True:
                    try:
                        msg_str = q.get(timeout=15)
                        self.wfile.write(f"data: {msg_str}\n\n".encode("utf-8"))
                        self.wfile.flush()
                    except queue.Empty:
                        self.wfile.write(b": keepalive\n\n")
                        self.wfile.flush()
            except Exception:
                pass
            finally:
                with room_locks_guard:
                    room_subscribers.get(code, set()).discard(q)
            return

        if path == "/api/admin/data":
            now = time.time()
            if _admin_cache["data"] is not None and (now - _admin_cache["ts"]) < 1.0:
                return self._send_json(200, _admin_cache["data"])
            cfg = db.get_all_admin_config()
            baskets_cfg = cfg.get("baskets") or {"baskets": {}, "sequence": []}
            payload = {
                "players": cfg.get("players"),
                "baskets": baskets_cfg.get("baskets", {}),
                "sequence": baskets_cfg.get("sequence", []),
                "logos": cfg.get("logos") or {},
                "policy": cfg.get("policy") or "",
            }
            _admin_cache["data"] = payload
            _admin_cache["ts"] = now
            return self._send_json(200, payload)

        return self._serve_static(path)

    def do_POST(self):
        path = urlparse(self.path).path
        try:
            body = self._read_json()
        except Exception:
            return self._send_json(400, {"error": "Invalid JSON body"})

        if path == "/api/register":
            name = str(body.get("name", "")).strip()
            email = str(body.get("email", "")).strip()
            uid = str(body.get("userId", "")).strip()
            pw = str(body.get("password", ""))
            age = body.get("age")
            privacy = bool(body.get("privacyAccepted"))

            if len(name) < 2:
                return self._send_json(400, {"error": "Please enter your full name (2+ characters)."})
            if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
                return self._send_json(400, {"error": "Please enter a valid Email ID."})
            if len(uid) < 3 or any(ch.isspace() for ch in uid):
                return self._send_json(400, {"error": "User ID must be 3+ characters with no spaces."})
            if len(pw) < 6:
                return self._send_json(400, {"error": "Password must be at least 6 characters."})
            try:
                age_int = int(age)
            except Exception:
                return self._send_json(400, {"error": "Please enter a valid age (10–120)."})
            if age_int < 10 or age_int > 120:
                return self._send_json(400, {"error": "Please enter a valid age (10–120)."})
            if not privacy:
                return self._send_json(400, {"error": "You must agree to the Privacy Policy checkbox."})

            if db.get_user(uid):
                return self._send_json(409, {"error": "That User ID is already taken."})

            try:
                db.create_user(uid, name, email, hash_password(uid, pw), age_int)
            except ValueError as ve:
                return self._send_json(409, {"error": str(ve)})
            except Exception as exc:
                return self._send_json(500, {"error": f"Database error: {exc}"})

            cookie = f"ipl_session={sign_session(uid)}; Path=/; HttpOnly; SameSite=Lax"
            return self._send_json(200, {"user": {"id": uid, "name": name, "email": email, "age": age_int}}, cookie=cookie)

        if path == "/api/login":
            uid = str(body.get("userId", "")).strip()
            pw = str(body.get("password", ""))
            if len(uid) < 3 or len(pw) < 6:
                return self._send_json(400, {"error": "User ID must be 3+ characters and password 6+ characters."})
            prof = db.get_user(uid)
            if not prof or prof["password_hash"] != hash_password(uid, pw):
                return self._send_json(401, {"error": "Invalid User ID or password."})
            cookie = f"ipl_session={sign_session(uid)}; Path=/; HttpOnly; SameSite=Lax"
            return self._send_json(200, {
                "user": {"id": prof["user_id"], "name": prof["name"], "email": prof.get("email", ""), "age": prof["age"]}
            }, cookie=cookie)

        if path == "/api/logout":
            cookie = "ipl_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax"
            return self._send_json(200, {"ok": True}, cookie=cookie)

        if path == "/api/game":
            uid = self._current_user()
            if not uid:
                return self._send_json(401, {"error": "Not authenticated"})
            db.save_game(uid, body.get("state"))
            return self._send_json(200, {"ok": True})

        if path == "/api/room":
            uid = self._current_user()
            if not uid:
                return self._send_json(401, {"error": "Not authenticated"})
            code = str(body.get("roomCode", "")).strip().upper()
            state = body.get("state")
            msg = str(body.get("msg", ""))
            expected_v = body.get("expectedVersion")
            if not code or not state:
                return self._send_json(400, {"error": "Missing roomCode or state"})
            with get_room_lock(code):
                existing = get_room_cached(code)
                if existing and existing.get("S") and expected_v is not None:
                    cur_v = existing["S"].get("v", 0)
                    if expected_v < cur_v:
                        return self._send_json(409, {
                            "error": "Stale room state",
                            "S": existing["S"],
                            "msg": existing.get("msg", ""),
                        })
                state["v"] = (existing["S"].get("v", 0) if existing and existing.get("S") else 0) + 1
                save_room_fast(code, uid, state, msg)
                notify_room(code, {"S": state, "msg": msg})
            return self._send_json(200, {"ok": True, "v": state["v"]})

        if path == "/api/room/join":
            uid = self._current_user()
            if not uid:
                return self._send_json(401, {"error": "Please sign in first to join a Friends Room."})
            code = str(body.get("roomCode", "")).strip().upper()
            team_idx = body.get("teamIdx")
            if not code or team_idx is None:
                return self._send_json(400, {"error": "Missing roomCode or teamIdx"})
            prof = db.get_user(uid)
            player_name = prof["name"] if prof else uid
            with get_room_lock(code):
                room = get_room_cached(code)
                if not room or not room.get("S"):
                    return self._send_json(404, {"error": "Room not found"})
                state = room["S"]
                humans = state.setdefault("humans", [])
                existing = next((h for h in humans if h.get("userId") == uid), None)
                if existing:
                    if existing["teamIdx"] == team_idx:
                        return self._send_json(200, {"S": state, "msg": room.get("msg", ""), "teamIdx": team_idx})
                    return self._send_json(409, {"error": "You already joined a franchise in this room (1 user = 1 franchise)."})
                if len(humans) >= state.get("maxHumans", 10):
                    return self._send_json(409, {"error": "All human slots in this room are already full."})
                if any(h["teamIdx"] == team_idx for h in humans):
                    return self._send_json(409, {"error": "That franchise was just claimed by another friend. Pick another."})
                humans.append({"teamIdx": team_idx, "name": player_name, "userId": uid})
                state["v"] = state.get("v", 0) + 1
                join_msg = f"{player_name} joined as {state['teams'][team_idx]['n']}!"
                save_room_fast(code, room.get("host_id", ""), state, join_msg)
                notify_room(code, {"S": state, "msg": join_msg})
                return self._send_json(200, {"S": state, "msg": join_msg, "teamIdx": team_idx})

        if path == "/api/room/chat":
            uid = self._current_user()
            if not uid:
                return self._send_json(401, {"error": "Not authenticated"})
            code = str(body.get("roomCode", "")).strip().upper()
            text = str(body.get("text", "")).strip()
            if not code or not text:
                return self._send_json(400, {"error": "Missing roomCode or message"})
            prof = db.get_user(uid)
            sender_name = prof["name"] if prof else uid
            with get_room_lock(code):
                room = get_room_cached(code)
                if not room or not room.get("S"):
                    return self._send_json(404, {"error": "Room not found"})
                state = room["S"]
                chat = state.setdefault("chat", [])
                chat.append({"userId": uid, "name": sender_name, "text": text[:240], "ts": int(time.time())})
                if len(chat) > 60:
                    state["chat"] = chat[-60:]
                state["v"] = state.get("v", 0) + 1
                save_room_fast(code, room.get("host_id", ""), state, room.get("msg", ""))
                notify_room(code, {"S": state, "msg": room.get("msg", "")})
                return self._send_json(200, {"S": state})

        if path == "/api/room/bid":
            uid = self._current_user()
            if not uid:
                return self._send_json(401, {"error": "Not authenticated"})
            code = str(body.get("roomCode", "")).strip().upper()
            team_idx = body.get("teamIdx")
            expected_lot = body.get("expectedLot")
            expected_bid = body.get("expectedBid")
            next_amount = body.get("nextAmount")
            bid_label = str(body.get("label", ""))
            is_ai = bool(body.get("isAi"))
            if not code or team_idx is None:
                return self._send_json(400, {"error": "Missing roomCode or teamIdx"})
            with get_room_lock(code):
                room = get_room_cached(code)
                if not room or not room.get("S"):
                    return self._send_json(404, {"error": "Room not found"})
                state = room["S"]
                humans = state.get("humans", [])
                if is_ai:
                    if uid != state.get("host") or any(h["teamIdx"] == team_idx for h in humans):
                        return self._send_json(403, {"error": "Unauthorized AI bid"})
                else:
                    if not any(h["teamIdx"] == team_idx and h.get("userId") == uid for h in humans):
                        return self._send_json(403, {"error": "You can only bid for your own claimed franchise."})
                if state.get("cur") != expected_lot or state.get("bid", 0) != expected_bid:
                    return self._send_json(409, {
                        "error": "Outbid! Another player just placed that bid.",
                        "S": state,
                        "msg": room.get("msg", ""),
                    })
                if state.get("bidder") == team_idx:
                    return self._send_json(409, {
                        "error": "You are already the highest bidder.",
                        "S": state,
                        "msg": room.get("msg", ""),
                    })
                # Enforce max 8 overseas (non-Indian) players per team
                is_os_lot = bool(body.get("isOverseas"))
                if is_os_lot:
                    players_cfg = db.get_admin_config("players") or []
                    os_ids = {p.get("id") for p in players_cfg if str(p.get("c", "")).strip().lower() != "india"}
                    team_squad = state.get("teams", [])[team_idx].get("squad", [])
                    os_count = sum(1 for item in team_squad if item.get("id") in os_ids)
                    if os_count >= 8:
                        return self._send_json(400, {
                            "error": "Overseas limit reached (max 8 non-Indian players per team).",
                            "S": state,
                            "msg": room.get("msg", ""),
                        })
                state["bid"] = next_amount
                state["bidder"] = team_idx
                state["t"] = 5
                state["paused"] = False
                state["v"] = state.get("v", 0) + 1
                state.setdefault("log", []).insert(0, f"{bid_label} bids ₹{next_amount} L" if next_amount < 100 else f"{bid_label} bids ₹{next_amount / 100:.2f} Cr")
                save_room_fast(code, room.get("host_id", ""), state, room.get("msg", ""))
                notify_room(code, {"S": state, "msg": room.get("msg", "")})
                return self._send_json(200, {"S": state, "msg": room.get("msg", "")})

        if path == "/api/ai/evaluate":
            player = body.get("player") or {}
            teams = body.get("teams") or []
            if not player or not teams:
                return self._send_json(400, {"error": "Missing player or teams"})
            result = evaluate_player_with_gemini(GEMINI_KEY, player, teams)
            return self._send_json(200, result)

        if path == "/api/admin/players":
            players = body.get("players")
            if not isinstance(players, list):
                return self._send_json(400, {"error": "players must be a list"})
            db.set_admin_config("players", players)
            return self._send_json(200, {"ok": True, "count": len(players)})

        if path == "/api/admin/baskets":
            baskets = body.get("baskets") or {}
            sequence = body.get("sequence") or []
            db.set_admin_config("baskets", {"baskets": baskets, "sequence": sequence})
            return self._send_json(200, {"ok": True})

        if path == "/api/admin/upload":
            data_url = str(body.get("dataUrl", ""))
            filename = str(body.get("filename", "player.png"))
            if not data_url.startswith("data:image/") or "," not in data_url:
                return self._send_json(400, {"error": "Invalid image data"})
            header, b64 = data_url.split(",", 1)
            ext = "png"
            if "jpeg" in header or "jpg" in header:
                ext = "jpg"
            elif "webp" in header:
                ext = "webp"
            safe_stem = re.sub(r"[^a-zA-Z0-9_-]", "_", Path(filename).stem)[:32] or "player"
            out_dir = ROOT / "assets" / "players"
            out_dir.mkdir(parents=True, exist_ok=True)
            out_name = f"{safe_stem}_{int(time.time() * 1000)}.{ext}"
            (out_dir / out_name).write_bytes(base64.b64decode(b64))
            return self._send_json(200, {"url": f"/assets/players/{out_name}"})

        return self._send_json(404, {"error": "Unknown API route"})

    def do_DELETE(self):
        if urlparse(self.path).path == "/api/game":
            uid = self._current_user()
            if not uid:
                return self._send_json(401, {"error": "Not authenticated"})
            db.save_game(uid, None)
            return self._send_json(200, {"ok": True})
        return self._send_json(404, {"error": "Unknown API route"})

    def _serve_static(self, path: str):
        if path in ("/", ""):
            rel = "index.html"
        else:
            rel = path.lstrip("/")
        # Admin panel is on the 2nd server; block admin/, dotfiles, and *.py here
        if rel.startswith(".") or rel.startswith("admin") or rel.endswith(".py") or "__pycache__" in rel or ".." in rel:
            self.send_error(403, "Forbidden")
            return
        target = (ROOT / rel).resolve()
        if not str(target).startswith(str(ROOT)) or not target.is_file():
            self.send_error(404, "Not Found")
            return
        ctype, _ = mimetypes.guess_type(str(target))
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", ctype or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    host = os.environ.get("HOST", "0.0.0.0")
    srv = ThreadingHTTPServer((host, PORT), AuctionHandler)
    print(f"[Server] IPL Auction Python backend running at http://{host}:{PORT}")
    srv.serve_forever()
