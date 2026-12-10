"""Todo and note tools that work through the desktop bridge: Microsoft To Do via classic Outlook's
task folders, and the OneNote desktop app. They replace the local tools while the pet shell reports
that the bridge can reach those apps.
"""
from __future__ import annotations

from datetime import datetime, timedelta
from typing import Any

from claude_agent_sdk import tool

from . import config, db, hub, prefs
from .ms_tools import NOTE_BODY, WHEN, _err, _ok, _ref, _resolve


def _guard(fn):
    async def wrapped(args: dict[str, Any]) -> dict[str, Any]:
        try:
            return await fn(args)
        except hub.HostError as e:
            return _err(str(e))
    return wrapped


def _local_iso(epoch: int) -> str:
    return datetime.fromtimestamp(epoch, config.TZ).strftime("%Y-%m-%dT%H:%M:%S")


def task_time(task: dict) -> int | None:
    """Epoch of a task's reminder time, if it has one."""
    return db.parse_when(task["reminder"]) if task.get("reminder") else None


def _fmt_due(task: dict) -> str:
    if task.get("reminder"):
        return db.fmt(db.parse_when(task["reminder"]))
    return datetime.fromisoformat(task["due"]).strftime("%a %d %b %Y") if task.get("due") else "no date"


def _due_arg(args: dict[str, Any], out: dict[str, Any]) -> str | None:
    """Copy a 'due' argument into the bridge request; returns an error message if it cannot be read."""
    if "due" not in args:
        return None
    if not args["due"]:
        out["due"] = ""
        return None
    try:
        out["due"] = _local_iso(db.parse_when(args["due"]))
    except ValueError:
        return f"Could not read the due time {args['due']!r}. Use {WHEN}."
    return None


# --- Microsoft To Do, through Outlook's task folders ----------------------------

@tool(
    "add_todo",
    "Add a task to the user's Microsoft To Do. Goes to the default Tasks list unless a list name is given.",
    {
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "details": {"type": "string"},
            "due": {"type": "string", "description": "Optional. " + WHEN + ". The user is also reminded at this time."},
            "priority": {"type": "string", "enum": ["low", "normal", "high"]},
            "list": {"type": "string", "description": "Optional name of an existing list"},
        },
        "required": ["title"],
    },
)
@_guard
async def add_todo(args: dict[str, Any]) -> dict[str, Any]:
    req = {k: args[k] for k in ("title", "details", "priority", "list") if args.get(k)}
    if problem := _due_arg(args, req):
        return _err(problem)
    task = await hub.host_call("task_add", req)
    return _ok(f"Added to the {task['list']} list as #{_ref('t', task['id'])}"
               + (f", due {_fmt_due(task)}." if task.get("due") else "."))


@tool("list_todos", "List the open tasks in the user's Microsoft To Do, across all lists.", {"type": "object", "properties": {}})
@_guard
async def list_todos(args: dict[str, Any]) -> dict[str, Any]:
    tasks = await hub.host_call("tasks_list", {})
    if not tasks:
        return _ok("Microsoft To Do has no open tasks.")
    return _ok("\n".join(
        f"#{_ref('t', t['id'])} {t['title']} (list {t['list']}, priority {t['priority']}, due {_fmt_due(t)})"
        + (f" - {t['details']}" if t.get("details") else "") for t in tasks
    ))


@tool(
    "update_todo",
    "Change a Microsoft To Do task: mark it done or not done, rename it, or change its due time, priority or details. "
    "The id is a reference such as t3 from list_todos.",
    {
        "type": "object",
        "properties": {
            "id": {"type": "string"},
            "done": {"type": "boolean"},
            "title": {"type": "string"},
            "details": {"type": "string"},
            "due": {"type": "string", "description": WHEN + ', or "" to clear'},
            "priority": {"type": "string", "enum": ["low", "normal", "high"]},
        },
        "required": ["id"],
    },
)
@_guard
async def update_todo(args: dict[str, Any]) -> dict[str, Any]:
    ids = _resolve(args["id"], "t")
    if not ids:
        return _err("Unknown task reference. Call list_todos first.")
    req = {k: args[k] for k in ("done", "title", "details", "priority") if k in args}
    if problem := _due_arg(args, req):
        return _err(problem)
    if not req:
        return _err("Nothing to change.")
    await hub.host_call("task_update", {"id": ids[-1], **req})
    return _ok("Updated.")


@tool("delete_todo", "Delete a Microsoft To Do task. Ask the user to confirm first.", {"id": str})
@_guard
async def delete_todo(args: dict[str, Any]) -> dict[str, Any]:
    ids = _resolve(args["id"], "t")
    if not ids:
        return _err("Unknown task reference. Call list_todos first.")
    await hub.host_call("task_delete", {"id": ids[-1]})
    return _ok("Deleted.")


# --- OneNote desktop app ------------------------------------------------------------



@tool(
    "save_note",
    "Create a new page in the user's OneNote. It goes to the Quick Notes section unless a section name is given "
    "(see list_note_sections).",
    {
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "body": {"type": "string", "description": NOTE_BODY},
            "section": {"type": "string", "description": "Optional name of an existing section, e.g. 'Meetings'"},
        },
        "required": ["title", "body"],
    },
)
@_guard
async def save_note(args: dict[str, Any]) -> dict[str, Any]:
    req = {"title": args["title"], "body": args["body"]}
    if args.get("section"):
        req["section"] = args["section"]
    page = await hub.host_call("note_create", req)
    return _ok(f"OneNote page created in section {page.get('section', 'Quick Notes')} as #{_ref('n', page['id'])}.")


@tool("list_note_sections", "List the user's OneNote notebooks and their sections.", {"type": "object", "properties": {}})
@_guard
async def list_note_sections(args: dict[str, Any]) -> dict[str, Any]:
    sections = await hub.host_call("note_sections", {})
    if not sections:
        return _ok("OneNote has no open notebooks.")
    return _ok("\n".join(f"{s['notebook']} / {s['section']} ({s['pages']} pages)" for s in sections))


@tool(
    "search_notes",
    "Find OneNote pages by words in the title or the page text. An empty query lists the most recently changed pages.",
    {"type": "object", "properties": {"query": {"type": "string"}}},
)
@_guard
async def search_notes(args: dict[str, Any]) -> dict[str, Any]:
    pages = await hub.host_call("notes_search", {"query": args.get("query", "")})
    if not pages:
        return _ok("No matching OneNote pages.")
    return _ok("\n".join(
        f"#{_ref('n', p['id'])} {p.get('title') or 'Untitled'} (section {p.get('section', '?')}, changed {p.get('changed', '')[:10]})"
        for p in pages
    ))


@tool("read_note", "Read a OneNote page as plain text. The id is a reference such as n2 from search_notes.", {"id": str})
@_guard
async def read_note(args: dict[str, Any]) -> dict[str, Any]:
    ids = _resolve(args["id"], "n")
    if not ids:
        return _err("Unknown note reference. Call search_notes first.")
    content = await hub.host_call("note_read", {"id": ids[-1]})
    return _ok((content[:6000] + ("\n[truncated]" if len(content) > 6000 else "")) or "The page is empty.")


@tool(
    "update_note",
    "Add text to a OneNote page, in the page's existing block of text. With 'under', it goes at the end of the "
    "part under that heading (the heading is added first if the page does not have it). Existing text is never "
    "changed or removed.",
    {"type": "object", "properties": {
        "id": {"type": "string"},
        "body": {"type": "string", "description": NOTE_BODY},
        "under": {"type": "string", "description": "Optional: the text of a heading on the page, e.g. a task's title"},
    }, "required": ["id", "body"]},
)
@_guard
async def update_note(args: dict[str, Any]) -> dict[str, Any]:
    ids = _resolve(args["id"], "n")
    if not ids:
        return _err("Unknown note reference. Call search_notes first.")
    req = {"id": ids[-1], "body": args["body"]}
    if (args.get("under") or "").strip():
        req["under"] = args["under"].strip()
    result = await hub.host_call("note_append", req)
    if "under" in req:
        found = isinstance(result, dict) and result.get("under_found")
        return _ok(f"Added under the heading {req['under']!r}." if found
                   else f"The page had no heading {req['under']!r}, so it was added at the end with your text under it.")
    return _ok("Added to the page.")


@tool("delete_note", "Delete a OneNote page (it goes to the notebook's recycle bin). Ask the user to confirm first.", {"id": str})
@_guard
async def delete_note(args: dict[str, Any]) -> dict[str, Any]:
    ids = _resolve(args["id"], "n")
    if not ids:
        return _err("Unknown note reference. Call search_notes first.")
    await hub.host_call("note_delete", {"id": ids[-1]})
    return _ok("Deleted.")


# --- Outlook calendar ------------------------------------------------------------------

def _clock(iso: str) -> str:
    return datetime.fromisoformat(iso).strftime("%a %d %b %H:%M")


def describe_event(e: dict) -> str:
    when = f"{datetime.fromisoformat(e['start']).strftime('%a %d %b')} all day" if e.get("all_day") \
        else f"{_clock(e['start'])} to {datetime.fromisoformat(e['end']).strftime('%H:%M')}"
    extra = "".join(f", {label} {e[key]}" for key, label in (("location", "at"), ("organizer", "organised by")) if e.get(key))
    kind = "meeting" if e.get("is_meeting") else "appointment"
    return f"{when}: {e['title']} ({kind}{extra}, shown as {e.get('busy', 'busy')})"


@tool(
    "list_events",
    "List events on the user's Outlook calendar between two local date-times, earliest first (recurring events included).",
    {
        "type": "object",
        "properties": {
            "start": {"type": "string", "description": WHEN},
            "end": {"type": "string", "description": WHEN},
        },
        "required": ["start", "end"],
    },
)
@_guard
async def list_events(args: dict[str, Any]) -> dict[str, Any]:
    try:
        start, end = db.parse_when(args["start"]), db.parse_when(args["end"])
    except ValueError:
        return _err(f"Could not read those times. Use {WHEN}.")
    if end <= start:
        return _err("The end must be after the start.")
    events = await hub.host_call("calendar_list", {"start": _local_iso(start), "end": _local_iso(end)})
    if not events:
        return _ok("Nothing on the calendar in that period.")
    return _ok("\n".join(describe_event(e) for e in events))


@tool(
    "add_event",
    "Put a personal appointment on the user's Outlook calendar, for example a focus block. It has no attendees and "
    "sends no invitations; to meet with other people use open_meeting_invite instead. Say back the title and time when done.",
    {
        "type": "object",
        "properties": {
            "title": {"type": "string"},
            "start": {"type": "string", "description": WHEN},
            "end": {"type": "string", "description": "Optional. " + WHEN + ". Defaults to 30 minutes after the start."},
            "location": {"type": "string"},
            "details": {"type": "string"},
        },
        "required": ["title", "start"],
    },
)
@_guard
async def add_event(args: dict[str, Any]) -> dict[str, Any]:
    try:
        start = db.parse_when(args["start"])
        end = db.parse_when(args["end"]) if args.get("end") else start + 1800
    except ValueError:
        return _err(f"Could not read those times. Use {WHEN}.")
    if end <= start:
        return _err("The end must be after the start.")
    req = {"title": args["title"], "start": _local_iso(start), "end": _local_iso(end)}
    req |= {k: args[k] for k in ("location", "details") if args.get(k)}
    event = await hub.host_call("calendar_add", req)
    return _ok("Added to the calendar: " + describe_event(event))


def _window(args: dict[str, Any], need: bool) -> tuple[dict[str, str], str | None]:
    """Local start/end for the bridge (end defaults to 30 minutes on); an error message if they cannot be read."""
    if not args.get("start"):
        return {}, ("Give the start time." if need else None)
    try:
        start = db.parse_when(args["start"])
        end = db.parse_when(args["end"]) if args.get("end") else start + 1800
    except ValueError:
        return {}, f"Could not read those times. Use {WHEN}."
    if end <= start:
        return {}, "The end must be after the start."
    return {"start": _local_iso(start), "end": _local_iso(end)}, None


@tool(
    "find_room",
    "Look up meeting rooms in the user's Outlook room list, optionally by part of the name, and (when a time is given) "
    "whether each one is free then. open_meeting_invite already picks a free room itself; use this when the user asks "
    "which rooms are free or wants to choose one.",
    {
        "type": "object",
        "properties": {
            "name": {"type": "string", "description": "Optional. Part of the room's name, e.g. 'Everest' or '4F'."},
            "start": {"type": "string", "description": "Optional. " + WHEN},
            "end": {"type": "string", "description": "Optional. " + WHEN + ". Defaults to 30 minutes after the start."},
        },
    },
)
@_guard
async def find_room(args: dict[str, Any]) -> dict[str, Any]:
    req, error = _window(args, need=False)
    if error:
        return _err(error)
    if args.get("name"):
        req["query"] = args["name"]
    rooms = await hub.host_call("calendar_rooms", req)
    if not rooms:
        return _ok("No rooms match that name.")
    def line(r: dict) -> str:
        state = "" if "free" not in r else f": {r['free']}" if r["free"] else ": availability unknown"
        return f"{r['name']} <{r['email']}>{state}"
    free = [r for r in rooms if r.get("free") == "free"]
    head = f"{len(free)} of {len(rooms)} free then.\n" if req.get("start") else ""
    return _ok(head + "\n".join(line(r) for r in rooms))


@tool(
    "find_people",
    "Look up a person or group in the user's Outlook address book by name (part of a name works, e.g. 'priya' or "
    "'priya r'). Use it whenever the user names someone to meet, before find_free_time or open_meeting_invite. With "
    "one clear match, ask 'Do you mean <name>, <title>?'; with several, read out the top few with their titles and "
    "ask which one. Wait for the answer, then use that person's email in the next calls.",
    {
        "type": "object",
        "properties": {"name": {"type": "string", "description": "The name as the user said it."}},
        "required": ["name"],
    },
)
@_guard
async def find_people(args: dict[str, Any]) -> dict[str, Any]:
    if not str(args.get("name") or "").strip():
        return _err("Give a name to look for.")
    out = await hub.host_call("people_find", {"query": args["name"]})
    matches = out.get("matches") or []
    if not matches:
        return _ok(f"Nobody called {args['name']!r} in the address book. Ask the user for the full name or email.")
    def line(m: dict) -> str:
        about = ", ".join(x for x in (m.get("title"), m.get("department")) if x)
        return f"{m['name']} <{m['email']}> ({m['kind']}{', ' + about if about else ''})"
    more = f"\n...and {out['total'] - len(matches)} more; ask for a fuller name if none of these fit." if out["total"] > len(matches) else ""
    return _ok(f"{out['total']} match{'es' if out['total'] != 1 else ''}:\n" + "\n".join(line(m) for m in matches) + more
               + "\nConfirm with the user which one they mean before going on.")


FREE_CODES = {"0", "4"}   # free, or working elsewhere


def free_slots(people: list[dict], day0: datetime, now: datetime, minutes: int, days: int, limit: int = 6) -> list[datetime]:
    """Start times (on the half hour, within work hours on weekdays, after now) when everyone with free/busy data
    is free for the whole meeting; at most two a day so the choice spans days."""
    need = max(1, -(-minutes // 30))
    start_t, end_t = prefs.clock("work_start"), prefs.clock("work_end")
    found: list[datetime] = []
    for d in range(days):
        date = (day0 + timedelta(days=d)).date()
        if date.weekday() >= 5:
            continue
        per_day = 0
        for i in range(48 * d, 48 * (d + 1) - need + 1):
            at = day0 + timedelta(minutes=30 * i)
            if at < now or at.time() < start_t or (at + timedelta(minutes=minutes)).time() > end_t \
                    or (at + timedelta(minutes=minutes)).date() != date:
                continue
            if all(p["freebusy"][i:i + need].strip() and set(p["freebusy"][i:i + need]) <= FREE_CODES for p in people):
                found.append(at)
                per_day += 1
                if per_day == 2 or len(found) == limit:
                    break
        if len(found) == limit:
            break
    return found


@tool(
    "find_free_time",
    "Find times when the user and the given people are all free (from their Outlook free/busy), within work hours on "
    "weekdays. Use it when the user asks to meet someone without a fixed time, or asks when someone is free. Offer the "
    "times found, and once the user picks one, book it with open_meeting_invite.",
    {
        "type": "object",
        "properties": {
            "people": {"type": "array", "items": {"type": "string"}, "description": "Names or emails (groups work too)."},
            "minutes": {"type": "integer", "description": "Optional. Meeting length; default 30."},
            "from": {"type": "string", "description": "Optional. Earliest time to look from; default now. " + WHEN},
            "days": {"type": "integer", "description": "Optional. How many days to look ahead; default 5, at most 14."},
        },
        "required": ["people"],
    },
)
@_guard
async def find_free_time(args: dict[str, Any]) -> dict[str, Any]:
    people = [p for p in (args.get("people") or []) if str(p).strip()]
    if not people:
        return _err("Say whose free time to look for.")
    minutes = min(max(int(args.get("minutes") or 30), 15), 480)
    days = min(max(int(args.get("days") or 5), 1), 14)
    now = datetime.now(config.TZ).replace(tzinfo=None)
    try:
        start = datetime.fromtimestamp(db.parse_when(args["from"]), config.TZ).replace(tzinfo=None) if args.get("from") else now
    except ValueError:
        return _err(f"Could not read that time. Use {WHEN}.")
    out = await hub.host_call("calendar_freebusy", {"start": start.strftime("%Y-%m-%dT%H:%M:%S"), "days": days, "people": people})
    known = [p for p in out["people"] if p.get("freebusy")]
    unknown = [p["name"] for p in out["people"] if not p.get("freebusy")]
    slots = free_slots(known, datetime.fromisoformat(out["day"]), max(now, start), minutes, days)
    names = ", ".join(p["name"] for p in out["people"] if p["query"] != "me")
    lines = [f"Times when you and {names} are all free for {minutes} minutes:" if slots
             else f"No time in the next {days} days when you and {names} are all free for {minutes} minutes."]
    lines += [f"- {s.strftime('%a %d %b %H:%M')}" for s in slots]
    if unknown:
        lines.append("Could not read the calendar of (not counted): " + ", ".join(unknown))
    if out.get("unresolved"):
        lines.append("Not found in the address book: " + ", ".join(out["unresolved"]))
    return _ok("\n".join(lines))


@tool(
    "open_meeting_invite",
    "Fill in a meeting invite on the user's Outlook calendar, with any attendees (none is fine) and a room, and open it in an "
    "Outlook window. It is NOT sent: the user checks it and presses Send in Outlook themselves (or closes it to drop "
    "it). People can be given as names or email addresses. Before calling, make sure the user has told you the "
    "meeting's title and its description (agenda); if either is missing, ask for both in one short question and wait. "
    "Never make them up; if the user says there is no description, pass an empty one. Leave out the room to have a "
    "free one picked for that time automatically (their preferred rooms first and least preferred last, from the preferred_rooms and least_preferred_rooms settings); pass a room only when the user names one, or no_room when they say "
    "it needs no room (e.g. online only). Afterwards tell the user the invite is open for them to send, which room it "
    "has, and anyone not found or busy at that time.",
    {
        "type": "object",
        "properties": {
            "title": {"type": "string", "description": "The title the user gave."},
            "start": {"type": "string", "description": WHEN},
            "end": {"type": "string", "description": "Optional. " + WHEN + ". Defaults to 30 minutes after the start."},
            "required": {"type": "array", "items": {"type": "string"},
                         "description": "Optional. Attendees: names or emails. Leave empty when the user names nobody; "
                                        "they can add people in Outlook. Do not ask who to invite."},
            "optional": {"type": "array", "items": {"type": "string"}, "description": "Optional attendees."},
            "room": {"type": "string", "description": "Optional. A room the user named: its email (from find_room) or exact name."},
            "no_room": {"type": "boolean", "description": "Optional. True when the user says no room is needed."},
            "details": {"type": "string", "description": "The description or agenda the user gave; empty if they said none."},
        },
        "required": ["title", "start", "details"],
    },
)
@_guard
async def open_meeting_invite(args: dict[str, Any]) -> dict[str, Any]:
    req, error = _window(args, need=True)
    if error:
        return _err(error)
    people = [p for p in (args.get("required") or []) if str(p).strip()]   # may be empty: people can be added in Outlook
    req |= {"title": args["title"], "required": people, "optional": [p for p in (args.get("optional") or []) if str(p).strip()]}
    if not str(args.get("title") or "").strip():
        return _err("Ask the user for the meeting's title first.")
    req |= {k: args[k] for k in ("room", "details") if args.get(k)}
    picked = ""
    if not args.get("room") and not args.get("no_room"):
        # No room named: the first preferred room (setting preferred_rooms, in order) free for the whole meeting,
        # else any other free room, and the least preferred ones (setting least_preferred_rooms) only as a last resort.
        rooms = [r for r in await hub.host_call("calendar_rooms", {"start": req["start"], "end": req["end"]})
                 if r.get("free") == "free"]
        wanted = [w.lower() for w in prefs.preferred_rooms()]
        unwanted = [w.lower() for w in prefs.preferred_rooms("least_preferred_rooms")]
        def rank(r: dict) -> int:
            name = r["name"].lower()
            first = next((i for i, w in enumerate(wanted) if w in name), None)
            if first is not None:
                return first
            return len(wanted) + (1 if any(w in name for w in unwanted) else 0)
        ranked = sorted(rooms, key=rank)
        free = ranked[0] if ranked else None
        if free:
            req["room"] = free["email"]
        picked = f"Picked the free room {free['name']} automatically." if free else "No room is free then, so none was added."
    out = await hub.host_call("calendar_invite", req)
    lines = [f"Invite opened in Outlook, not sent yet: {out['title']}, {_clock(out['start'])} to "
             f"{datetime.fromisoformat(out['end']).strftime('%H:%M')}" + (f", in {out['location']}" if out.get("location") else "") + "."]
    for a in out.get("attendees") or []:
        state = f", {a['free']} then" if a.get("free") else ""
        lines.append(f"{a['role']}: {a['name']} <{a['email']}>{state}")
    if out.get("unresolved"):
        lines.append("Not found in the address book (left underlined in the invite): " + ", ".join(out["unresolved"]))
    if picked:
        lines.append(picked)
    lines.append("The user must press Send in Outlook for it to go out.")
    return _ok("\n".join(lines))


TASK_TOOLS = [add_todo, list_todos, update_todo, delete_todo]
NOTE_TOOLS = [save_note, search_notes, read_note, update_note, delete_note]
NOTE_EXTRA_TOOLS = [list_note_sections]
CALENDAR_TOOLS = [list_events, add_event, find_people, find_room, find_free_time, open_meeting_invite]
