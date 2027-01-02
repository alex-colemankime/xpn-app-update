# WXPN e-news sign-up service

The app's one-key e-news sign-up (Settings > Newsletter, and the end of the
concert listings) sends the listener's address here, and this Worker passes it
on to the station's email list. Until it is deployed and the app is built with
its address, the app keeps opening xpn.org's form, as it always has.

## What it needs

1. **A form handler on the list.** In Pardot (Account Engagement): Marketing >
   Forms > Form Handlers > + Add. Give it an email field and, if the list asks
   the consent question the xpn.org form asks, that field too. Set a success
   and an error location (any two pages), and note the handler's address.
   Another list works the same way if it takes a form post.
2. **Deploy this folder** with Cloudflare's `wrangler`:
   `npx wrangler secret put LIST_URL` (the handler's address), then set the
   field names in `wrangler.toml` to the handler's, then `npx wrangler deploy`.
3. **Build the app with its address:** `VITE_ENEWS_SIGNUP_URL=https://…`
   (the Worker's address). The build adds it to the app's allowed connections.

## Before it goes live

- The app's line under the field says: "By signing up you agree to get email
  from WXPN. Unsubscribe anytime." That stands in for the YES/NO question on
  xpn.org's form; check the wording with whoever owns the list.
- Test with an address you own, on a test list or a handler that adds to one,
  never a listener's.
- Only the app's origins are allowed, and each internet address may send 10 a
  minute. Anyone can still post to it from outside a browser, as with any
  public form; the list's own double opt-in, if it has one, is the real guard.
