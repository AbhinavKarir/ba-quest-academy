# Sounds

Sound is on for a new visitor and starts on their first click or key press (browsers block it before that). The Sound button turns everything off, and has separate switches and volumes for music and effects. The choice is saved in the browser. Nothing here is requested before that first click, and if a file is missing the site stays silent; nothing breaks.

| File | Plays when | Length |
| --- | --- | --- |
| `ambient.mp3` | Background music, looping | 64 seconds, plus half a second of overlap at each end (see `LOOP_START` in `src/sound/sound.ts`) |
| `click.mp3` | A link or button is pressed | under 0.3 seconds |
| `hint.mp3` | “More” opens on a coach card | 1 second |
| `correct.mp3` | An answer or story is right | 1 second |
| `try-again.mp3` | An answer or story is not right yet | 1 second |
| `unlock.mp3` | A level unlocks | 1.8 seconds |
| `badge.mp3` | A badge is earned | 2.2 seconds |

The music, “Dusk Study Loop”, was made in Veena Studio. The effects are original.
