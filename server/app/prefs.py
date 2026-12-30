"""Settings the user can change by talking to the pet. Stored in the database; defaults come from .env."""
from __future__ import annotations

import os
import re
from datetime import datetime, time

from . import config, db

DEFAULTS = {
    "briefing_enabled": "on" if config.BRIEFING_ENABLED else "off",
    "briefing_time": os.getenv("PET_BRIEFING_TIME", "09:00"),
    "quiet_start": os.getenv("PET_QUIET_START", "22:00"),
    "quiet_end": os.getenv("PET_QUIET_END", "08:00"),
    "nudge_lead_minutes": str(config.NUDGE_LEAD_MIN),
    "meeting_lead_minutes": os.getenv("PET_MEETING_LEAD_MINUTES", "10"),
    "user_name": config.USER_NAME,
    "work_start": os.getenv("PET_WORK_START", "09:30"),
    "work_end": os.getenv("PET_WORK_END", "18:30"),
    "wrapup_enabled": os.getenv("PET_WRAPUP", "on"),
    "wrapup_time": os.getenv("PET_WRAPUP_TIME", "18:00"),
    "meeting_followup_enabled": os.getenv("PET_MEETING_FOLLOWUP", "on"),
    "meeting_quiet_enabled": os.getenv("PET_MEETING_QUIET", "on"),
    "break_every_minutes": os.getenv("PET_BREAK_EVERY_MINUTES", "0"),
    "water_every_minutes": os.getenv("PET_WATER_EVERY_MINUTES", "60"),
    "stale_task_days": os.getenv("PET_STALE_TASK_DAYS", "14"),
    "writing_style": "",
    # Meeting-room choices live only in the pet's database (set by talking to it or on the Settings page).
    "preferred_rooms": "",
    "least_preferred_rooms": "",
    "silent_mode": os.getenv("PET_SILENT_MODE", "off"),
    "office_days": os.getenv("PET_OFFICE_DAYS", "mon,tue,wed,thu,fri"),
    "stay_on_screen": os.getenv("PET_STAY_ON_SCREEN", "off"),
    # The desktop pet's animations, each on or off (the pets are told at once when one changes).
    "anim_rope_enabled": "on",
    "anim_ball_enabled": "on",
    "anim_read_enabled": "on",
    "anim_exercise_enabled": "on",
    "anim_plane_enabled": "on",
    "anim_doze_enabled": "on",
    "anim_abseil_enabled": "on",
    "anim_climbout_enabled": "on",
    "anim_catch_enabled": "on",
    "anim_callrope_enabled": "on",
    # The seasonal theme: auto (by the calendar), off, or one season whatever the date. The pet page knows the dates
    # (web/pet/seasons.js). Each season's parts can be switched on or off below.
    "season_theme": os.getenv("PET_SEASON_THEME", "auto"),
    "anim_outfit_enabled": "on",
    "anim_snowman_enabled": "on",
    "anim_snowball_enabled": "on",
    "anim_cocoa_enabled": "on",
    "anim_sled_enabled": "on",
    "anim_skate_enabled": "on",
    "anim_sleigh_enabled": "on",
    "anim_snowexit_enabled": "on",
    "anim_snowland_enabled": "on",
    "anim_nyoutfit_enabled": "on",
    "anim_confetti_enabled": "on",
    "anim_fitness_enabled": "on",
    "anim_smoothie_enabled": "on",
    "anim_balloons_enabled": "on",
    "anim_surprise_enabled": "on",
    "anim_shawl_enabled": "on",
    "anim_coffee_enabled": "on",
    "anim_pot_enabled": "on",
    "anim_cow_enabled": "on",
    "anim_tricolour_enabled": "on",
    "anim_kiteride_enabled": "on",
    "anim_cart_enabled": "on",
    "anim_kiteflying_enabled": "on",
}
SEASON_MODES = ("auto", "off", "christmas", "newyear", "kites")
# Before there was more than one season the setting was christmas_theme: a choice made then still counts.
_OLD_CHRISTMAS = {"auto": "auto", "on": "christmas", "off": "off"}
# The animation settings, by the name the pet page uses for each.
ANIMATIONS = {key[5:-8]: key for key in DEFAULTS if key.startswith("anim_")}
DESCRIPTIONS = {
    "briefing_enabled": "morning briefing on or off",
    "briefing_time": "time of the morning briefing, HH:MM",
    "quiet_start": "start of quiet hours, HH:MM (only reminders the user set get through)",
    "quiet_end": "end of quiet hours, HH:MM",
    "nudge_lead_minutes": "how many minutes before a task is due to speak up",
    "meeting_lead_minutes": "how many minutes before a calendar event to speak up; 0 turns meeting alerts off",
    "user_name": "what to call the user",
    "work_start": "start of the working day, HH:MM (Monday to Friday)",
    "work_end": "end of the working day, HH:MM",
    "wrapup_enabled": "end-of-day wrap-up on or off (working days only)",
    "wrapup_time": "time of the end-of-day wrap-up, HH:MM",
    "meeting_followup_enabled": "after a meeting ends, offer to capture notes and action items, on or off",
    "meeting_quiet_enabled": "stay silent and stop listening for the wake word during meetings on the calendar, on or off",
    "break_every_minutes": "suggest a stretch break after this many minutes of continuous work; 0 turns it off",
    "water_every_minutes": "remind the user to drink water when this many minutes have passed since their last drink "
                           "or the last water reminder, while they are at the PC; 0 turns it off",
    "stale_task_days": "a task open longer than this many days counts as stale in task reviews",
    "writing_style": "how the user describes their own writing tone, used when rephrasing selected text (Ctrl+Alt+R); "
                     "free text, for example 'direct and polite, a bit informal with my team'",
    "preferred_rooms": "meeting rooms to book first when the user names no room, in order of preference, comma-separated "
                       "parts of the room names, for example 'Istanbul, New York, Rome'; any free room is used if none of "
                       "these is free",
    "least_preferred_rooms": "meeting rooms to book only when no other room is free, comma-separated parts of the room "
                             "names, for example 'BLR'",
    "silent_mode": "silent mode: the pet shows its messages in the speech bubble instead of speaking them. "
                   "off, on (always silent) or office_days (silent during work hours on the office days)",
    "office_days": "the weekdays the user works from the office, for silent_mode office_days, "
                   "comma-separated, for example mon,wed,thu",
    "stay_on_screen": "on: the pet stays on the screen all the time; off: it comes up only when called or when it "
                      "has something to say, and hides again when done. Set it off when the user asks you to hide, "
                      "get down or stay away from the screen",
    "anim_rope_enabled": "pet animation: climbing a rope that drops from the top of the screen, on or off",
    "anim_ball_enabled": "pet animation: kicking a beach ball along the taskbar, on or off",
    "anim_read_enabled": "pet animation: reading a book on the taskbar, on or off",
    "anim_exercise_enabled": "pet animation: jumping jacks and a little dance, on or off",
    "anim_plane_enabled": "pet animation: folding and throwing a paper plane, on or off",
    "anim_doze_enabled": "pet animation: dozing off at night with z z z, on or off",
    "anim_abseil_enabled": "pet animation: abseiling down a rope when he comes up for a message, on or off",
    "anim_climbout_enabled": "pet animation: climbing a rope out of the top of the screen when he leaves, on or off",
    "anim_catch_enabled": "pet animation: catching the rope when let go of next to it, on or off",
    "anim_callrope_enabled": "pet animation: when called, now and then coming down a rope from the top of the screen, "
                             "hanging there asking \"What?\", then jumping down, on or off",
    "season_theme": "the pet's seasonal theme: auto (by the calendar: Christmas in December, New Year from 1 to 10 "
                    "January, kites and Pongal from 11 to 31 January), off (never), or christmas, newyear or kites to show "
                    "that one whatever the date",
    "anim_outfit_enabled": "Christmas: a felt Santa hat, a knitted scarf and knitted mittens, on or off",
    "anim_snowman_enabled": "Christmas animation: building a snowman in the bottom-left corner, on or off",
    "anim_snowball_enabled": "Christmas animation: a snowball fight, on or off",
    "anim_cocoa_enabled": "Christmas animation: sitting with a mug of hot cocoa, on or off",
    "anim_sled_enabled": "Christmas animation: sledding along the taskbar, on or off",
    "anim_skate_enabled": "Christmas animation: ice skating, on or off",
    "anim_sleigh_enabled": "Christmas entrance: a sleigh flies over and he parachutes down, on or off",
    "anim_snowexit_enabled": "Christmas exit: diving into the snow below the screen or riding off on a sled, on or off",
    "anim_snowland_enabled": "Christmas: a hard landing throws up a puff of powder snow, on or off",
    "anim_nyoutfit_enabled": "New Year: a party hat from 1 to 3 January, then a gym headband and wristbands, on or off",
    "anim_confetti_enabled": "New Year: confetti and \"Happy New Year!\" the first time he sees the user in the new year, "
                             "on or off",
    "anim_fitness_enabled": "New Year animation: his resolution to get fit, which falls apart from day to day (weights, "
                            "a skipping rope, yoga, a laddu, a nap), on or off",
    "anim_smoothie_enabled": "New Year animation: a green smoothie he does not like, on or off",
    "anim_balloons_enabled": "New Year entrance: floating down under balloons that pop one by one, on or off",
    "anim_surprise_enabled": "January: a special scene picked for each date, the first thing he does once he sees the user "
                             "that day, on or off",
    "anim_shawl_enabled": "Kites and Pongal: a cream cloth with a gold border over his shoulder and a marigold garland, on or off",
    "anim_coffee_enabled": "Kites and Pongal animation: pouring and sipping filter coffee, on or off",
    "anim_pot_enabled": "Pongal animation (11 to 22 January): cooking pongal in a clay pot, which boils over, burns or turns "
                        "out perfect, on or off",
    "anim_cow_enabled": "Pongal animation (11 to 22 January): a cow that is after his sugarcane, on or off",
    "anim_tricolour_enabled": "Republic Day animation (25 and 26 January): three paper planes with coloured trails, on or off",
    "anim_kiteride_enabled": "Kites and Pongal entrance: gliding in under a big kite, on or off",
    "anim_cart_enabled": "Kites and Pongal exit: riding off on a bullock cart, on or off",
    "anim_kiteflying_enabled": "Kite animation (10 to 20 January): flying a kite high above the taskbar, on or off",
}


def get(key: str) -> str:
    value = db.kv_get(f"pref:{key}")
    if value is None and key == "season_theme":
        value = _OLD_CHRISTMAS.get(db.kv_get("pref:christmas_theme") or "")
    return value or DEFAULTS[key]


def put(key: str, value: str) -> str:
    """Validate and store a setting; returns the stored value. Raises ValueError with a message for the model."""
    if key not in DEFAULTS:
        raise ValueError("Unknown setting. Settings: " + ", ".join(DEFAULTS))
    value = str(value).strip()
    if key.endswith(("_time", "_start", "_end")):
        m = re.fullmatch(r"(\d{1,2}):(\d{2})", value)
        if not m or int(m[1]) > 23 or int(m[2]) > 59:
            raise ValueError("Use 24-hour HH:MM, for example 21:30.")
        value = f"{int(m[1]):02d}:{m[2]}"
    elif key.endswith("_minutes"):
        if not value.isdigit() or int(value) > 240:
            raise ValueError("Use a whole number of minutes from 0 to 240.")
    elif key == "stale_task_days":
        if not value.isdigit() or not 1 <= int(value) <= 365:
            raise ValueError("Use a whole number of days from 1 to 365.")
    elif key == "writing_style":
        if len(value) > 1000:
            raise ValueError("Keep the style description under 1000 characters.")
    elif key in ("preferred_rooms", "least_preferred_rooms"):
        names = [n.strip() for n in re.split(r"[,;\n]+", value) if n.strip()]
        if len(names) > 10 or any(len(n) > 60 for n in names):
            raise ValueError("List up to 10 room names, separated by commas.")
        value = ", ".join(names)
    elif key == "silent_mode":
        value = value.lower().replace(" ", "_")
        if value not in SILENT_MODES:
            raise ValueError("Use off, on or office_days.")
    elif key == "office_days":
        days = [d[:3] for d in re.split(r"[\s,;/]+", value.lower()) if d]
        if not days or any(d not in WEEKDAYS for d in days):
            raise ValueError("List weekdays like mon,wed,thu.")
        value = ",".join(d for d in WEEKDAYS if d in days)
    elif key == "season_theme":
        value = value.lower().replace(" ", "").replace("_", "")
        value = {"kite": "kites", "pongal": "kites", "kitesandpongal": "kites"}.get(value, value)
        if value not in SEASON_MODES:
            raise ValueError("Use auto (by the calendar), off, christmas, newyear or kites.")
    elif key.endswith("_enabled") or key == "stay_on_screen":
        if value.lower() not in ("on", "off"):
            raise ValueError("Use on or off.")
        value = value.lower()
    db.kv_set(f"pref:{key}", value)
    if key in ("silent_mode", "office_days"):
        db.kv_set(_SILENT_OVERRIDE, "")  # a new rule replaces a switch made for today
    return value


def preferred_rooms(key: str = "preferred_rooms") -> list[str]:
    return [n.strip() for n in get(key).split(",") if n.strip()]


def is_set(key: str) -> bool:
    """Whether the user has ever stored this setting (otherwise get() gives the default)."""
    return db.kv_get(f"pref:{key}") is not None


def clock(key: str) -> time:
    h, m = get(key).split(":")
    return time(int(h), int(m))


def minutes(key: str) -> int:
    return int(get(key))


def enabled(key: str) -> bool:
    return get(key) == "on"


def animations_off() -> list[str]:
    """The pet animations switched off, by the pet page's names (rope, ball, read, ...)."""
    return [name for name, key in ANIMATIONS.items() if not enabled(key)]


def is_animation_setting(key: str) -> bool:
    """A setting the pets need to hear about at once (an animation switch or the seasonal theme)."""
    return key in ANIMATIONS.values() or key == "season_theme"


def in_quiet_hours(at: datetime | None = None) -> bool:
    t, start, end = (at or config.now()).time(), clock("quiet_start"), clock("quiet_end")
    if start <= end:
        return start <= t < end
    return t >= start or t < end


def in_work_hours(at: datetime | None = None) -> bool:
    at = at or config.now()
    return at.weekday() < 5 and clock("work_start") <= at.time() < clock("work_end")


# --- silent mode: show messages in the bubble instead of speaking them ---
SILENT_MODES = ("off", "on", "office_days")
WEEKDAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")
# The hotkey or "silent mode on/off" during an office day changes only today: "on:2026-11-23" or "off:2026-11-23".
_SILENT_OVERRIDE = "silent_override"


def _office_hours(at: datetime) -> bool:
    return WEEKDAYS[at.weekday()] in get("office_days").split(",") and clock("work_start") <= at.time() < clock("work_end")


def silent_state(at: datetime | None = None) -> tuple[bool, str]:
    """Whether the pet must stay silent now, and why (shown on the settings page and in the bubble)."""
    at = at or config.now()
    mode = get("silent_mode")
    if mode == "on":
        return True, "silent mode is on"
    if mode != "office_days":
        return False, "silent mode is off"
    switched, _, day = (db.kv_get(_SILENT_OVERRIDE) or "").partition(":")
    if switched and day == at.date().isoformat():
        return switched == "on", f"switched {switched} for today"
    if _office_hours(at):
        return True, "an office day, during work hours"
    return False, "outside office hours"


def silent_now() -> bool:
    return silent_state()[0]


def set_silent(on: bool) -> tuple[bool, str]:
    """The hotkey or a voice command. With office_days it changes only today; otherwise it switches the mode."""
    if get("silent_mode") == "office_days":
        db.kv_set(_SILENT_OVERRIDE, "")
        if silent_now() != on:
            db.kv_set(_SILENT_OVERRIDE, f"{'on' if on else 'off'}:{config.now().date().isoformat()}")
    else:
        put("silent_mode", "on" if on else "off")
    return silent_state()


def describe() -> str:
    return "\n".join(f"- {key} = {get(key) or '(not set)'}  ({DESCRIPTIONS[key]})" for key in DEFAULTS)
