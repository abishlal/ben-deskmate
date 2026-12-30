# Desktop Pet

A voice-driven personal assistant that lives on your desktop as a small animated character.
It keeps your todo list and notes, sets reminders, speaks up when something is due, and gives a morning briefing.

There are two versions:

- **Ben-lite** is a small Windows app: just Ben, with water and stretch reminders. No account or setup needed. [Install it below](#install-ben-lite-on-windows).
- **The full Ben** talks, and handles your reminders, notes and calendar. He needs Docker and a Claude account: see [Setup](#setup).

## Install Ben-lite on Windows

1. Open the [latest release](https://github.com/abishlal/ben-deskmate/releases/latest) and, under **Assets**, download `Ben-Setup-1.2.0.exe` (the number goes up with each new version).
   If your browser holds the download back, choose **Keep**.
2. Open the downloaded file. You don't need administrator rights.
3. **Windows will show a warning, because the app isn't signed yet.** In the blue "Windows protected your PC" window, click **More info**, then **Run anyway**.
4. Wait a moment. Ben comes up from the taskbar by himself.

> [!IMPORTANT]
> **Some work laptops will block the app**, and so will PCs with Smart App Control on. If there is no **Run anyway** button, that PC
> doesn't allow unsigned apps: use a personal PC, or ask your IT team.

Right-click Ben's icon near the clock (it may be behind the **^** arrow) to change his reminders, and press Ctrl+Alt+X to hide him or bring him back.
To remove him, uninstall **Ben** in Windows Settings under *Installed apps*. Everything else he does is described under [Ben-lite](#ben-lite).

## How the full Ben is built

```
Desktop shell (Electron, optional)        Docker: compose project "desktop-pet"
 transparent strip above the taskbar       ┌────────────────────────────────────────────┐
 tray menu, Ctrl+Alt+B, toasts         │ server  (FastAPI + Claude Agent SDK)       │
        │ loads                            │   /pet/  the pet page (animation, mic, audio)
        ▼                                  │   /      chat page with reminders and todos │
 http://127.0.0.1:47821/pet/  ◄──────────► │   /ws    text, audio and events            │
 (also works in a browser tab)             │   scheduler, SQLite in volume "pet-data"   │
                                           │        │ internal network only             │
                                           │ voice   (faster-whisper + Piper, CPU)      │
                                           │   no internet, no published port           │
                                           └────────────────────────────────────────────┘
```

## Isolation

The entire backend runs in Docker and shares nothing with other compose projects.

- No host folders are mounted. Data and Claude state live in the named volume `desktop-pet_pet-data`.
- The voice container is on an internal-only network: it cannot reach the internet or the host. Its models are baked into the image at build time.
- The server is published on `127.0.0.1:47821` only, and refuses WebSocket connections from other web origins.
- Both containers run as a non-root user, with a read-only filesystem, all capabilities dropped and `no-new-privileges`.
- The agent has no file or shell tools. It can use only the pet's own tools (reminders, todos, notes, memory) and web search.

The one piece that cannot run in a container is the on-screen character, because a container has no access to your screen or microphone. The pet's page is still served from Docker; the Electron shell in `client/` is a transparent window around it, plus the narrow Outlook-tasks and OneNote bridge described below.

## Setup

1. Create a Claude token on the host and put it in `.env`:

   ```
   claude setup-token
   copy .env.example .env      # then paste the token after CLAUDE_CODE_OAUTH_TOKEN=
   ```

2. Build and start the backend:

   ```
   docker compose up -d --build
   ```

3. Open the pet:
   - in a browser: http://127.0.0.1:47821/pet/ (chat and lists at http://127.0.0.1:47821/)
   - on the desktop: `cd client`, `npm install`, `npm start`

   To run the desktop pet in the background, without a terminal attached, launch Electron's executable directly from `client`. The command returns immediately, and the pet keeps running after the terminal closes:

   ```
   # PowerShell
   Start-Process "node_modules\electron\dist\electron.exe" -ArgumentList "."
   # cmd
   start "" node_modules\electron\dist\electron.exe .
   ```

   Ctrl+Alt+X only stops and hides the pet. To quit it completely, run `Stop-Process -Name electron` (PowerShell) or `taskkill /im electron.exe /f` (cmd). Either one closes every `electron.exe` process.

## Using it

The pet stays out of sight. It comes up when you call it or when it has a reminder for you, and leaves a few seconds after the conversation ends.

| Action | How |
|---|---|
| Call it | Say "Hey Jarvis", either on its own (it comes up and waits) or followed by your request: "Hey Jarvis, what's on my list?" Ctrl+Alt+B or the tray icon also calls it. |
| Follow up | After it answers it listens for about 7 seconds, so you can reply without the wake word ("and tomorrow?"). If you say nothing it leaves quietly. |
| Interrupt | Say "Hey Jarvis" while it is talking or thinking: it stops and listens. The hotkey or a click also works. |
| Send it away | Say "stop", "never mind", "that's all" or "thanks" instead of a request. It leaves without asking Claude. |
| Stop and hide | Ctrl+Alt+X (or tray menu → Stop and hide). Whatever it is doing, talking, thinking, listening, dictating, a listening session or a rephrase, stops at once and it hides, even with Stay on screen on, and stays hidden until you call it or press Ctrl+Alt+X again. Nothing is pasted or kept. |
| Dictate | Ctrl+Alt+D (or tray menu → Dictate). What you say is typed where your cursor is, in any app, sentence by sentence. Press again to stop; it also stops after 12 seconds of silence. It pastes through the clipboard and puts your clipboard back afterwards. |
| Summarise or rephrase | Say "Hey Jarvis, summarise this" (or "rephrase this as a formal email", "turn this into bullet points"), or press Ctrl+Alt+S. A chime means it is listening: talk as long as you like, pauses are fine. Say "stop" (or "that's it", "I'm done", "Hey Jarvis") as a sentence on its own to finish; "cancel that" throws it away. It speaks a short version, puts the full text on your clipboard and the chat page, then listens for "paste it", "make it shorter" or "save it as a note". It also finishes after two minutes of silence or fifteen minutes in all. One Claude turn per session; the listening itself is local. |
| Rephrase selected text | Select text in any app and press Ctrl+Alt+R. It is rewritten in your tone (simple, professional, not AI-sounding) and pasted over the selection in 2 to 4 seconds; Ctrl+Z in that app brings your original back. Select the rewrite and press Ctrl+Alt+R again for a different version. It never speaks, so it works during calls and meetings. Set your tone on the chat page under My writing style: a short description plus a few samples of your own writing. If you switch windows while it works, the rewrite is left on your clipboard instead. Up to 5000 characters, pasted as plain text (bold and colours in the selection are lost). One Claude request each, outside the conversation; neither text is saved to the chat history. |
| Snooze | Right after a reminder or alert: "snooze that", "remind me again in ten minutes". |
| Type | Tray menu → Type a message, or double-click the pet while it is up. |
| Pause it | Ctrl+Alt+P, or tray menu → Pause. It stops listening for the wake word and stops speaking; reminders still appear as a bubble and a Windows notification. Press again to resume. |
| Silent mode | For the office: it shows everything in the speech bubble instead of speaking, and the bubble stays up long enough to read. Press Ctrl+Alt+M (or tray menu → Silent mode), say "Hey Jarvis, silent mode on" / "silent mode off" (or "go silent", "you can talk again"), or set it on the Settings page (tray menu → Settings): off, on, or office days, which turns it on by itself during work hours on the weekdays you pick. On an office day the hotkey and voice switch it only for that day. The wake word still works. |
| Calls | While another app is using the microphone (a Teams call, a recording), it goes quiet in the same way on its own. Tray menu → Go quiet automatically during calls turns this off. The hotkey still calls it during a call. |
| Meetings | While a meeting on your Outlook calendar is in progress (shown as busy), it also goes quiet, and holds back everything except reminders until the meeting ends. "Stop going quiet in meetings" turns this off. |
| Status | Tray menu → Status and usage, or http://127.0.0.1:47821/status: microphone, wake word, desktop bridge and each app's last call, what is being held back, and turns and cost per day. |
| Keep it visible | Say "Hey Jarvis, stay on screen" ("turn off stay on screen", "turn away from screen" or "only come when I call you" to switch it off; other wordings such as "get down" or "hide" go to Claude, which switches the same setting and asks when it can't tell which way you mean), or use the Stay on screen switch on the settings page or in the tray menu. It is a saved setting, so it is kept across restarts, and all three stay in step. While on, it wanders along the taskbar; while off, it comes up only when called or when it has something to say, and hides again when done. |
| Animations | How it comes and goes, what it holds for each reminder, and what it does on its own: see [Animations](#animations) below. |
| Pick it up | Drag it to carry it anywhere, including onto another monitor; let go to drop it, or flick to throw it. It bounces off screen edges and lands on the taskbar of the screen it is over (dizzy after a hard landing), and stays on that screen. A plain click still calls it. |
| Wake word off | Tray menu → Listen for the wake word. The microphone is then only used after the hotkey or a click. |
| Mute voice | Tray menu → Mute voice. Replies still appear in the bubble. |
| Start with Windows | Tray menu → Start with Windows. The containers restart on their own once Docker Desktop is running. |

### Animations

Ben is drawn in 3D in the pet window, so every move is animated rather than a fixed picture.

**How he comes up and leaves**

| When | Coming up | Leaving |
|---|---|---|
| You call him (wake word, hotkey, click) | Rises from behind the taskbar and waves; about one time in three, a rope drops from the top of the screen instead and he slides down it, hangs there asking "What?", waves, then jumps down to the taskbar and listens. You can start talking while he is on the rope. | Waves and sinks behind the taskbar. |
| A task about to be due, a meeting coming up | A rope drops halfway down the screen; he slides down it, swings, jumps off and lands on the taskbar with a squash. | Walks off the nearer edge of the screen, hops down behind the taskbar, or climbs a rope up and out of the top of the screen. |
| Other reminders and messages | Usually rises from behind the taskbar; now and then a rope drops all the way to the taskbar and he abseils down it. | Waves and sinks behind the taskbar, or now and then climbs a rope out of the top of the screen. |
| Morning briefing, meeting follow-up | Floats down under a red umbrella. | Waves and sinks behind the taskbar. |
| Silent mode, a call, a meeting | Peeks in from the right edge of the screen, then walks in. No speech bubble while he is half off the screen. | Walks back off the right edge. |

If you call him back while he is walking off, he turns round and comes back; if he is climbing out, he lets go and drops back down.

**Reminder poses**

He holds the pose while the message is up.

| Reminder | Pose |
|---|---|
| Water | Holds out a glass of water. Click him, or say "done" / "I drank it" within two minutes, and he takes a sip too, then cheers. |
| Stretch break | Stretches, arms up. |
| Meeting, reminder | Taps the gold watch on his wrist and points at you. |
| Task due | Ticks items off a checklist with a pencil. |
| Focus time over, a task marked done | Thumbs up and a smile. |

**On his own**

| What | When |
|---|---|
| Eyes follow the mouse | Whenever the pointer is near him. |
| Wandering, sitting on the taskbar swinging his feet, coding on a laptop, yawning | With Stay on screen on and nothing else going on. |
| Rope climbing | Stay on screen: a rope drops from the top of the screen, he jumps up, climbs part of the way hand over hand, hangs on with one hand and waves, then slides back down. |
| Beach ball | Stay on screen, daytime: kicks a ball along the taskbar, runs after it, and boots it off the screen on the third kick, then waves it goodbye. |
| Reading | Stay on screen: sits on the taskbar with a red book, turning a page now and then. |
| Jumping jacks, a little dance | Stay on screen, daytime: a few jumping jacks, or a dance with music notes floating up. |
| Paper plane | Stay on screen: folds a paper plane, throws it towards the side with more room and shades his eyes to watch it glide down. |
| Dozing | Stay on screen, 8 pm to 6 am: nods off sitting on the taskbar, with "z z z" floating up. |
| Startle | Click him while he is sitting, dozing, reading, dancing, playing, coding or walking: he jumps ("You scared me!"), then listens. |
| Sleepy with a mug | From 8 pm to 6 am: heavier eyelids, more yawns and naps, and a steaming mug in his hand, even while talking. |
| Held, thrown, dizzy | Pick him up, throw him or drop him from high up (see Pick it up above). Whatever he is doing stops at once. |
| Rope catch | Grab him off a rope (while he climbs, abseils or comes down the rope for a reminder): the rope stays for five seconds. Let go of him next to it, or throw him through it, and he grabs it ("Got it!"), then slides down. |

He picks something every minute or so, at random and never the same activity twice in a row. Anything that needs him (a message, a reminder, you calling him) stops it at once; on a rope he lets go and drops down feet first, without getting dizzy.

Each of these can be switched off under **Animations** on the settings page (rope climbing, beach ball, reading, jumping jacks and dance, paper plane, dozing, the abseil entrance, the climb-out exit, the rope catch and the rope when you call him). He changes at once: one that is playing when you switch it off stops. Walking, sitting, coding and yawning always stay.

**Seasonal themes**

He dresses up for the season and gets things to do that belong to it: Christmas from 1 to 31 December, New Year from 1 to 10 January, kites and Pongal from 11 to 31 January. The dates are in `server/web/pet/seasons.js`, which full Ben and Ben-lite share. The settings page has a **Seasonal theme** section: **By the calendar** (he checks the date himself, so a theme starts and ends at midnight), **New Year**, **Kites and Pongal** or **Christmas** (to try one at any time), or **Off**. Every part in the tables below has its own switch. Claude can change these too ("turn off the seasonal theme", "no more snowball fights").

**A special scene each day:** in January, the first thing he does once he sees you each day (7 am to 10 pm, with Stay on screen on) is the scene picked for that date: his resolution up to the 10th, the Pongal pot or the cow from the 11th to the 22nd (never the same two days running), the paper planes on the 25th and 26th, and his filter coffee on the other days. Somebody who has just installed him between the 11th and the 22nd sees the pot boil over straight away. If the scene is cut short he does it again later. The list is in `seasons.js`.

**New Year (1 to 10 January)**

"New year, new Ben": he has decided to get fit, and it goes a little more wrong every day. Confetti, steam and smoke are drawn by `server/web/pet/festive.js`.

| What | When |
|---|---|
| New Year outfit | A party hat on 1 to 3 January, then a gym headband and wristbands. His late-night mug becomes a green smoothie. |
| First hello of the year | Once a year, the first time he notices you moving the mouse from 1 to 10 January: a party popper, confetti, "Happy New Year!" and a little dance. If he is hidden away he comes up for it, during the day only (on 1 January at any hour). It waits until calls, meetings and pauses are over. |
| Getting fit | Stay on screen: a different scene each day. 1 to 3 January he writes "Get fit!" on a list, 4 lifts weights, 5 skips rope and trips, 6 does yoga and falls over, 7 has a dumbbell in one hand and a laddu in the other, 8 naps on the yoga mat, 9 and 10 crosses "Get fit!" off the list. |
| Green smoothie | Stay on screen: sits down with it and pulls a face at every sip. |
| Balloon entrance | The morning briefing and meeting follow-ups (and now and then another message): he floats down under five balloons, which pop one by one just before he lands. This replaces the red umbrella. |

**Kites and Pongal (11 to 31 January)**

The kite he comes in on, the one he flies and the paper planes are drawn by `server/web/pet/sky.js`.

| What | When |
|---|---|
| Pongal outfit | A cream cloth with a gold border over one shoulder, and a garland of marigolds. His late-night mug becomes filter coffee. |
| Filter coffee | Stay on screen: sits down, pours it from high up into the davara, smells it, sips, "ahh". The most likely one at night. |
| Pongal pot | Stay on screen, daytime, 11 to 22 January: lights a fire under a clay pot and stirs. It boils over ("Pongalo Pongal!", with marigold petals), or he looks away and it burns, or it is perfect and he eats a bowl of it. |
| The cow and the sugarcane | Stay on screen, daytime, 11 to 22 January: a cow with painted horns comes in from the nearer edge. She steals his sugarcane, or he gives it to her and strokes her nose, or neither lets go. |
| Republic Day paper planes | Stay on screen, daytime, 25 and 26 January: throws three paper planes that loop the loop with saffron, white and green trails, and salutes. |
| Kite entrance | The morning briefing and meeting follow-ups (and now and then another message): he glides in hanging from a big kite. This replaces the red umbrella. |
| Bullock cart exit | Now and then when he leaves: a bullock cart comes along, he hops on the back and waves until he is off the screen. |
| Kite flying | Stay on screen, daytime, 10 to 20 January (the 10th too, though New Year is still on): flies a kite high above the taskbar, then reels it in. |

**Christmas (December)**

From 1 to 31 December he dresses up and plays in the snow. Nothing falls on the desktop: snow settles along the taskbar only where he plays, and melts away afterwards. The snow, snowballs, snowman and powder are drawn by `server/web/pet/snow.js`: the ground snow is a height field, so a ball rolled through it picks the snow up and grows, leaving a packed track behind.

| What | When |
|---|---|
| Christmas outfit | All December: a soft felt Santa hat whose tip and pom-pom flop about as he moves, a chunky knitted scarf that flaps when you carry or throw him, and knitted mittens. He keeps his own jacket. His late-night mug becomes hot cocoa. |
| Building a snowman | Stay on screen: snow settles in the bottom-left corner. He packs a small ball and rolls it through the snow into the corner; it grows as it picks up snow and becomes the base. He rolls a second ball from the far end for the middle and lifts it on, packs the head by hand, adds stones, twig arms, a carrot nose and an old felt hat, steps back and admires it ("Meet Mr. Snow!"). It stands for a couple of minutes, then melts and slumps away with the snow. One at a time. |
| Snowball fight | Stay on screen, daytime: scoops snow, packs a snowball and throws it off the edge of the screen; one comes flying back and bursts on his face, leaving clumps stuck there until he shakes them off. Twice, then he laughs. |
| Kicking a snowball | December's version of the ball game: a snowball instead of the beach ball, rolled along a layer of snow, growing a little as it goes. |
| Hot cocoa | Stay on screen: sits on the taskbar with a steaming mug, blows on it, sips, "ahh". The most likely one at night. |
| Sledding | Stay on screen, daytime: rides a sled along a strip of snow, its runners pressing a track, flies off a drift in a spray of powder and tumbles off onto his bottom. |
| Ice skating | Stay on screen, daytime: glides up and down a strip of ice, spins, then slips onto his bottom. |
| Sleigh entrance | The morning briefing and meeting follow-ups (and now and then another message): a sleigh flies across the top of the screen and he parachutes down from it. This replaces the red umbrella in December. |
| Snow dive and sled exits | Now and then when he leaves: dives head first down past the taskbar in a spray of powder, or a sled slides in and he rides it off the edge of the screen. |
| Powder snow landing | Throw him hard: he lands in a puff of powder snow, then gets his bearings. |

**See them all**

Open http://127.0.0.1:47821/pet/ben3d-preview.html in a browser. It has a button for every pose (rope climbing, hanging, sliding, umbrella floating, peeking, walking, water and sip, stretch, watch, checklist, thumbs up, startle, sit, yawn, sleepy, kick, read, jumping jacks, dance, paper plane, doze, the New Year, Pongal and Christmas poses and the rest), a list to change his outfit, and you can drag to turn him around. The entrances, exits and activities themselves (with the rope, ball and plane) only play in the pet window.

### How the wake word works

The voice container runs [openWakeWord](https://github.com/dscripka/openWakeWord) with its pre-trained `hey_jarvis` model.
While the wake word is on, the pet streams microphone audio to that detector over the existing connection. The detector
only scores the audio for the wake phrase: nothing is transcribed or stored until it fires. Audio never leaves this PC.
When it fires, the pet comes up and records what you say next (or the rest of the sentence you are already saying),
and only that recording is transcribed and sent to Claude.

- **Too many false wakes, or it misses you:** change `WAKE_THRESHOLD` in `.env` (0 to 1, default 0.5) and run `docker compose up -d`.
- **A different wake phrase:** it needs an openWakeWord model for that phrase. Pre-trained ones are `hey_jarvis`, `alexa`,
  `hey_mycroft` and `hey_rhasspy`; set `WAKE_MODEL`, `PET_NAME` and `PET_WAKE_WORDS` in `.env`, then `docker compose build voice`
  and `docker compose up -d`. Any other name needs a custom-trained model.
- **Diagnosing:** http://127.0.0.1:47821/api/heard shows the last few detections (kept in memory only).

### How it knows you have finished speaking

While it records a request, the same live audio also goes through a speech detector in the voice container (Silero VAD,
the one faster-whisper already ships, so nothing extra is downloaded). It only answers "is this a human voice right now?",
many times a second. The request ends about a second after it stops hearing a voice that is loud enough to be you at the PC,
so a fan, clatter, music, traffic, or a TV or people across the room no longer keep it listening. If the detector is not
available, loudness decides, measured against the room's own background noise.

- **A request that runs past ~15 seconds of speech** becomes a listening session ("Still listening. Say 'stop' when you're done.").
  If it then hears only noise for three pieces in a row, it takes that as the end and answers. Sessions you start on purpose
  ("summarise this", "take meeting minutes") keep waiting through pauses until you say "stop".
- **Still slow to stop in a noisy room:** someone talking near you at normal volume counts as speech. Move the microphone
  closer, or press the talk hotkey again to send what it has.

Things to say:

- "Remind me in twenty minutes to stretch", "Remind me every weekday at nine thirty about standup"
- "Add a high priority todo to send the weekly report by six", "What's due today?"
- "What meetings do I have tomorrow?", "Am I free at three?", "Block two to three tomorrow for focus time"
- "Note this down in OneNote under Meetings: …", "Add to my groceries note: milk and eggs"
- "Don't disturb me after nine", "Warn me five minutes before meetings", "Move my briefing to eight thirty"
- "What did we talk about yesterday?"

## Planning features

- **Task triage.** "Help me sort my tasks." It groups your open tasks into overdue, due soon, no due date and stale
  (open more than 14 days), looks at free time today and on the next working day, and goes through them a couple at a
  time, proposing a time or a calendar block. The morning briefing mentions undated and stale tasks and offers this.
- **Day plan.** The morning briefing ends by asking what you are working on today, or say it any time: "Today I'm
  working on the API auth, the weekly report and the client demo." New tasks are added to To Do due today; ones already
  on your list are moved to today instead of added twice. Talk as long as you like; after about 15 seconds of
  speech (pauses don't count) it keeps listening until you say "stop". A long request is handled like any other: only
  a text you asked it to write (a summary, draft, email or minutes) goes on your clipboard.
- **Task notes.** Tell it what you did on a task or what questions you have ("for the API task, I finished login, and
  I need to ask Priya about rate limits"), while planning or later. Notes go on one OneNote page per day,
  "Task notes - 21 Nov 2026", with a heading per task, progress as bullets and questions as checkboxes. The task's
  details in To Do get a line naming that page. A task without notes gets no page, and a day without notes has no page.
  Later notes on a task go under that task's heading, in the same block of text. Ben only adds to pages; it never
  changes or removes what is there.
- **Note formatting.** Every note Ben writes uses OneNote's own Heading 1-3 styles, real bullet lists (nested when
  indented) and To Do checkboxes, and reads pages back with that structure. With the Microsoft sign-in, additions
  under a heading go at the end of the page rather than inside that heading's part.
- **End-of-day wrap-up.** On working days at 18:00 (once you are at the PC) it says what got done, what is still due,
  and what is first tomorrow, and asks whether to move anything. On Fridays it offers the weekly report.
- **Weekly report.** "Draft my weekly report." It collects the week's completed tasks, meetings and changed note pages,
  writes the report with Done, Meetings, In progress, Next week and Blockers, and saves it to OneNote.
- **Meetings.** The alert before a meeting mentions a OneNote page that seems to be about it. When a meeting ends it
  offers to take notes; tell it the notes and action items and it saves one page (in a "Meetings" section if you have
  one) and adds your own action items to To Do. Other people's items stay on the page only.
- **Focus time.** "Focus on the report for 45 minutes." It blocks the time on your calendar and stays silent except
  for reminders and meeting alerts, then checks in at the end. "Stop focus" ends it early.
- **Breaks.** Off by default. "Remind me to take a break every hour" sets it; it counts only time you are actually at
  the keyboard (five minutes away resets it) and only in working hours.
- **Water.** On by default: every 60 minutes at the PC it reminds you to drink some water. Tell it "I just had a glass"
  and the clock starts again (it also counts your glasses for the day). "Remind me to drink water every 45 minutes"
  changes it, "stop the water reminders" turns it off. It stays quiet while you are away, in quiet hours, in meetings
  and in focus time, and "snooze that" works on it.
- Briefings and wrap-ups wait until you are at the PC, and are skipped if you don't turn up within a few hours.

## Work log for appraisals

The log lives in OneNote and nowhere else: by default a "Work Log" section with one page per month ("Work log - November 2026");
`PET_WORKLOG_SECTION`, `PET_WORKLOG_PAGE` and `PET_WORKLOG_YEAR_PAGE` in `.env` fit it into your own layout (e.g. "Nov, 2026" under "2026" in "Daily Progress"),
one line per entry such as `Tue 11 Nov · Delivery · Fixed the payment timeout bug (errors down 40%)`. Edit or delete
lines there freely; Jarvis reads the pages back as they are.

- **Automatic, once a day:** tasks you completed in To Do and the day's calendar meetings (one line with titles and
  lengths). Missed days are caught up, up to a week back. Saved meeting notes and labelled focus sessions are added too.
- **From conversation:** the nightly summary of the day's conversation picks out things you said you did or achieved.
- **By voice:** "Hey Jarvis, log that I fixed the payment bug", "note a win: the client praised the demo". The wrap-up
  also asks whether anything from the day is worth noting.
- **Using it:** "What did I do in October?", "Draft my self-review for April to September" (saved as a note).
- If OneNote can't be reached, entries wait in a small local queue and are written later. A local list of what was
  logged automatically keeps a task or a day's meetings from being logged twice. Neither keeps a copy of the log.

## What it remembers

- **Chat history.** Every exchange and every reminder it spoke is saved in the database. A new conversation starts with the last few exchanges, and the pet can search older ones (full-text search, best matches first). The chat page at http://127.0.0.1:47821/ shows the history.
- **Daily summaries.** Each day's conversation is summarised in a few sentences the next day; the last week's summaries are part of every new conversation, so things said days ago are not lost.
- **Facts about you.** Things you tell it about yourself are stored and included in every conversation. Once a week duplicates are merged and facts that a newer one contradicts are removed; the previous list is kept as a backup in the database.
- **Settings.** Quiet hours, briefing and wrap-up times, working hours, how early to warn about tasks and meetings,
  meeting follow-ups and quiet, break interval, when a task counts as stale, and what to call you can all be changed
  by asking. The status page lists the current values.

## Settings

All in `.env` (see `.env.example`): pet name and wake words, time zone, briefing time, quiet hours
(nudges and briefings wait; reminders you set still fire), daily turn limit, Claude model and effort, port, and voice models.
After changing a voice model run `docker compose build voice`.

## Checks

```
docker compose exec server python tests/offline_check.py   # tools, reminders, speech delivery; no Claude needed
docker compose exec server python tests/voice_check.py     # text -> speech -> text round trip with timings
docker compose exec voice python wake_check.py             # wake-word detector against spoken test phrases
docker compose exec server python tests/wake_check.py      # wake word end to end through the server (one Claude turn)
docker compose exec server python tests/ms_fake_check.py   # To Do and OneNote tools against a fake Graph; no sign-in needed
docker compose exec -e PET_DATA_DIR=/tmp/planner-check server python tests/planner_check.py   # planning features, throwaway database
docker compose exec -e PET_DATA_DIR=/tmp/worklog-check server python tests/worklog_check.py   # work log and memory, fake OneNote
docker compose exec -e PET_DATA_DIR=/tmp/rephrase-check server python tests/rephrase_check.py   # Ctrl+Alt+R rewrites, no Claude needed
docker compose exec server python tests/smoke.py           # two real conversation turns and a reminder (uses Claude)
docker compose logs -f server
```

## Microsoft To Do and OneNote through the desktop apps

When the desktop shell is running, the pet can use the Office apps installed on this PC, with no sign-in or IT approval:

- **Notes → OneNote desktop app.** Create pages (in Quick Notes or a section you name; set `PET_ONENOTE_NOTEBOOK` in `.env` to pick the notebook, by name or by part of its OneDrive path when two notebooks share a name) with headings, bullets and checkbox lines; search titles and page text, read, append, delete (to the recycle bin).
- **Calendar → classic Outlook.** Read events (recurring ones included) and add a personal appointment. It can also set up a meeting: ask "book a meeting with Priya and Arun tomorrow at 3" (or leave out the time) and the pet looks each name up in the address book and asks "Do you mean Priya Raman, Project Engineer?", offers times when you are all free if you gave none, asks for the title and description if you didn't give them, books a free room unless you name one (or say no room is needed), trying your preferred rooms first and your least preferred ones last (for example "my preferred rooms are Istanbul, New York and Rome; BLR is least preferred"). The pet keeps these in its own database; change them by telling it or on the Settings page, fills in the invite (attendees, room, time, agenda) and opens it in an Outlook window, telling you anyone it could not find or who is busy then. It never sends: you check the invite and press Send yourself. It cannot change or delete existing events. The pet also speaks up shortly before a meeting starts.
- **Todos → Microsoft To Do, through classic Outlook's task folders.** Outlook syncs them with To Do. This needs classic
  Outlook to have your work account: open classic Outlook once and sign in. The new Outlook cannot be automated.
  Until then, todos stay in the pet's local list. The pet notices within five minutes of Outlook being set up.

How it works: the server sends a request such as `tasks_list` over the shell's existing WebSocket; the shell runs
`client/bridge.ps1` once for it and returns the result. No extra port is opened and nothing new is installed.
The bridge is limited to a fixed list of thirteen task, note and calendar operations, checked in both `client/main.js` and the script.
It never opens mail or contacts, never sends anything, and refuses to change or delete an Outlook item that is not a task.

`http://127.0.0.1:47821/health` shows what is in use under `todos_and_notes` (`local`, `desktop` or `graph`).
It only works while the shell is running on this PC; in a browser tab the pet falls back to its local lists.

### When calendar and To Do stop working

The bridge drives a hidden copy of classic Outlook (`OUTLOOK.EXE -Embedding`, no window). Calls go one at a time, so a stuck
Outlook also makes OneNote requests wait. The pet guards against this:

- If the hidden Outlook loses its mailbox logon (after sleep or a network change), the bridge closes and restarts it, at most
  every ten minutes, and only when it has no window open, so an Outlook you are working in is never closed.
- If Outlook shows an error box, the call fails at once with a clear message instead of hanging for 45 seconds.
- After a failed calendar or To Do check, the next background check waits twice as long (5, 10, 20, 40, then 60 minutes),
  and goes back to every five minutes after the first success.

The server log (`docker compose logs server`) shows "could not read the calendar" or "could not check Microsoft To Do" when
this happens. The usual fix is **"Outlook has exhausted all shared resources"**: Outlook's shared memory is used up, often by
OneNote left open for days (it loads Outlook's mail libraries) together with repeated Outlook restarts. Close OneNote and
Outlook, then restart the pet (`Stop-Process -Name electron`, then start it again). If that is not enough, sign out of
Windows or restart.

## Microsoft To Do and OneNote through Microsoft Graph (optional alternative)

This route works without the desktop apps but needs an Entra app registration. If you sign in, it takes priority over the desktop bridge.
Once you sign in, the pet's todo tools work on your Microsoft To Do lists and its note tools on your OneNote pages,
instead of its local database. Reminders and memory stay local. Signing out switches back.

1. Register an app in the Entra admin center (entra.microsoft.com → App registrations → New registration):
   - Supported account types: accounts in this organizational directory only.
   - No redirect URI.
   - After creating it: Authentication → Advanced settings → Allow public client flows → Yes.
   - API permissions → Add → Microsoft Graph → Delegated: `Tasks.ReadWrite`, `Notes.ReadWrite`, `Calendars.ReadWrite`, `User.Read`.
     Nothing for mail or contacts.
2. Put the Application (client) ID in `.env` as `MS_CLIENT_ID`, and optionally your Directory (tenant) ID as `MS_TENANT_ID`, then `docker compose up -d`.
3. Sign in. The command prints a code and a link; finish in your browser:

   ```
   docker compose exec server python -m app.msgraph login
   ```

`python -m app.msgraph status` shows who is signed in and `logout` removes the saved sign-in.
The sign-in is stored only in the `pet-data` volume. If your organisation blocks app registration or user consent,
step 1 or 3 fails with a message saying an administrator must approve; it cannot work without IT in that case.

Limits: OneNote pages can be found by title only (not by page text) and can be appended to but not rewritten.
A due time on a To Do task is stored as its reminder time, since To Do due dates are dates only.

## Ben-lite

A small Windows app with just Ben on the desktop and two reminders, for people who don't run any of the rest. It needs no
Docker, server, Claude account or microphone, and never goes online. It lives in `client/lite/` and shows the same pet page
as the full Ben, so new animations reach both.

**Building the installer:** `cd client`, `npm install`, `npm run dist:lite`. It appears as `client/dist/Ben-Setup-<version>.exe`
(about 95 MB). Raise `version` in `client/package.json` for each new one; installing it over an older version keeps the settings.
`npm run lite` starts the app without installing it, and `npm run test:lite` checks the reminder timing and the dates of the seasonal themes. `npm run try` opens a window with a button for every animation, whatever the date, and Keep or Remove next to each; the choices are saved in `client/out/try/choices.json`.

**Installing it:** see [Install Ben-lite on Windows](#install-ben-lite-on-windows).

| | Water | Stretch |
|---|---|---|
| When | Every 60 minutes | After 60 minutes of continuous use; 5 minutes away starts it again |
| What Ben does | Holds up a glass for 2 minutes. Clicking him counts as a drink and restarts the timer. | Stretches |

If both are due, stretching goes first and water comes ten minutes later. Reminders wait during quiet hours (10 pm to 8 am),
while nobody is at the PC, while another app uses the microphone (usually a call), and while Ben is hidden or paused. A
reminder that had to wait appears once afterwards.

| Action | How |
|---|---|
| Say hi | Click him, or the tray icon: he waves. |
| Hide him, or bring him back | Ctrl+Alt+X or tray menu → Hide Ben. He stays hidden, without reminders, until you bring him back; starting Ben again does that too. |
| Pause reminders | Tray menu → Pause reminders → For 30 minutes, 1 hour, 2 hours or 3 hours. It ends by itself then, or pick Resume reminders. |
| Change anything else | The tray menu: how often each reminder comes, quiet hours, holding reminders during calls, Stay on screen, each animation, the seasonal theme, Start with Windows. |

- **Use graphics card** (tray menu, off at first): Ben takes far less processor time with it on. Standing still he used about
  47% of one processor core without it and 1 to 5% with it on the laptop it was measured on. On some PCs he can become invisible after
  the PC has slept several times; if that happens, switch it off again.
- If *Animation effects* is off in Windows' accessibility settings, Ben only rises and sinks, and the reminders are text only.
- If an app keeps the microphone open all day, no reminder ever comes: switch off *Hold reminders during calls*.
- Uninstall him in Windows' settings under *Installed apps*. The settings stay in `%APPDATA%\Ben`; delete that folder to remove them too.

## Adding integrations

Tools live in `server/app/tools.py` (local) and `server/app/ms_tools.py` (Microsoft Graph). To add Teams later,
write more `@tool` functions that call `msgraph.call`, add the `Chat.Read` scope in `msgraph.py`, and include the
tools in `active_tools`; the agent, voice and client need no changes.

## Remove everything

```
docker compose down --volumes --rmi local
```

## License

[MIT](LICENSE). The pet page includes [three.js](https://threejs.org) (`server/web/pet/vendor/`), which is MIT licensed by its own authors.
