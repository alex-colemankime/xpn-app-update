# WXPN app design system

A handoff for the team taking the app to the App Store and Google Play. It
describes how the interface is built today, which decisions the station has
already made, and where each piece lives in the code. Every value below is
taken from the source; when this document and the code disagree, the code
wins, and this document should be fixed.

See every screen, light and dark, on the screens page:
`design/screens/index.html`, also live at
<https://alex-colemankime.github.io/xpn-app-update/screens/>.

## 1. Binding client decisions

The station has signed off on these. Don't reverse them without asking the station first.

| Decision                                     | What it means in the code                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hearts take the album art's color            | A saved heart is colored from its artwork by `art-tint.js`: it picks the color that covers most of the artwork, a strong one before a weak one (or, with no color in it, its average grey), then moves its lightness until it has at least 3.4:1 contrast on every page, surface and bar color in that theme, and 3:1 on Listen's album color. It never uses the station orange. Until a color is known, the heart uses `--accent`.                                                                                                                                                                |
| Donate is at the top of every screen         | Phone: `.topbar-donate` in the header. Tablet and desktop: `.sidebar-donate` at the foot of the sidebar. Giving happens on xpn.org in the browser (App Review 3.2.2).                                                                                                                                                                                                                                                                                                                                                                                                                              |
| No progress bar or rewind on live radio      | The live player bar (`LiveBar` in `components/PlayerBar.jsx`) has play/pause, the song, its heart, volume and output, and nothing else. Only archived episodes have a scrubber (`.player-seek`) and the thin phone progress line (`.player-progress`).                                                                                                                                                                                                                                                                                                                                             |
| No glowing or pulsing dots                   | "Live" is a still dot and the word. Nothing pulses. The only looping animations are the connecting spinner (after 300ms), the skeleton shimmer, pull-to-refresh, the ringing alarm bell, and the label of the record on a key, which turns slowly while it plays (new, and not yet signed off).                                                                                                                                                                                                                                                                                                    |
| Orange is only for actions                   | `--action` (#d93e01, xpn.org's own button orange) and its tonal forms mark things to do or things that are on: giving, a switch, a checked box. The main key keeps out of it, so it never fights an album's color (next row). Selection and "where you are" (tab, station, view, day, filter) are marked in ink with `--select-ink` / `--select-fill`.                                                                                                                                                                                                                                             |
| One solid key leads each screen              | Listen live (`.hero-play`), Tickets and other `.primary-button`s and play/pause (`.player-play`) are solid. A key that plays is a record: grooves, and a paper label with the play mark in its middle (`.record-key`). Over an album's or a show's color it is pressed in that color (section 2.2); anywhere else it is smoky grey, and the other solid keys are `--key`, off black or off white. Donate stays a pale orange tonal pill (`--donate-fill` with `--donate-ink` text), so it never competes with them. The alarm's Snooze and an episode's play key at rest take the same tonal pair. |
| Choices are underlined words                 | Tabs, station switcher, settings choices, days of the week and concert quick filters are words. The chosen one is in ink with a 2px ink underline. Don't turn them into pills, chips or boxed segments.                                                                                                                                                                                                                                                                                                                                                                                            |
| Concerts are a ruled listing                 | Each concert is a row on the page between hairlines, as a venue's printed listing is: no cards, no banners. A WXPN Welcomes or Free at Noon show has a small credit in `--accent` over the artist.                                                                                                                                                                                                                                                                                                                                                                                                 |
| Neutral page, not cream                      | The page is `#f5f5f3` (light) and `#161513` (dark).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| The logo is one color, its w fainter         | As xpn.org draws it: ink on a light page, off white on a dark one, the w at 66% of it (`.station-logo-w`, `.wordmark-w`). Never orange.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Onboarding never sends people out of the app | `components/Welcome.jsx` has two steps: follow shows, then reminders for them. No step opens a browser.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| No stock template looks                      | No film grain, glows, heading icons, decorative labels over headings, gradient hero blocks or chip rows. The layouts borrow from radio's own documents: the program log (Recently played, with a column of play times) and the alarm read back as a sentence ("Wakes you at 7:00 AM on weekdays to WXPN").                                                                                                                                                                                                                                                                                         |

**Changed since, and not yet signed off (December 2026).** The station has
still to see these.

- **The main key** was solid orange. It now takes the color of the album it sits on, or is off black or off white where there is none. One that plays is a record pressed in that color: its grooves run under the words, and its play mark sits on a paper label with the station's name printed round it, which turns slowly while it plays.
- **Buttons** have a cover's corners (6px, were 12px).
- **An album's color** on Listen is as strong, and as light or dark, as the words on it allow. It was held to one quiet strength, so most songs came out the same brown.
- **The orange** was a coral (`#ef7149`), then a yellower one (`#ea7421`). It is now the one on xpn.org's own buttons (`#d93e01`), and words in it are a shade of xpn.org's links.
- **The logo's w** was orange. The logo on xpn.org is one color, its w fainter.
- **The dark page** was `#111111`. It is a touch lighter and warmer, to go with the light one.
- **The Hosts view** leads with who is on the air, then every host in black and white.
- **The app icon** is a gold record in a jacket, a stand-in until the station picks one.

Other principles that run through the code:

- **One loud thing per screen.** Secondary actions use a soft fill in the text color (`--soft-fill`) or plain words.
- **Every gesture has a button.** Press and hold, pull to refresh, pull a sheet down and double-tap the artwork all repeat something a visible control already does.
- **The main path is listen, identify a song, save it, find it again.** The album art always belongs to the song shown, and the stream controls and song controls have different labels.
- **Nothing shifts.** The chosen state keeps the same font weight, status lines keep their height, and placeholder rows match the real rows.

## 2. Tokens

Everything is in `styles/base.css`. Light values are on `:root` and
`:root[data-theme="light"]`. Dark values are on `:root[data-theme="dark"]`.
The app always sets `data-theme` (Settings › Appearance: Automatic, Light, Dark).

### 2.1 Color

| Token               | Light                  | Dark        | Used for                                                                                                                                          |
| ------------------- | ---------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--paper`           | `#f5f5f3`              | `#161513`   | The theme's own page color                                                                                                                        |
| `--paper-raised`    | `#ebebe8`              | `#23211f`   | The theme's own surface color                                                                                                                     |
| `--bg`              | `var(--paper)`         | same        | Page background; the header, the tab bar                                                                                                          |
| `--surface`         | `var(--paper-raised)`  | same        | Sheets, menus, search fields, the mini player on phones, Listen's stage until its album color is known. A show's sheet sets its own (section 2.2) |
| `--text`            | `#111111`              | `#f0f0ed`   | Ink                                                                                                                                               |
| `--muted`           | `#5c5c59`              | `#a2a29f`   | Secondary lines, resting tabs, icons                                                                                                              |
| `--border`          | `#dcdcd8`              | `#353330`   | Hairlines between rows, the edges of bars                                                                                                         |
| `--control-border`  | `#8a8a86`              | `#75726e`   | Edges of inputs, the Filters button, checkboxes                                                                                                   |
| `--accent`          | `#b93b0a`              | `#ff9670`   | Links, text buttons on hover, a saved heart before its tint loads, focus ring                                                                     |
| `--accent-strong`   | `#972f07`              | `#ffa585`   | Accent text on an orange-tinted fill (keeps 4.5:1)                                                                                                |
| `--action`          | `#d93e01`              | same        | The station's orange, as xpn.org's buttons have it: a switch that is on, a checked box, the alarm test while it plays                             |
| `--action-ink`      | `#ffffff`              | same        | Text and glyphs on `--action` (4.5:1)                                                                                                             |
| `--key`             | `#333331`              | `#e8e7e3`   | The main key: Tickets, a banner's action, an episode's key while it is in the player. Over an artwork's color, that color (section 2.2)           |
| `--key-ink`         | `#f3f2ee`              | `#2b2b29`   | Words on `--key`                                                                                                                                  |
| `--vinyl`           | `#4e4c49`              | `#66635e`   | A key that plays, where there is no artwork to take a color from (section 2.2)                                                                    |
| `--label`           | `#ecebe7`              | same        | Its paper label, and the words beside it                                                                                                          |
| `--label-ink`       | `#2b2b29`              | same        | The play mark on that label                                                                                                                       |
| `--raised`          | `#ffffff`              | `#2c2a27`   | The desktop player bar, the ringing alarm's banner, the show on air over Listen's color on wider screens, the sample notification in the welcome  |
| `--inverse-bg`      | `#1b1b1b`              | `#f0f0ed`   | Toasts                                                                                                                                            |
| `--inverse-text`    | `#f5f5f3`              | `#161513`   | Toast text                                                                                                                                        |
| `--inverse-accent`  | `#ff9670`              | `#b93b0a`   | A toast's action                                                                                                                                  |
| `--soft-fill`       | text at 7%             | same        | Secondary button fill; an icon button under the pointer; notes; a row while it is being held                                                      |
| `--soft-fill-hover` | text at 11%            | same        | Secondary button hover                                                                                                                            |
| `--select-ink`      | `var(--text)`          | same        | Where you are: tab, station, view, day, filter                                                                                                    |
| `--select-fill`     | text at 9%             | text at 12% | Behind the sidebar's current screen (half as strong under the pointer), the date range band                                                       |
| `--donate-fill`     | `#fec8b0`              | `#5d2712`   | Donate, Snooze, and every other tonal key: the station's orange, pale or deep                                                                     |
| `--donate-ink`      | `var(--accent-strong)` | same        | Text on `--donate-fill` (5:1)                                                                                                                     |
| `--key-tonal`       | `var(--donate-fill)`   | same        | A secondary tonal key (an episode's play at rest, alarm test hover)                                                                               |
| `--grabber`         | text at 30%            | same        | The 40 × 5px bar on top of sheets                                                                                                                 |
| `--scrim`           | `#0008`                | same        | The shade over the page behind sheets and menus                                                                                                   |

Under the pointer, a key takes 8% of its own ink: `color-mix(in srgb, var(--key), var(--key-ink) 8%)` for the solid ones, `color-mix(in srgb, var(--donate-fill), var(--donate-ink) 8%)` for Donate. A record takes 5% of its label. Under `prefers-contrast: more`, `--muted` and `--border` get darker in light mode (`#45463f` / `#8a8b83`) and lighter in dark mode (`#d2d1cb` / `#7a7c7c`) (`styles/states.css`). On the schedule's on-air row in dark mode, `--muted` is raised to `#adaeab` so it keeps 4.5:1 on the wash.

Hard-coded colors you can leave alone: the LIVE tag (`#d93d1e` with white), the live dot (`#ff5a36`) and the video length badge (black at 72%).

### 2.2 Color from the artwork

On Listen, the stage takes the album's color: the artwork, the song, the artist and the keys sit on one flat field of the cover's own hue. It starts under the show on air and ends under the last key. Each layer casts the same very light shadow on the next: the show on air on the color, and the color on the page above Recently played (`--shade` and `--page-shade`, `styles/listen.css`). The header, the station tabs, the show, the playlist and the page stay the station's. The field is as strong as the cover, up to a limit, and a little lighter for a light cover than for a dark one, so one song's never passes for the next one's; words on it keep their contrast at every setting. Yellows are a little lighter and fuller in the light theme, because a yellow that pale turns khaki. Two other surfaces, the player bar and a show's sheet, take a pale wash of what they show.

The key that plays, on any of these, is a record pressed in the same color, and fuller than the cover, as colored vinyl is: deep on a light page, lighter on a dark one, and always darker than its words. Its words are nearly white, with a trace of the color; its paper label has a little more of it. So it leads on every album and belongs to each, and nothing about it is quite black or white. A dark color made from a yellow, the stage's or the record's, leans to amber (`ambered()`): yellow darkens to a muddy olive on a screen.

The colors are worked out in script (`art-tint.js`), because some WebKit views don't recompute relative CSS colors when the artwork changes. A wash takes the artwork's hue and keeps the surface's own lightness (OKLCH), so text and hearts keep their contrast on it.

| Where                         | Variables                                                                                                            | Color (light / dark)                                                                                                                                                                                                                        | Set by                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Listen's stage (`.now-stage`) | `--field-light` / `--field-dark`                                                                                     | The cover's hue at lightness 0.82 to 0.885 / 0.265 to 0.34, by the cover's own, with its chroma up to 0.065 / 0.09 (yellows a little lighter and fuller in light)                                                                           | `artField()`; `screens/ListenScreen.jsx`            |
| Player bar                    | `--bar-light` / `--bar-dark`, plus `data-tinted`                                                                     | 26% / 24% of the tint into `--paper-raised`                                                                                                                                                                                                 | `washVars()`; `components/PlayerBar.jsx`            |
| Show sheet                    | `--show-light` / `--show-dark` (they replace `--surface`)                                                            | 12% / 14% of the tint into `--paper-raised`                                                                                                                                                                                                 | `washVars()`; `components/ShowDetail.jsx`           |
| Record                        | `--vinyl-light` / `--vinyl-dark`, `--vinyl-ink`, `--label`, `--label-ink` (the main key there takes the same colors) | The hue at lightness 0.44 / 0.54, a little darker where the words would miss 5:1, with 1.7 times the cover's chroma, at most 0.13; its words at 0.945 with chroma up to 0.03, its label at 0.93 with up to 0.05, and the mark on it at 0.27 | `artRecord()`, `recordVars()`; `styles/buttons.css` |
| Hearts                        | `--tint-light` / `--tint-dark`, plus `data-tinted`                                                                   | The full tint                                                                                                                                                                                                                               | `styles/buttons.css`, `.saved[data-tinted]`         |

The stage, the player bar and their keys ease from one song's color to the next over `--dur-room` with `--ease-in-out`, and keep the last color while the next cover is read (`useHeldTint`). With no artwork, the stage is plain `--surface` with the station's name lettered on it. Changing theme (`data-theme-switch`) is instant. `tests/art-tint.test.mjs` covers the stage's color, the contrast of words and hearts on it and of hearts on the washes, and that on any cover the record's words keep 4.5:1 (on the vinyl, on its grooves and under a pointer) and its play mark 7:1.

### 2.3 Type

The typeface is Figtree Variable (`@fontsource-variable/figtree`), falling back to the system font. The root stays at 16px, so rem units follow the reader's text size. Body text is 17px.

| Token              | Size             | Leading    | Tracking | Use                                                        |
| ------------------ | ---------------- | ---------- | -------- | ---------------------------------------------------------- |
| `--text-display`   | 2rem (32px)      | 1.1        | -0.025em | Screen title on wider screens (`h1`)                       |
| `--text-title`     | 1.5rem (24px)    | 1.15       | -0.02em  | Sheet title, concert day heading, the ringing alarm's time |
| `--text-heading`   | 1.25rem (20px)   | 1.25       | -0.015em | Section headings, empty-state titles                       |
| `--text-body`      | 1.0625rem (17px) | 1.4        | (none)   | Rows, reading text, buttons                                |
| `--text-secondary` | 0.9375rem (15px) | (inherits) | (none)   | The line under a row's title, details                      |
| `--text-caption`   | 0.8125rem (13px) | 1.35       | 0.01em   | Labels, badges, tab names, fine print                      |
| `--text-numeral`   | 2.25rem (36px)   | (inherits) | -0.03em  | The alarm's time in Settings                               |

Weights: `--weight-regular` 400, `--weight-semibold` 600 (names, labels), `--weight-bold` 700 (titles, main action). Four places sit outside the scale on purpose. The song title on Listen (`.now-info h2`) is `clamp(2rem, 9.5cqi, 2.75rem)`, sized by the stage's width, at weight 800, leading 1.02; a title over 32 letters is set at 82% of that and one over 46 at 70%. Listen live's words (`.hero-play`) are at 800 to go with it, `--text-heading` and smaller only where the key is narrow, down to 0.9rem. The station's name in place of missing artwork (`.station-art`) is as large as its letters allow, up to 6.5rem, at 800. The station mark (`.station-mark`) is 1.375rem at 800. Figures that should line up use `font-variant-numeric: tabular-nums`.

The name of a song, an artist, a show or a host wraps to a second line rather than being cut short. Only the player bar and a notice, which are one line high, end one in an ellipsis: the whole name is a tap away.

### 2.4 Spacing, radii, layout sizes

Spacing is on a 4px grid. Use 2px only between two lines of text that belong together, such as a title and the line under it.

| `--space-1` | `-2` | `-3` | `-4` | `-5` | `-6` | `-8` | `-10` | `-12` |
| ----------- | ---- | ---- | ---- | ---- | ---- | ---- | ----- | ----- |
| 4px         | 8px  | 12px | 16px | 20px | 24px | 32px | 40px  | 48px  |

| Radius          | Value | For                                                                                     |
| --------------- | ----- | --------------------------------------------------------------------------------------- |
| `--radius-s`    | 6px   | Covers, thumbnails, badges, menu items, and every button                                |
| `--radius-m`    | 12px  | Search fields, menus, toasts, cards, the sidebar's rows, Listen's card on wider screens |
| `--radius-l`    | 20px  | Top corners of sheets, the welcome card                                                 |
| `--radius-full` | 999px | Donate, brief toasts, switches, grabbers                                                |

A corner inside another corner is smaller by the gap between them. The artwork on Listen is nearly square-cornered (2px) on purpose, like a print, and a button's corners follow a cover's. Round things are round for a reason: the mini player's play key is a record.

| Layout token                   | Value                                                                                                      |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `--player-h`                   | 4.75rem (the player bar, and the mini player on phones)                                                    |
| `--tabbar-h`                   | 4.1875rem (phones; 0 elsewhere)                                                                            |
| `--foot`                       | What those and the home indicator take at the foot of the screen, 0 while the player bar is aside          |
| `--sidebar-w`                  | 232px (190px at 768–1000px, plus a camera’s inset there; 0 on phones)                                      |
| `--page-gutter`                | `clamp(28px, 3.5vw, 56px)`, 28px at ≤1200px, 20px at ≤767px                                                |
| `--page-max`                   | 1376px                                                                                                     |
| `--edge-left` / `--edge-right` | The larger of the gutter and the safe-area inset on that side (beside the sidebar, the left is the gutter) |

### 2.5 Motion

| Token            | Value                                            | For                                                   |
| ---------------- | ------------------------------------------------ | ----------------------------------------------------- |
| `--dur-press`    | 100ms                                            | Feedback under a finger (scale, the heart press)      |
| `--dur-quick`    | 150ms                                            | Colors, fills, switches, toggles                      |
| `--dur-menu`     | 180ms                                            | Menus opening, the mini player stepping aside, toasts |
| `--dur-song`     | 450ms                                            | A new song fading in (`song-in`)                      |
| `--dur-room`     | 800ms                                            | Listen's album color and the player bar's wash        |
| `--dur-sheet`    | 500ms                                            | Sheets rising, on the spring                          |
| `--ease-out`     | `cubic-bezier(0.2, 0.8, 0.2, 1)`                 | Most movement                                         |
| `--ease-in-out`  | `cubic-bezier(0.65, 0, 0.35, 1)`                 | Color changes, the hold fill                          |
| `--spring-sheet` | `linear(...)`, critically damped, 0.35s response | Sheets; `motion.js` runs the same spring for gestures |

Closing is faster than opening: menus close in 120ms, toasts leave in 120ms (180ms before they are removed, `LEAVE_MS` in `Toast.jsx`), and phone menu sheets slide away in 240ms. A press scales to 0.96, and Listen live's shadow closes up under it. Tabs change instantly, except on Android, where they fade through (90ms out, 150ms in starting at 60ms, from scale 0.98). The tab change never slides sideways.

### 2.6 Layers

| Token           | Value | What                                                   |
| --------------- | ----- | ------------------------------------------------------ |
| (sticky, local) | 1     | Sheet headers, concert day headings                    |
| `--z-sidebar`   | 20    | Tablet and desktop sidebar                             |
| `--z-banner`    | 25    | Ringing alarm banner (sticky)                          |
| `--z-bars`      | 30    | Player bar, tab bar, status-bar scrim, pull-to-refresh |
| `--z-toast`     | 90    | Toasts                                                 |
| `--z-skip`      | 100   | Skip link                                              |

Dialogs and popovers use the browser's top layer, so they sit above all of these.

## 3. Components

The shared building blocks are in `ui.jsx`: `Modal`, `Segmented`, `Empty`,
`SkeletonList`, `SearchField`, `ChoiceSetting`, `Switch`, `Art` (which falls back to the
station art if an image fails), `Wordmark` and `PromptLink`.

### Shell

**Header with Donate** (`TopBar`, `components/Navigation.jsx`; `styles/layout.css`). Phones only. From left to right: the station logo (`StationLogo`, 76–92px wide), Donate, and a 44px Settings key that opens Settings and closes it again. The header is 64px plus the top safe area, with a hairline under it. On Listen, Shows and Favorites the hairline is hidden, so the screen's tabs hang straight from the header. Donate is a 44px-tall link holding a 34px pill (`--donate-fill` / `--donate-ink`, 15px bold). On press it scales to 0.97 and the fill takes 8% of the ink. Its accessible name is "Donate to WXPN (opens in a new tab)".

**Tab bar** (`TabBar`; `styles/layout.css`, `styles/states.css`). Phones only. Listen, Shows, Videos, Concerts and Favorites. Videos and Concerts appear only when `features.js` turns them on. Each tab has a 21px glyph over a 13px semibold name, in `--muted`. The current tab turns `--select-ink` and its glyph switches to the filled version (icon name + `F`), so the current tab is never shown by color alone. Names stay on one line and are capped at `min(1em, 3.6vw)`.

**Sidebar** (`Sidebar`; `styles/layout.css`). 768px and up. The logo (116px wide), the screens as 48px rows (the current one on `--select-fill`, in ink with its glyph filled), then Settings and a tonal Donate block at the bottom.

**Mini player and player bar** (`components/PlayerBar.jsx`; `styles/player-bar.css`, `styles/archive.css`). On tablet and desktop it is a bar on `--raised` under the content. Its ends line up with the page's content edges (`--bar-inset`). It holds play, the song (50px art, title and artist at 15px), the heart, and at the far end the volume (`.slim-range`, a slim range with a 4px track that fills in ink, 104px wide, 84px at ≤1000px) and Play on another device (the AirPlay or Cast glyph). On phones it is the mini player: full width above the tab bar on `--surface`, with the song first, then Play on another device, then play. When there is no artwork it shows the station mark: its short name, lettered as the logo is, on a quiet fill. Play (`.player-play`) is the whole record, small: a 48px disc with its grooves and a label about half as wide (26px), as on a 45, which the play mark fills (`.record-key`), in the artwork's color as the bar is. While connecting, its words say "Connecting…" and a spinner replaces the glyph only after 300ms. While Listen's big controls are on screen, the bar steps aside at every width (30% down, faded, over `--dur-menu`); an episode's mini player stays. The bar takes a pale wash of the artwork (section 2.2). Episodes add a scrubber and a close key; live radio never gets either.

**Status-bar scrim** (`components/StatusScrim.jsx`). Once the page scrolls, the page color blurs in under the phone's status bar. With reduced transparency it is a solid band instead.

**Screen heading** (`.toolbar`, `styles/controls.css`; Listen's `.listen-heading`, `styles/listen.css`). The top of every screen is the same line: its title, its views, then its search at the far end, on a hairline. Up to 1200px the views go under the title. On phones there is no title, since the tab names the screen: the views hang from the header, then the search.

### Choices

**Segmented tabs** (`Segmented`, variant `tabs`; `styles/controls.css`). Switches between views of a screen (for example Shows: schedule, all shows, hosts, archive) and between stations on Listen (`.station-switcher`). Words at 17px semibold, at least 44px tall (48px for the station switcher on wider screens), on a hairline. The current one is in `--select-ink` with a 2px ink underline. Each is `aria-pressed` inside a labeled `role="group"`. On phones they run edge to edge and scroll sideways.

**Underline choices** (`.choices`, `styles/controls.css`; `Segmented` variant `words`, `ChoiceSetting`). For a setting with a few options (station, snooze length, theme). A row of words 20px apart, muted at rest. The chosen one is in ink with a 2px underline drawn 8px from the bottom (`::after`). No boxes, no fills.

**Day pickers** (`.choices.days`: the schedule's days, and the alarm's). The same words and underline. The seven days share one row on every phone, at most 22rem wide, closing up as it narrows; only very large text wraps them. On the schedule, today stays in ink even while another day is chosen.

**Concert quick filters** (`.choices.quick-filters`, `styles/concerts.css`). The same again, 15px semibold, in a row that scrolls sideways and fades at the end only while there is more to scroll. **Filters** (`.filters-button`) is an outlined 44px key that fills with ink when any of its filters is on, with its count in a badge of the page color. Inside the filter sheet, checkboxes (`.filter-box`, 22px) fill with `--action` when on. The date range calendar (`components/RangeCalendar.jsx`) marks the chosen range with a `--select-fill` band, and its first and last days as ink circles.

**Switch** (`Switch`; `styles/settings.css`). 45 × 27px. Off is `--muted` with a `--bg` knob. On is `--action` with an `--action-ink` knob, moved 18px. Its hit area extends to at least 44px. It has `role="switch"` and `aria-checked`.

### Buttons

| Kind        | Class                      | Anatomy and size                                                                                                                                                                                                                                                                         | Tokens                                                                                     |
| ----------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Primary     | `.primary-button`          | Min height 48px, padding 12 × 24px (12 × 16px on phones), 17px bold, `--radius-s`                                                                                                                                                                                                        | `--key`, `--key-ink`; hover takes 8% of the ink                                            |
| Record key  | `.record-key`              | A key that plays (Listen live, the player's, an episode's; `components/RecordKey.jsx`): a round paper label with the play or pause mark and the station's name round it (`styles/record-print.svg`), and a record's grooves running out from it under the words (`styles/record.svg`)    | `--vinyl`, its words in `--vinyl-ink`; `--label` for the label, `--label-ink` for the mark |
| Listen live | `.now-controls .hero-play` | A record key that fills its row, min height 48px, 14 to 20px at 800 by its own width, so "Connecting…" is whole on a 320px phone and the record stays put whatever the words; where the key is narrow (phones under 375px, and wide windows up to 840px tall) its label is smaller, 30px | The same record, on `--shade`                                                              |
| Hero keys   | `.hero-key`                | 44 × 48px: heart, the song's "…" menu, Play on another device; plain glyphs in ink, soft fill on hover; one row with Listen live from 320px, and under it, together, at the largest text sizes (`.hero-keys`)                                                                            | `--text`, `--soft-fill`; a saved heart in its tint                                         |
| Secondary   | `.secondary-button`        | Min height 44px, padding 12 × 16px, 17px semibold, no outline                                                                                                                                                                                                                            | `--soft-fill` / `--soft-fill-hover`                                                        |
| Text        | `.text-button`             | Min height 44px, 15px semibold, muted; `--accent` on hover                                                                                                                                                                                                                               | `--muted`, `--accent`                                                                      |
| Icon        | `.icon-button`             | 44 × 44px circle, muted; on hover, a soft fill and `--accent`                                                                                                                                                                                                                            | `--muted`, `--soft-fill`                                                                   |
| Watch       | `.watch-button`            | 44px, `--radius-s`, outlined in ink with no fill, so Listen live stays the one solid key; never orange                                                                                                                                                                                   | `--text`; `--soft-fill` on hover                                                           |
| Round key   | `.round-key`               | 34px circle, accent outline; filled with `--action` while its sound plays (alarm test)                                                                                                                                                                                                   | `--accent`, `--action`                                                                     |
| Episode key | `.episode-key`             | 28px pill inside an episode's row: a play mark with its length or the time left; solid while its episode is in the player                                                                                                                                                                | `--key-tonal`, `--accent-strong`; `--key`, `--key-ink`                                     |

All of them are dimmed to 0.6 when disabled and show the focus ring described in section 5. On press they scale to 0.96.

**Listen live** (`styles/listen.css`) has the song title's weight and lies over the album's color on the same light shadow as the show on air. It is a record pressed in the album's color, not a black one, which was too hard on the page, nor a pale one, which stopped looking like a record. What makes it read as one, in order: a strong color with a pale paper label on it; fine grooves, all alike, a line every 2px, with a clean gap after each song; and one light that catches them at one o'clock and seven, clear of the words. The drawing is never scaled, so every line falls on whole pixels. The label carries an ordinary play mark with WXPN 88.5 FM PHILADELPHIA printed round it. That print is what turns while the station plays (once in 8 seconds), as on a turntable, where the light stays put; it stops where it is while connecting and when paused, and never turns with reduced motion. No orange on it, which fights most covers. When the stream has trouble, the line under the keys says why, and the page moves up just enough to show it above the tab bar.

### Rows

**Track row** (`components/TrackRow.jsx`; `.track-row`, `styles/lists.css`). Used for Recently played and saved songs. Everything except the heart is one button that opens the song's sheet. Press and hold opens the same sheet. Anatomy: an optional time column (`.track-time`, 3.9rem, tabular 15px semibold muted), 46px art, the title (17px semibold, up to two lines), then the artist and time line (15px muted), and the heart (an `icon-button`). Rows are separated by hairlines. Long lists use `content-visibility: auto` with a 72px intrinsic height.

**Schedule row** (`.schedule-row`, `styles/shows.css`; `screens/ShowsScreen.jsx`). An hours column (4.25em, 4em on phones, so "midnight" fits at any text size), 65px art (47px on phones), the show name in semibold, the host, and a description (hidden on phones). The show on air now gets a 40% `--donate-fill` wash that extends 12px past each side as box-shadows, so nothing in the row moves. Screen readers hear "On air now"; there is no visible label.

**Setting rows** (`styles/settings.css`). `.setting-row`: min height 52px, hairline above, name at 17px, value at 15px muted (inline for "Alarm volume 70%"), sliders (`.slim-range`, as the player bar's) 135px wide (115px on phones) and 44px tall. `.alert-row`: a name with what it does under it, and a switch. `.setting-choice`: a name, then underline choices. A row that leaves the app for a web page ends in ↗; one that opens something in the app ends in a chevron.

**Host and show rows** (`components/HostSheet.jsx`, `styles/hosts.css`). `.host-show` is a grid of 56px art, the text, and a chevron, at min height 72px with a hairline under it. `HostLine` turns each host name in a show's sheet into a link to that host's sheet. `.archive-row` (`styles/archive.css`) is a broadcast in a show's list. Its hairline is inset with a background gradient, so the 12px hover fill can reach past the text. Its fills are ink over whatever it sits on, so in a show's sheet they take the sheet's color. `.show-on-air` is the "On air now" row in a show's sheet. It plays the live station and never looks like an episode's Play.

### Overlays

**Sheets and modals** (`Modal` in `ui.jsx`; `styles/show-page.css`, `styles/responsive.css`, `styles/gestures.css`). Built on the native `<dialog>`, which provides the focus trap, Escape and the backdrop. On wider screens a sheet is a 570px side panel that slides in 48px from the right. On phones it is a bottom sheet with `--radius-l` top corners, a grabber, and a maximum height of the viewport minus 40px and the top inset. The header is sticky, holding the title (24px bold) and the Close key. The body padding is 24px. The backdrop is `--scrim` with a 3px blur. When a sheet opens, focus moves to its title; when it closes, focus goes back to what opened it. **Drag to dismiss** (`hooks/useSheetDrag.js`, phones only): the sheet follows the finger one to one from its header, or anywhere once it is scrolled to the top. Letting go closes it if the throw would carry it past half its height, or if it is past 28% of its height (at least 96px) and not moving up. Moving up faster than 300px/s always springs it back. The backdrop fades as `--sheet-pull` goes from 0 to 1, and a haptic tick marks the point where letting go would close it. Show sheets take the show's wash, and routed sheets step back with Android's Back. A short sheet (`.card-dialog`: the welcome, a new version) is a centered 600px card on wider screens. A sheet's actions (`.sheet-actions`: the welcome's, a new version's, Concerts › Filters) stay pinned to its bottom in a ruled bar, clear of the home indicator, with the main key at the end.

**Menus** (`components/HoldMenu.jsx`, `hold.js`, `components/MenuItems.jsx`; `styles/menus.css`, `styles/gestures.css`). Press and hold for 450ms (within 10px of the start point) on a song, show, episode, concert or video. While held, the row sinks to 0.98 on `--soft-fill`, and the menu arrives with a haptic. The menu is a bottom sheet, at most 480px wide and centered, with a grabber, opening on the sheet spring. On wider screens, a menu that knows what opened it (`data-hangs`) hangs from that element through CSS anchor positioning, or stands over it where there is no room below (`data-above`, set in code); on a phone held sideways (a window 500px tall or less) every menu is still the sheet, since a hanging one would run off the screen. Don't let CSS choose the side (`position-try`): on iOS 26.0 a menu that has it never finishes opening, and the shade behind it blocks the app (`tests/menus.test.mjs` guards this). It has a head (`.popover-menu-head`: 44px art, title, muted line), then items at 48px with their glyph at the end. Every choice in it also exists as a button somewhere else. Other popover menus (sleep timer, add to calendar) are the same sheet on a phone; on wider screens they are 240px or more, on `--surface` with a 1px border, and grow from their corner in 180ms.

**Toasts** (`components/Toast.jsx`, `toast.js`; `styles/notices.css`). The page's colors turned around (`--inverse-bg` / `--inverse-text`), rising from just above the player. A **brief** toast (under 40 characters) is a 40px pill sized to its words, slightly glassy, and stays 2s (3s with an action). A **bar** toast is up to 440px wide, with optional 36px art or an icon, a title and a line, and one action in `--inverse-accent`. It stays 3s, or 4.5s with an action. Dismiss is there for screen readers and keyboards, and shows when it has focus. Toasts are announced through `role="status" aria-live="polite"`, and an open sheet carries its own `Toast inModal`.

### Banners and notices

**Station banner** (`components/StationUpdates.jsx`; `styles/station-updates.css`). A message from the station across the top of every screen: a band with a 15% `--action` wash, 15px semibold text (up to four lines), a compact `--key` key (36px drawn, 44px hit area), and a close key. On phones, a member-drive Donate key in the banner is hidden, because the header's Donate is right above it.

**Live banner** (`.station-banner[data-kind="live"]`). When there is a live video, the band turns to ink (like an ON AIR light), the whole band becomes the button, it carries a small red LIVE tag with a still white dot, and "Watch" sits at its end. On Listen it also appears as a **live card** (`.live-card`), and on phones that card is an edge-to-edge band under the station tabs.

**On-air row** (`components/OnAir.jsx`; `.on-air`). The show on air, above the artwork on Listen: its art (56px, 42px on phones), "On air until 4pm", its name and who hosts it. A band with no color of its own, so the album's under it is the screen's one field of color, and its lower edge casts a very light shadow on that color (an inset shadow on `.now-stage`). On phones it is on the page, like the station tabs, and with no show (XPN2, Homegrown) the tabs cast the shadow. On wider screens it is the `--raised` top of the stage's card. It opens the show's sheet; during the show's live video it names the session and offers Watch.

**Alarm banner** (`components/AlarmBanner.jsx`; `styles/alarm-banner.css`). A sticky bar at `--z-banner` on `--raised`: a ringing bell in `--donate-ink`, the time it went off at 24px bold tabular, then Snooze (tonal, the big target) and Dismiss (outlined), 12px apart. On phones the two keys sit side by side at equal width, 50px tall. The bell stops ringing under reduced motion.

**Offline notice** (`components/OfflineNotice.jsx`). A plain `--surface` line with `role="status"`.

### States

**Empty states** (`Empty` in `ui.jsx`; `.empty-state`). A 32px icon in `--muted`, a 20px semibold title, a muted line (at most 410px wide), then either a secondary button or a link to another screen ("Go to Videos ›").

**Skeletons** (`SkeletonList` in `ui.jsx`; `styles/states.css`). Placeholder rows shaped like the list they stand in for (46px art, lines at 62% and 38% width), with a 1.4s shimmer, inside `role="status"` with a hidden label. They are used so a list never replaces a line of text.

**Errors**. `.screen-error` replaces a single screen that failed. `.app-error` (`error-boundary.jsx`) replaces the whole app.

### Cards and listings

**Hosts** (`components/Hosts.jsx`; `styles/hosts.css`). Who is on the air now leads, in the view's only color: one host's photo beside their name, or two or three photos across the row over the names. The names are set as the song's title is on Listen, up to 2.75rem, and smaller when a long one needs it. Under them, the show and when it ends, then who is next, in one line. Every host follows by name in black and white, which makes one set of photos taken in many places: three to a row on phones, two on the narrowest, more where there is room. A tile is a square portrait with the face a third of its height (`tools/face-square.mjs`), the first name over the rest, and their main show, or the one a search found them by. A host with no photo has their show's artwork.

**Show cards** (`components/ShowCard.jsx`; `styles/lists.css`). A cover (`--radius-s`, aspect 1.5 on desktop, 1.1 at ≤1200px, 1.35 on phones, square in All shows on phones), then the name (17px semibold) and host or time (15px muted). The cover zooms to 1.04 on hover. Grid: 4 columns, 3 at 768–1000px (All shows), 2 on phones.

**Concert listing** (`components/ConcertRow.jsx`; `styles/concerts.css`). Grouped under a day heading ("Today Oct 18": the word in bold ink, the date muted, 24px). On phones the heading sticks to the top and gets a hairline only while it is stuck. From 768px it moves into a 10rem column beside the day's concerts. Each concert is a row between hairlines: "WXPN Welcomes" or "Free at Noon" as a 13px credit in `--accent` when it is one of the station's own, the headliner (17px semibold), "with" and the supporting acts (two lines at most), then venue, town and age limit, with the heart at the top right. Tapping a row opens its sheet: the photo (no taller than 33dvh or 320px), the date, Tickets as a full-width primary button, then Add to calendar, Share and Save as plain words with glyphs.

**Video cards** (`components/VideoCard.jsx`; `styles/videos.css`). The whole card plays the video, so there is no play badge. A 16:9 thumbnail with a length badge, then the title (two lines), the detail, and the date. On phones each one is a row (136px thumbnail beside the text). From 640px they form a grid with a 232px minimum column. The newest video is a hero card: full width, then at 900px and up, two columns with the title at `--text-display`.

### App icon and launch screen

The icon is drawn in `brand/app-icon.svg`, and `node tools/app-icon.mjs` writes it at every size. A pressing in its jacket: gold vinyl, an olive cloth jacket with a mint edge, the logo in cream with a yellow w. It is a stand-in until the station picks one. A song, show or episode with no picture of its own takes the same drawing (`public/icons/station-art.jpg`). Notifications and the status bar allow one color: `ic_stat_wxpn.xml`.

The launch screen is the logo alone, in the middle of the page's color, light or dark with the phone (the same tool). Android has to be told its name (`res/values/styles.xml`), or it shows its own robot.

The stations' tiles in a car are the same logo and lettering in ink on the light page (`tools/car-art.mjs`).

### Home screen widget

`widget.js` (the data, from `widgetNowPlaying()`), `ios/App/WXPNWidget/WXPNWidget.swift`, and `android/app/src/main/java/org/xpn/wxpn/WxpnWidget.kt` with `android/app/src/main/res/layout/wxpn_widget.xml`. It shows the song's art, title and artist (or the episode's), the WXPN show on air, and play/pause, which opens the app to play or pause: the app's main key on Android, a white glyph in the glass pill on iPhone. Where there is room it also lists the three streams, the one playing underlined. On Android it is a card in the app's colors for the phone's theme, with a pale wash of the artwork. On iPhone it is the cover itself, darkened by its own deep color under white words, in either theme. It is shown on the screens page under "Home screen widget" (`tools/widget-screens.mjs`).

## 4. Layout

| Width                     | Shell                                                       | Gutter                                        | Notes                                                                                                                      |
| ------------------------- | ----------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| ≤ 767px (phone)           | Header, tab bar, mini player; no sidebar (`--sidebar-w: 0`) | 20px, or the safe area if larger (`--edge-*`) | Sheets and menus become bottom sheets; screen titles are visually hidden (the tab names the screen); tabs run edge to edge |
| 768–1000px (small tablet) | Sidebar 190px, player bar                                   | 28px                                          | Listen in one column; All shows in 3 columns; volume slider 84px                                                           |
| 1001–1200px               | Sidebar 232px                                               | 28px                                          | Listen in two columns (the stage, then Recently played)                                                                    |
| > 1200px (desktop)        | Sidebar 232px                                               | `clamp(28px, 3.5vw, 56px)`                    | Content max 1376px, centered                                                                                               |
| ≤ 500px tall (sideways)   | Sidebar with 44px rows, an 80px logo or none; player bar    | As its width, or the safe area if larger      | Settings and Donate stay in sight, menus stay bottom sheets, a video's picture fits the height                             |

Breakpoints are defined in `styles/layout.css` and `styles/responsive.css`, with a few local ones: videos at 640 and 900px, and `@media (min-width: 768px)` for concert day columns and for 900px-wide list columns on Concerts and Favorites. The artwork on Listen is sized against the window's height (`--stage-room`), so Listen live usually stays in view: the height less 474px of measured chrome on wider screens, and on phones 343px and the song's name and artist as tall as they are (`--song-h`, so one that takes a second line takes it from the artwork and Listen live stays put), plus any banner and safe areas, and the taller row on the air while a live video is on (`--live-row`: 42px and 36px). The stage never drops below 340px on wider screens, nor the artwork below 60% of the width on a phone (240px at most): past that the picture leads, and Listen live is a short scroll below. The album's color runs edge to edge on phones, where it ends at the tab bar on most of them, and is a `--radius-m` card on wider screens. Listen live and its three keys share one row down to a 320px phone. Never put a container, transform or filter on the stage or on the row of keys: the sleep timer's and the song's menus are inside them, and on phones without popovers (iOS 16, Android web views before 114) the menu would open inside the stage instead of at the foot of the window. When a header, tab or row above or below it changes height, measure those numbers again.

**Safe areas.** Use `var(--safe-area-inset-*, env(safe-area-inset-*))` everywhere. Capacitor 8 sets the variable on Android (edge to edge, which Android 15 and 16 require), and iOS and browsers fall back to `env()`. A band that runs edge to edge keeps its words at `--edge-left` / `--edge-right`. An iPhone held sideways needs 62px at both ends, whichever has the camera: the sidebar grows by it, and sheets (`--sheet-left` / `--sheet-right`) and the watch page (`--watch-left` / `--watch-right`) keep their words clear too. In a browser, the launch-time insets from `fixed-insets.js` keep the artwork from resizing when Safari's toolbar collapses; the phone apps use the live ones, which iOS can give after the page has loaded. Bottom padding and `scroll-padding` leave room for the tab bar, mini player and home indicator.

## 5. Accessibility conventions

- **Names.** Every icon-only key has an `aria-label` ("Close", "Settings" / "Close settings", "Clear Search…", "Volume", "Close the episode and return to the station"). External links say "(opens in a new tab)". Row buttons add a hidden context line ("Open Listen live:", ", WXPN"). Choices use `aria-pressed` inside labeled groups. The current screen uses `aria-current="page"`. On phones `h1`s are `.sr-only`, so every screen still has a heading. Status lines and toasts use `role="status"`.
- **Never color alone.** The current tab fills its glyph. Under `forced-colors` the current tab, the chosen choice, switches and the main keys get `Highlight` outlines or borders (`styles/states.css`). Links in running text are underlined.
- **Reduced motion.** A global rule in `styles/layout.css` turns off transitions, animations and smooth scrolling. On top of that, the busy spinner, heart bloom, heart press, pull spinner, alarm bell, view transitions, press scaling and hold scaling each have their own off switch. `motion.js` exposes `reduced()` for gestures. `prefers-reduced-transparency` removes the blur from the scrim and brief toasts.
- **Text size.** All sizes are in rem, and the root stays at 16px. On iPhone, `text-size.js` reads the system Text Size at launch and on resume, and applies it through `@capacitor/text-zoom`. Android passes its font size to the web view itself. Layout widths that depend on text use em (the schedule's hours column), badges grow with their text, tab names are capped, and `prefers-contrast: more` darkens `--muted` and `--border`.
- **Focus.** `:focus-visible` shows a 2px `--accent` outline at a 4px offset. Inside rows that clip their paint, the offset is -2px. Search fields show the ring on `:focus-within`. There is a skip link. Sheets focus their title (which shows no ring) and return focus when they close. Popover menus move focus to their first item. Hold menus return focus to what opened them.
- **Targets.** Everything you can press is at least 44px, using `::after` hit areas where the drawn control is smaller (switch, toast action, banner action).

## 6. Verifying changes

1. **`npm run check`** runs lint, Prettier, the `node:test` suites in `tests/*.test.mjs` (including `art-tint.test.mjs` for Listen's album color and for contrast on it and on the washes, and `gestures.test.mjs`), and a build. CI runs the same.
2. **`npm run e2e`** builds the app and runs Playwright (`tests/e2e`) on a Pixel 7 profile and a 1440 × 900 desktop: `app.spec.mjs`, `gestures.spec.mjs`, and `a11y.spec.mjs` (axe, WCAG 2.1 A/AA, in light and dark, at both sizes, covering sheets and panels).
3. **The screens page.** `node tools/capture-screens.mjs [shot ...]` retakes the shots from a build with `VITE_SHOW_SAMPLES=true`, served at `SCREENS_BASE_URL`. Times are frozen to Tuesday 2026-10-20 at 3:02pm Eastern, with World Cafe on air. The concerts are xpn.org's for that week; the station takes past ones down, so the fullest of the coming four weeks now stands in. Phone shots are 402 × 874 @2x (the app as an iPhone 18 Pro runs it, with its status bar drawn on), desk shots 1440 × 900, plus tablet sizes, in light and dark. It writes PNGs to `screens-out/`. The Screens workflow (`.github/workflows/screens.yml`) publishes them, and they are stored in `design/screens/img` as WebP. Compare before and after for every screen you touch, in both themes. `tools/store-shots.mjs` frames the store shots (light only) and draws the card a link to the preview shows (`public/share-card.jpg`), and `tools/lock-screens.mjs` / `tools/widget-screens.mjs` render the lock-screen and widget sections.
4. **Devices.** Follow `docs/device-testing.md` for the checks only a real phone can show: background audio, notifications, links, the car, and how the system treats the app.

When you change a token, check the hearts and washes against `GROUNDS` in `art-tint.js`. That list repeats the light and dark page, surface and raised colors, and has to be updated with them.
