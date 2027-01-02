# Testing on phones

What to check on a real iPhone and Android phone before each store release.
The unit and browser tests (`npm run check`, `npm run e2e`) cover the app's
logic; these are the things only a phone can show: audio in the background,
notifications, links, the car, and how the system treats the app.

Get the builds from:

- **Android:** the **Android test build** pre-release on GitHub (Releases),
  rebuilt from every push to `main`. Open `wxpn-test.apk` on the phone; each
  new one installs over the last (they share a test signing key). A test
  build installed before that key was added has to be uninstalled once.
- **iPhone:** TestFlight, once the Release workflow can sign (see README ›
  Native apps). Until then, Xcode on a Mac: open `ios/App/App.xcodeproj`,
  choose the team under Signing & Capabilities, and run on a connected phone.

Record each pass in [device-test-results.xlsx](device-test-results.xlsx): a
column per device with its OS version and build, Pass / Fail / Blocked / N/A
for each check, and a summary sheet that counts them (rebuilt from this list
by `python3 tools/device-results.py`). Anything that fails: what you did,
what happened, and a screen recording if you can.

## Listening

- [ ] WXPN plays within a few seconds of Listen live; XPN2 and Homegrown too.
- [ ] Lock the phone: audio carries on, and the lock screen shows the song,
      its artwork and play/pause, which work.
- [ ] Switch to another app for a few minutes, come back: still playing,
      song info current.
- [ ] Headphones: unplug (or disconnect Bluetooth) pauses; the headset
      button plays and pauses.
- [ ] A phone call, or another app's audio, pauses the station; it doesn't
      fight back.
- [ ] Airplane mode while playing: "Reconnecting", then it plays again
      within seconds of turning airplane mode off.
- [ ] iPhone: the ring/silent switch on silent still plays the station.
- [ ] AirPlay (iPhone) to a speaker or TV, from the mini player and Listen:
      Connect opens, its key opens Apple's list, and once connected Connect
      says AirPlay instead of This iPhone.
- [ ] Android, with a Chromecast or Nest speaker on the same Wi‑Fi: the
      Connect sheet lists it; choosing it plays the station there and the
      phone goes quiet. Pause, play and switching station act on the TV;
      in Connect, This phone stops casting.
- [ ] Android, while a Cast speaker plays the station: close the app from
      Recents and open it again. The speaker plays on without starting over,
      and the app shows it playing. The same with the station paused: it
      stays paused.
- [ ] Android, while a Cast speaker plays the station: turn the phone's
      Wi‑Fi off for a few seconds and on again. The speaker doesn't start
      over.
- [ ] Sleep timer, 15 minutes, with the phone locked: fades out and stops.

## Archive

- [ ] Tap an episode in Shows › Archive: it plays, its row is tinted;
      tap it again: it pauses. Skip back 15 and ahead 30; the lock screen
      shows the episode with skip and the scrubber.
- [ ] Pause, close the app fully, reopen: the episode resumes where it was.
- [ ] Save an episode, come back the next day, play it from Favorites: it
      plays (its link runs out, so the app asks for a new one).

## Notifications

- [ ] Turn on show reminders for a show starting within the hour: the
      permission prompt appears once; the reminder arrives with the app
      closed, and tapping it opens Listen playing WXPN.
- [ ] Radio alarm for two minutes from now, app closed and phone locked:
      it arrives on time and plays its chime (on Android, with the ringer
      off as well); tapping starts the wake-up station at the alarm volume.
      Android 14+: the prompt to allow Alarms & reminders appears when the
      alarm is turned on. (An iPhone on iOS 26 or later rings differently:
      see the next section.)
- [ ] The alarm keeps ringing with the app left closed: set it for a time
      a few minutes ahead on today's weekday, let it ring, then (without
      opening the app) move the phone's clock a week on, or leave it two
      weeks; it rings each week. On Android, with the phone left idle and
      unplugged overnight, the next week's alarm is still on time.
- [ ] An alarm set for under a minute from now still rings.
- [ ] Turn notifications off for WXPN in the phone's Settings, reopen the
      app: reminders and the alarm switch themselves off and say why. (On
      iOS 26 and later the alarm stays on: it isn't a notification there.)
- [ ] Android: the notification icon is the logo's "xpn", readable in the status bar, not a square.

## The iPhone's own alarm (iOS 26 and later)

There the radio alarm is a real alarm (Apple's AlarmKit). A simulator shows
it, but never asks for permission and has no silent switch, so none of this
is proven until a real iPhone has done it. For each ring, set the time two
minutes ahead in Settings › Radio alarm, with today among its days. Each
time, it must ring once: no second alarm, and no notification.

- [ ] iPhone: turn the alarm on for the first time. iOS asks about alarms,
      not notifications, and says "WXPN sets the radio alarm you turn on, so
      it rings even in silent mode or a Focus." Allow it: the panel says
      when it wakes you, with no word of silent mode.
- [ ] iPhone, locked: swipe the app away, lock the phone and lay it face up.
      The alarm fills the screen and sounds, with Listen and Stop (slide to
      stop, on iOS 27). Tap Listen, unlock if asked: the app opens, the
      wake-up station starts and keeps playing.
- [ ] iPhone, silent mode: turn it on (the switch or the Action button),
      lock the phone: the alarm sounds just the same.
- [ ] iPhone, Sleep Focus: turn it on (Control Center › Focus › Sleep), with
      silent mode on too, as at night, and lock the phone: it still sounds.
      The same with Do Not Disturb.
- [ ] iPhone, unlocked, in another app: a banner rings at the top, with a
      play key and one to stop it. Play opens the app and starts the
      station. Again, tapping the banner beside its keys: the same.
- [ ] iPhone, with the app open: the station starts by itself, and the app's
      own screen offers Snooze, Stop and Keep listening.
- [ ] iPhone: Stop ends the alarm. Open the app a minute later: the station
      doesn't start. The same after silencing it with the side button.
- [ ] iPhone: Listen, then Snooze in the app's banner, and lock the phone in
      silent mode: it rings again when the snooze is over.
- [ ] iPhone: restart the phone and don't open the app: the alarm rings.
- [ ] iPhone: turn Alarms off in the iPhone's Settings › Apps › WXPN and open
      the app. If notifications were never allowed, the radio alarm turns
      itself off and says so; turn it on again and allow them. The panel then
      says this one is a notification, and it arrives as one, once. Turn
      Alarms on again and open the app: the next ring is the alarm, alone.
- [ ] iPhone, updated: turn the alarm on in a build without this alarm, then
      install this one over it and open it: the alarm still arrives as a
      notification, and the panel offers Let it ring in silent mode. Tap
      that and allow: the next ring is the alarm, alone.
- [ ] iPhone: turn the alarm off in the app: nothing rings at its time.

## Links and sign-ins

- [ ] Tap an xpn.org show link (in Messages or Notes): it opens that show's
      page in the app (needs the files in `native/well-known` hosted on
      xpn.org).
- [ ] Share a song from its sheet and a show from its page: the phone's own
      share sheet opens with the words and link in it (on Android too); tap
      a shared show link on another phone with the app.
- [ ] Donate opens xpn.org in the in-app browser; closing it returns to the
      app.

## Stories, videos and concerts

- [ ] Play the radio and open a story on Listen: it slides up smoothly, the
      radio plays on and its player settles at the foot. Pull it down by its
      top bar: Listen is where it was.
- [ ] Heart a story, turn on airplane mode, close the app and open it again:
      the story opens from Favorites, with its words.
- [ ] In an article, open a YouTube video or playlist on each platform. The
      iPhone native player opens with Done and Open YouTube; Android and web
      use the visible inline player. The radio pauses and is offered back after.
      Try a timestamped video, unavailable video, and a second embed in the same
      article. Check that closing or backgrounding the player stops its media.
- [ ] With the station metadata feed configured, both YouTube rows load in
      Watch. Open, save and reopen a video; try the fallback while offline or
      after a saved video has aged out of the recent uploads.
- [ ] A World Cafe video plays in the app, full screen and back; the radio
      pauses and is offered back afterwards.
- [ ] In Discover › Watch, turn on airplane mode and open a video: it says you're
      offline. Turn airplane mode off: the video starts by itself.
- [ ] iPhone: a live YouTube video opens the native player, with a working
      external fallback. A channel-only link opens the browser. No radio or
      video plays unexpectedly when returning to Listen.
- [ ] Open a concert, Add to calendar: the system's New Event sheet opens,
      filled in; it saves to the calendar.
- [ ] Open a song's sheet, Listen on Spotify and Listen on Apple Music: with
      the app installed, it opens on the search for the song (not the web
      page); without it, the browser does.

## The car

CarPlay needs Apple's CarPlay audio entitlement in the build
(`docs/carplay-entitlement-request.md`); until then the CarPlay scene never
appears. Android Auto needs no approval to test with the Desktop Head Unit.

- [ ] CarPlay (Xcode's CarPlay simulator, then a car): WXPN, XPN2 and
      Homegrown are listed, each with its lettered tile; choosing one plays it
      and opens Now Playing, with the song, artist and artwork, play and
      pause, and skip buttons that move to the next and previous station (no
      scrubber: it's live).
- [ ] CarPlay: back to the list, the playing station is marked; choose
      another and it switches; choose the same one while Now Playing shows
      and nothing breaks.
- [ ] CarPlay, the first screen: WXPN names the show on the air, and under the
      stations are the songs that just played; choosing one fills its heart,
      and it is in Favorites on the phone.
- [ ] CarPlay, Now Playing: the row under the song is a heart, xpn, xpn2, HG
      (the one playing marked) and "···"; the letters can be read at arm's
      length; Recently played opens at the top; it says LIVE, with no time.
- [ ] CarPlay, "···": past episodes of the show play, with skip going on and
      back; Follow fills its heart; Latest episodes opens the most recent broadcasts.
- [ ] CarPlay, cold: force-quit the phone app, connect, choose a station.
      It must play with the phone locked. (The web view runs without a
      window then; if it doesn't play, this is the first thing to fix.)
- [ ] CarPlay: connect while a station is already playing on the phone; the
      list marks it straight away.
- [ ] CarPlay: a phone call, then Siri, then a navigation prompt during
      play; the station ducks or pauses and comes back.
- [ ] CarPlay: no signal (airplane mode mid-play); the app recovers when
      signal returns, and the car doesn't show a stuck spinner.
- [ ] Android Auto: Past shows lists episodes under their headings, with
      pictures, and plays them; Now Playing has a heart, skip keys that change
      the station, and Follow; choosing a song in the queue saves it.
- [ ] Android Auto: leave Recently played open through a song change and select
      a song as the list refreshes. Verify Favorites changes for that song
      only. A selection that has dropped off the list should do nothing.
- [ ] Android Auto (the Desktop Head Unit, then a car): the Listen tab has the
      stations with tiles; Now Playing shows the song's artwork (the station's tile until
      it loads); play and pause from the car and the steering wheel; start
      from the car with the phone app closed.

## The icon and the launch screen

- [ ] The icon is easy to find beside other apps, on a pale wallpaper and on
      a dark one.
- [ ] Opening the app with it closed: the station's logo in the middle of the
      page's color, in its true shape, light and dark, then the app. On
      Android, never a green robot.

## Home screen widget

- [ ] Add it (iPhone: long press the home screen › + › WXPN, small, medium
      and large; Android: long press › Widgets › WXPN). Before the app has
      played anything it shows WXPN and the station's tile.
- [ ] Play a station in the app: the widget shows the streams with the one
      playing underlined, the song, artist and artwork (artwork a moment
      after the words), and WXPN's show on the air.
- [ ] Tap XPN2 in the widget (the large one on iPhone): the app opens playing XPN2, and the widget
      follows. Tap pause: the app opens and pauses. Both again with the app
      force-quit.
- [ ] iPhone: swipe the app away while it plays. Within 15 minutes the widget
      goes back to WXPN with a play key, and the key plays WXPN.
- [ ] Tap the heart on the iPhone widget: the app opens, the song is in
      Favorites, and the widget's heart fills.
- [ ] Tap share on the iPhone widget: the app opens with the share sheet,
      the song and the playlist link in it.
- [ ] Lock the phone while listening: the skip buttons move to the next
      and previous station, and under the artist it says WXPN.
- [ ] Play songs with different covers: the iPhone widget is each cover,
      blurred behind the medium and large ones, with white words that stay
      readable on a pale cover. Android's card takes a wash of the cover's
      color (12 and later); a black-and-white cover leaves it plain.
- [ ] Dark mode, and the phone's largest text size: nothing is cut off
      badly; Homegrown fits on the medium iPhone widget.
- [ ] An archived episode playing: no stream is underlined; the episode and
      its show are shown.

## Crash reports

Once Firebase is set up (README › Usage and crash reporting):

- [ ] A test crash in a release build reaches Crashlytics within minutes,
      with the version, station and screen keys and the last steps in its
      log; on iOS, with function names (symbols uploaded).
- [ ] Settings › Privacy › off, then a test crash: nothing arrives.

## Gestures

- [ ] Press and hold a song, a show (schedule, All shows, Archive), an
      episode, a concert and a video: the row sinks a little as the hold
      builds, a menu rises with a light buzz, no callout or text selection
      appears, and lifting the finger doesn't also open the row. Scrolling
      over rows never opens one.
- [ ] Pull a show's sheet, the video page and a menu down from the top:
      it follows the finger one to one and the backdrop lightens with it; a
      tick marks the point where letting go closes it. A quick flick closes
      it from anywhere; a nudge, or letting go while moving back up, springs
      it back without a bounce. Catch it mid-flight and it stops under the
      finger. Pulled up, it resists. Scrolling a long sheet still scrolls.
- [ ] Haptics: choosing a station, a day or a view ticks (selection); play,
      pause and a heart tap lightly; a hold buzzes once; skipping in an
      episode doesn't. In a browser, ticks never buzz (Chrome on Android
      gives a very short vibration for the taps).
- [ ] Sideways drags do nothing but scroll: the schedule keeps its day and
      view.
- [ ] With the full player open when the alarm rings, it covers the player,
      and Snooze, Stop and Keep listening work.
- [ ] Back (Android) closes the full player and stays on the page under it.
- [ ] Pull the mini player up: the full player's top stays under the finger,
      a nudge falls back, a flick or a quarter of the way opens it. Pull it
      down and it fades into the mini player. Catch it mid-flight.
- [ ] Tabs: a tap sends the glass lens across without a stutter, on the oldest
      phone too; a finger slid along the tabs takes it, and letting go opens
      that tab. With Reduce Motion there is no lens. A second finger put down
      mid-slide lets go of it, and nothing stays lit.
- [ ] Pull down at the top of Listen, Discover, Concerts and Shows › Archive:
      the pull resists more as it goes, ticks once when far enough, and a
      spinner turns while the list loads. Scrolling stays smooth, and in a
      browser the page itself doesn't reload. (On iOS the native overscroll
      bounce still shows under the pull; that gap is known.)

## The system

- [ ] Light and dark: switch the phone's appearance while the app is open;
      the status bar text stays readable.
- [ ] Settings › Appearance set to the opposite of the phone's: turn the
      phone sideways and back, then open Donate and close it. The status
      bar text stays readable. On iPhone there is no pale band behind the
      clock, and the keyboard in Shows' search takes the app's theme.
- [ ] Settings › Appearance on Light, then open a video: the clock turns
      white on the black above the picture, and dark again once it closes.
- [ ] Dark mode: open the app from closed. Nothing light flashes before
      Listen appears.
- [ ] Largest text size (iPhone: Settings › Display & Brightness › Text
      Size; Android: Font size): every screen still reads and nothing is
      cut off.
- [ ] VoiceOver / TalkBack: play, a song's heart and menu, a show's page,
      and Settings can be reached and say what they do.
- [ ] iPad, and the phone turned sideways, both ways round: nothing is under
      the camera, the menu at the left shows Settings and Donate, Listen shows
      the whole artwork and Listen live, and a video its whole picture.
- [ ] Android 14 or older: the header (the logo, Donate) sits below the
      status bar, never under the clock. Behind the clock, and behind Back,
      Home and Recents, is the page's color, in light and dark, with their
      icons readable.
- [ ] Android back button: closes an open menu (a song's, the sleep timer)
      or sheet first, then steps back through screens, and at the start puts
      the app in the background with the station still playing.
- [ ] First launch (delete and reinstall): the welcome appears once.
