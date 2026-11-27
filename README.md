# Breathe (`dev.ruffledgoose.breathe`)

Guided breathing coach for the BUSY Bar with 5 selectable breathing patterns, 4 fluid procedural animations (`BLOOM`, `ORB`, `WAVE`, `LUNGS`), and a gentle completion chime.

## Patterns

| Pattern | Cadence (sec) | Goal |
|---|---|---|
| `BOX` | 4-4-4-4 | Focus & Calm |
| `4-7-8` | 4-7-8 | Wind Down |
| `CALM` | 5-5 | Coherent Balance |
| `SIGH` | 3-1-6 | Stress Reset |
| `AWAKE` | 4-2-4 | Quick Boost |

## Controls

**Menu:**
- **Dial:** Select breathing pattern
- **OK:** Cycle session duration (`2m`, `3m`, `5m`, `10m`, `MAX`)
- **Start:** Start session
- **Back:** Exit app

**During session:**
- **Dial:** Switch animation style live (`BLOOM`, `ORB`, `WAVE`, `LUNGS`)
- **Start:** Pause / Resume
- **OK:** Restart current breath cycle
- **Back:** Return to menu

## Privacy

Breathe sends no data anywhere. It has no network access beyond the BUSY Bar itself, no analytics and no account. Your settings stay on the bar.

## Build & Install

Requires Node 24 (`nvm use 24`) and BUSY Bar connected via USB.

```sh
npm install
npm run typecheck
npm run build
npm run app:install
npm run app:run
```
