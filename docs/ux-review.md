# Pre-ship UX review, January 2027

A page-by-page, section-by-section read of the app as it stands on `main`
after PR 43 (flow polish), with PR 44 (glass tab) and PR 41 (YouTube) looked
at alongside. Every screen was read in its code and in the Screens workflow's
shots, light and dark, at phone, tablet and desk sizes.

Each item is marked:

- **Fixed here**: changed in this branch.
- **Recommend**: a change I'm confident in, left for you because it touches
  PR 44's files or needs a look on a device first.
- **Decide**: a design choice with real trade-offs, with my pick.
- **Only you**: needs an account, a key, a device or a sign-off.

The binding decisions in `docs/design-system.md` (underlined words for
choices, orange only for actions, hearts in the album's color, one key per
screen) were treated as fixed. Nothing here reverses one; where an item
brushes against one, it says so.

## The five that matter most

1. **Listen: the album's color now runs on under Recently played.** On phones
   and tablets the stage's color stopped in a hard, shadowed edge, so the
   song's color and the log of songs under it read as two different places.
   Now the color keeps going below the stage and fades out behind the
   "Recently played" heading, with the dust drifting down with it, so the
   songs themselves sit on plain paper (as PR 44 intended). It follows the song's color as it changes,
   and is off with Increase Contrast. **Fixed here.**
2. **Newsletter: signing up takes one key, in the app.** Settings and the end
   of Concerts now have an email field (the keyboard offers the listener's
   own address) and a Sign up key, then "You're signed up". Until the
   station's sign-up service is set up, both keep opening xpn.org's form as
   they do today. **Fixed here; the list connection is Only you** (below).
3. **YouTube (PR 41) is close, with one bug worth fixing before it ships.**
   On iOS, closing the player while it is still opening can leave the app
   thinking a video is open; story videos then open in the browser and the
   Watch key sticks on "Opening…". Details under Watch. **Recommend.**
4. **Offline copy told people to wait a few minutes.** With no connection at
   all, Stories, Videos, the Archive and a story page said "Please try again
   in a few minutes." They now say "You're offline. This will load once
   you're back online." **Fixed here.**
5. **Links out of the app looked like links within it.** The rows that open
   xpn.org, mail or the web (Donate, Contact the station, Report a problem,
   the end-of-list prompts) ended in the same chevron as rows that open a
   sheet in the app. They now end in the out arrow the icon set already has
   for this. **Fixed here.**

## Across the whole app

**Sheets and menus come in three shapes.** The Connect sheet is an inset
floating card with an X; the song and sleep menus are inset with no X; other
sheets (Filters, concert, show, episode) are edge-to-edge with a grabber.
**Decide**: keep two. I suggest edge-to-edge sheets with a grabber for
anything with content, and inset popovers with no X for short menus. That
makes Connect a sheet.

**Play keys.** Four styles are in use: the round record (`Disc`) in its
tonal pair, the same record in the album's color in the player, the wide
Pause bar in the live full player, and a round key with skips in the episode
player. The story page's Hear key was the one record that stayed orange at
rest when nothing was playing; it now goes quiet until it's the one in the
player, as the archive's keys do. **Fixed here.** The live full player's wide
Pause bar versus the episode player's round key is **Decide**: I'd keep the
bar for live (it's the station's key) and say so in the design system.

**Follow is drawn three ways.** A pill on the Watch page, a word key
("Follow" / "Following") in the show sheet, and plus/check badges on
Welcome's cards. **Recommend**: the heart everywhere, as Favorites uses.
Welcome's badges also invert between themes (a white check in dark, a black
one in light); a heart in the show's color fixes both.

**External links.** See the top five. The Favorites "Add all concerts to your
calendar" row still has a chevron, though it downloads a file; **Recommend**
no icon there, or a calendar-plus.

**Search.** The keyboard's Search key did nothing, since lists filter as
people type; it now puts the keyboard away so the results show. **Fixed
here.** The live count for screen readers ("12 matching shows") was read out
on opening Shows' views, before any search; it now speaks only in answer to
one. **Fixed here.**

**Words.** The same things have different names in places:

| Thing       | Names in use                                            | Pick                                           |
| ----------- | ------------------------------------------------------- | ---------------------------------------------- |
| Stories     | "Read" (Listen shelf, Favorites tab), "Stories" (pages) | **Decide**: "Stories"                          |
| Casting     | "Connect", "Play on another device"                     | "Play on another device"                       |
| On air      | "On now", "On air now"                                  | "On now"                                       |
| The website | "Episode page", "More on xpn.org", "Open on xpn.org"    | "Open on xpn.org"                              |
| Newsletter  | "e-news", "newsletter", "weekly email", "Top Stories"   | "e-news", with Top Stories aside               |
| Times       | "4:32pm" (lists), "7:00 AM" (alarm)                     | **Decide**: one; lists are denser, so "4:32pm" |

"Read" is a deliberate choice in the code ("named as in Discover and on
Listen"), so I left it; "Stories" is plainer and matches the screens' own
titles.

**Type and spacing.** Row titles and notes in `styles/lists.css` (lines 107
and 115) sit between sizes on the type ramp, and a few radii (18px on the
player bar, 12px on the desk bar) are off the 6/12/20 scale. **Recommend**
pulling them onto the ramp and scale in one pass after PR 44 lands, since it
touches the same files.

**Reduced motion.** The double-tap heart on Listen is hidden entirely under
Reduce Motion (`now-playing.css:304`), so the only sign the save worked is
the heart's color. **Recommend** a fade instead of the pop.

## Listen

**Stage.** The art, the song, the heart and the key, on the album's color,
with the dust. Strong on both themes. Two things:

- The color wash stopped in a hard edge with a shadow under it. **Fixed
  here** (top five, item 1). The tail is `--tail`, 72px, in
  `styles/responsive.css`; the Recently played panel sits over it. PR 44 had
  added its own short fade at the top of the list; the two are merged into
  this one, which carries the dust and eases with the song's color. For a
  longer fade under the first rows, raise `--tail` (about 11rem was tried).
- The status bar strip above the stage is the page's color, not the album's,
  so the top of the screen doesn't belong to the song. **Recommend** letting
  the stage's color run up under the status bar too, as PR 44 does for the
  tab bar.
- On the desk layout the on-air band beside the stage is a flat white slab in
  light mode (`now-playing.css:14`). **Recommend** `--raised` with a
  hairline, or the album's light field.

**Sleep timer.** Only on Listen's live stage; not in the full player and not
for episodes, where people fall asleep too. **Decide**: I'd put it in the
full player's menu for both. The sleep menu's secondary text inherits the
stage's 90% ink (`listen.css:106-111`), so the minutes and the hint look the
same weight. **Recommend** the menu's own `--muted`.

**Recently played.** The program log is the most "radio" part of the app and
reads well. The failure line ("Couldn't load recently played.") has no way
to retry; **Recommend** a Try again, as the other lists have.

**Read shelf.** Titled "Read" with a "More stories" link (see Words).

**Homegrown.** The Homegrown station's Listen screen has no song data, so
its stage is empty under the logo. **Decide**: show the show on now, or the
station's art as the wash, when no song is reported.

**Song menu.** A disabled "Not in archive" row takes a row's space to say
there's nothing there. **Recommend** leaving it out.

**XPN2.** Playlist links from XPN2 songs go to WXPN's playlist page
(`links.js:21`, `TrackRow.jsx:30`). **Recommend** the XPN2 page.

## Player bar (mini player)

- Paused, the bar drops the artist and reads "WXPN · Listen live", so
  VoiceOver says "WXPN" twice in a row (`PlayerBar.jsx:203-209`).
  **Recommend** keeping the artist while paused.
- In light mode, with no album color (a show's art, or none), the bar's
  `--surface` #ebebe8 on the page's #f5f5f3 nearly disappears. **Recommend**
  `--raised` with a 1px `--border`. Not done here because PR 44 reworks this
  bar.
- The volume slider's track is 3px (`player-bar.css:172`); **Recommend** 4px
  and a 44px hit area on desk.

## Full player

- Live: art, song, heart, the wide key, output, menu. Episode: art, title,
  scrubber, the round key with skips, "Back to live".
- "Back to live" showed those words but was named "Return to live radio" to
  VoiceOver and Voice Control, so "Tap Back to live" didn't work (WCAG
  2.5.3). **Fixed here.**
- Episode title and show name are in opposite order in the mini player
  (title, then show) and the full player (show, then title)
  (`PlayerBar.jsx:114-116`, `FullPlayer.jsx:148-149`). **Recommend** title
  first in both, as songs are.
- Error copy says "Try again" in one place and "Please try again in a few
  minutes" in another (`playback-text.js:28, 45`). Both are right for their
  case; fine as is.
- Idea: make "Back to live" a small pill with the live dot, so it reads as a
  way back to the station and not a text link.

## Connect and output

The sheet lists devices clearly. See "Sheets and menus" for its shape.

## Shows

**Schedule.** Day words, the on-air row marked "On now", time ranges. Screen
readers heard "3:00pm4:00pm" as one string; they now hear "3:00pm to
4:00pm". **Fixed here.** Idea: a thin progress line in the on-air row, as
the episode bar has.

**All shows.** Square covers, name, hosts or times. Clean on both themes.
The views' tab row wraps at 320pt; **Recommend** checking on an iPhone SE
with the largest text.

**Hosts.** On now, large, then every host. Host names under the photos have
small tap targets (`hosts.css:204`); **Recommend** the whole card. The host
sheet has no fallback when a host has no photo (`HostSheet.jsx:23`);
**Recommend** the show's art, as the wall does.

**Archive.** Day parts, each show's episodes with the record keys. Offline
copy **fixed here**. The pull-to-refresh freeze from PR 39 is still
unconfirmed; **Only you** on a device: pull, release, and see whether the
spinner clears.

**Show sheet.** Cover, follow, times, hosts, episodes. Episode keys stay the
tonal orange record while hearts take the show's color. That's the
design system's rule (orange is for actions), so it stays. "All about
{show}" as the back link is long; **Recommend** the show's name.

**Episode.** Fine. Dates and times show in the phone's time zone rather than
Eastern (open from PR 39). **Decide**: station time everywhere, with the zone
named when it differs ("3pm ET"), since listeners outside Philly are hearing
the station's clock.

## Discover

**Stories list.** Story skeletons are 16:9 while cards are 3:2
(`Shelf.jsx:340`, `stories.css:46`), so the list jumps when it loads;
**Recommend** 3:2. Stories with no photo get no art at all
(`StoryCard.jsx:199`); **Recommend** the station art. If the first list
fails, the tab can go blank (open from PR 39); the error state is there
(`StoriesScreen.jsx:49`), so this needs a device check. **Only you.**

**Story page.** Reads well. The measure is 40rem; **Recommend** 36rem on
tablets for a comfortable line. Every link in a story opens the browser, even
links to other xpn.org stories the app can show. **Decide**: open xpn.org
story links in the app's story page.

**Watch (videos).** "More videos" lands on the whole Watch screen, not the
shelf it came from. Videos have no share key, though stories do.
**Recommend** both.

**YouTube embeds (PR 41).** The approach is sound: no key in the app, ids
checked, a native player on iOS, the iframe elsewhere. CI and the iOS
simulator build pass. Before it merges:

- **High.** iOS: dismissing during the present animation can drop the
  completion (`YouTubePlayerPlugin.swift:156-173`), leaving `activeSession`
  set (`youtube-player.js:27`). Story videos then open in the browser and
  Watch sticks on "Opening…". Fix: wait for the present to finish before
  dismissing, add a timeout on the JS side, and clear the session on resume.
- **Medium.** The Watch page's native player doesn't close when the radio
  starts (story videos do).
- **Medium.** Android plays in the iframe from `https://localhost`; YouTube's
  errors 152/153 (embedding refused) aren't tested on a device.
- **Medium.** iOS takes two taps (no autoplay on present).
- **Medium.** The feed: the top card is usually a YouTube video, Brightcove
  sessions also appear as YouTube duplicates, shelves empty out after seven
  days with no cache, and Shorts show in 16:9.
- **Low.** The player closes when the app goes to the background;
  protocol-relative and `http:` iframes are dropped instead of made https; a
  start time in lite-youtube or Elementor embeds is ignored; captions are
  read twice by screen readers; the "Open in YouTube" caption is always
  shown; the web view keeps cookies (use a non-persistent data store).
- **Merge.** It targets `ziggy/astra-final-refinements`, which is already in
  main; retarget to main. One import conflict in `App.jsx`: keep
  `closeNativeYouTubePlayer`, drop `useLinger`.
- **Only you.** A real iPhone and Android phone; the YouTube Data API key on
  the server; a scheduled feed job and `VITE_YOUTUBE_VIDEOS_URL`; the channel
  ids; a read of YouTube's terms for the embed.

## Concerts

**List.** The wall calendar reads as intended. The WXPN Welcomes credit in
orange over the artist is clear in both themes.

**Filters.** Today and Next 7 days are words, as the design system asks; the
chosen one is clear only by its underline. Fine. With no matches the sheet's
key said "Show 0 concerts"; it now says "No concerts match". **Fixed here.**
The count's live region sits outside the sheet (`ConcertsScreen.jsx:314`), so
VoiceOver, inside the sheet, may not hear it. **Recommend** moving it in.

**End of list.** The e-news row now opens the sign-up in place. **Fixed
here** (with the service).

**Concert sheet.** It says "event" in one line and "concert" in another
(`ConcertRow.jsx:256-263`). "Times are on the venue's listing" has no link
to the listing (`:189`). The share key's name differs from what the menu
says (`:216` vs `:325`). **Recommend** all three.

## Favorites

- Songs: hearts in each album's color, "Share your saved songs". Good.
- Shows: a show with saved episodes but not followed says "Not following",
  which reads as a problem. **Recommend** "3 saved episodes".
- Empty states: "No saved shows yet" would read better as "You're not
  following any shows yet", with a Find shows key. **Recommend.**
- The Read tab: see Words.

## Settings

**Order.** Listening, Appearance, Radio alarm, then three separate panels
for show reminders, station alerts and concert alerts, then Newsletter,
Follow and support, Help, Privacy. **Decide**: Listening, Radio alarm, one
Notifications panel holding the three kinds, Appearance, Stay in touch
(newsletter and social), Help, Privacy. People open Settings for the alarm
and notifications far more than for the theme, and three panels for one
idea read as three settings screens.

**Switches.** In dark mode the off switch was pale grey, which read as on at
a glance. It's now a mid grey. **Fixed here.**

**Newsletter.** One field and a key when the service is set up. The line
under the field says "By signing up you agree to get email from WXPN.
Unsubscribe anytime." That stands in for the YES/NO question on xpn.org's
form. **Only you**: check that wording with whoever owns the list. The Top
Stories line still competes with the e-news; **Decide**: keep it as a quiet
second line (as now) or move it to Follow and support.

**Row icons.** Donate, Contact the station and Report a problem leave the
app, and now show the out arrow. **Fixed here.**

## Welcome

Two steps: follow shows, then reminders. "Start listening" is a text key
when nothing is followed, which is a fair skip. The follow badges are plus
and check rather than the heart (see Follow), and the reminder preview's
border is heavy in dark mode (`welcome.css:86-94`). **Recommend** a lighter
border. Idea: open the grid on the show that's on now.

## Radio alarm

The sentence readback ("Wakes you at 7:00 AM on weekdays to WXPN") and the
clock card are strong. "7:00 AM" is the one place with that time style (see
Words).

## Notifications and prompts

- The update prompt should name the store ("Update in the App Store")
  (`UpdatePrompt.jsx:323`). **Recommend.**
- The offline notice says the app is offline but not what still works
  (`OfflineNotice.jsx:10`). **Recommend** "Saved stories and songs still
  work."

## Tablet and desk

The tablet had the same hard edge under the stage as phones; the new color
tail applies there too (it's for widths up to 1000px). Desk keeps its
side-by-side stage and was already fine. The desk on-air band in light mode
is under Listen.

## Still open from PR 39

- Dates in the phone's time zone instead of Eastern: **Decide**, under
  Episode.
- Pull-to-refresh freeze: **Only you**, on a device.
- Stories tab blank if its first list fails: **Only you**, on a device.
- Setup values only you can add: `VITE_PUSH_REGISTER_URL`,
  `VITE_YOUTUBE_VIDEOS_URL`, and now `VITE_ENEWS_SIGNUP_URL`.

## The e-news service (what only you can do)

`services/enews-signup/README.md` has the steps. In short:

1. Make a form handler in Pardot for the e-news list, with the email field
   and the consent field, and note its address.
2. Deploy the Worker with that address as its `LIST_URL` secret and the
   field names in `wrangler.toml`.
3. Build the app with `VITE_ENEWS_SIGNUP_URL` set to the Worker's address.
4. Test with an address you own, on a test list.
