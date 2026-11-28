# Design system: Cursed Focus PDA

Look: a monochrome green-grey LCD inside a chunky plastic PDA shell. Everything is drawn with CSS variables defined in `src/styles/tokens.css`. Never hard-code colors in components.

## Tokens
```css
:root {
  --lcd-bg: #b7c28f;      /* screen background */
  --lcd-ink: #1d2616;     /* text and pixels */
  --lcd-dim: #6f7d52;     /* secondary text, disabled */
  --lcd-shade: #8f9c6b;   /* subtle panels, scanlines */
  --case-body: #2e2e36;   /* device shell */
  --case-edge: #1a1a20;
  --btn-face: #4a4a55;
  --font-pixel: "VT323", monospace;
  --px: 4px;              /* base spacing unit */
  --glitch-intensity: 0;  /* set per haunt tier */
}
```
Only one hue (green-grey) on the screen. No gradients, no extra accent colors.

## Typography
- Font: VT323 via `@fontsource/vt323` (open license).
- Sizes: 20px body, 28px headings, uppercase for status messages.

## Components
- **Device shell:** rounded rectangle, thick bezel, a few decorative hardware buttons.
- **Screen:** fixed aspect ratio, inset shadow, faint scanlines using `--lcd-shade`.
- **Task row:** `[ ] title  DUE IN 6H` (relative label; overdue rows show `2H OVERDUE`). Ghost rows show a small ghost icon.
- **Ghost sprite:** inline SVG on a 16x16 grid, original design, cute (round eyes, wavy bottom).
- **Status bar:** ghost count, haunt level bar, focus streak.
- **Demo panel:** outside the device, clearly labeled `DEMO MODE`, three buttons plus Reset.
- **Hardware buttons:** large and clickable, with a pressed state and a beep.

## Haunt tiers (driven by `data-haunt-tier` on the root container)
| Tier | Effect |
|---|---|
| 0 | Clean screen, no effects |
| 1 | Occasional 1px text jitter, one faint ghost drifts across |
| 2 | Gentle LCD flicker (inverted frame now and then), row tearing on one line |
| 3 | Screen filled with ghost sprites, text shakes, scanlines stronger |

`--glitch-intensity` goes 0, 0.3, 0.6, 1 and animations read it.

## Safety and accessibility
- No flashing faster than 3 times per second (photosensitivity).
- Respect `prefers-reduced-motion: reduce`: disable flicker and shaking, keep a static visual change instead.
- Text contrast `--lcd-ink` on `--lcd-bg` must stay readable at every tier.
- All buttons reachable by keyboard with a visible focus ring.
- Mobile first: the device scales down to a 360px wide viewport.
