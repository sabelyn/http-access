# HTTP Access modernization plan

Written November 28, 2026, from `master` at `f44769e`. Revised the same day with Sabelyn's decisions and test results for Node's `fetch`.

## How this was checked

- Read all of the source on `master`, and the changes on `dev` and `saving`.
- Installed and built a scratch copy on Node 24.16, then ran it against a small local test API.
- Checked the UI in Chromium, including its accessibility tree.
- For the revision, ran the old server again and tested built-in `fetch` on Node 24.16 against local test servers.
- Not checked: how it sounds in a real screen reader, Safari, and whether other REST clients are still inaccessible.

Items marked "by reading" were not run.

## Goal

A small, fast REST client that works well with a screen reader, starts with one command, and is good enough to link from a portfolio. It should stay a simple tool rather than grow into a Postman clone.

## What to keep

- The idea, and the personal reason for it. It is the strongest part of the project.
- The page structure: Request, then Response, with headings to jump between fields.
- Read-only text areas for the response, so it can be read line by line with the arrow keys.
- The small server that sends requests on the page's behalf, which is what gets around CORS and makes localhost testing possible.
- Four themes, including the high contrast ones.

## What is wrong today

### It is no longer runnable as documented

1. The build fails on Node 24. Create React App 3 needs `--openssl-legacy-provider`.
2. `package.json` requires Node 12, which is long past end of life.
3. The README says `npm start` builds the client. It only starts the server.
4. The README says to open `https://localhost:8000`. The server only speaks HTTP.
5. The Heroku site is gone (404).
6. `npm audit` reports 12 vulnerabilities for the server (1 critical) and 221 for the client (18 critical). Many of the client ones are in build tooling.

### Security

1. The server listens on every network interface, so anyone on the same network can use it to reach services on the computer it runs on.
2. It accepts any Host header, which leaves it open to DNS rebinding: a malicious website could send requests through it and read the replies.
3. A hosted copy is an open proxy. Anyone could send traffic through it, or use it to reach the host's internal network.
4. Every target URL is logged, including anything secret in the query string. The footer says nothing is tracked or stored.

### Requests that are sent wrong

1. The URL is decoded twice. `?q=100%25` is sent as `?q=100%`, and `a%2520b` is sent as `a%20b`.
2. POST with no body sends `{}`. A body of `false` does too, and by reading, so do `0`, `null`, and `""`.
3. The body is dropped without warning for DELETE and GET.
4. Bodies over about 100 KB are rejected.
5. Redirects are followed without saying so, so a 302 can't be seen.
6. HEAD and OPTIONS are not supported.
7. There is no timeout or cancel button. A server that never answers leaves the app waiting with no sign of it.
8. A bare `%` in the URL, such as `?q=100%`, fails with "URI malformed".
9. `localhost:3000/x` is read as having the scheme `localhost:`, so it fails.
10. Invalid JSON can't be sent, which rules out testing how an API handles it.

### Responses that are shown wrong

1. Failed requests show nothing. Connection refused, unknown host, an oversized body, and a URL with no scheme all leave the status blank and put an empty `{}` in the body, with no error and no alert. This is the most serious bug in the app.
2. Empty bodies, `0`, and by reading `false`, all display as `{}`, so a 204 looks like it returned an empty object.
3. JSON is changed by parsing it. `12345678901234567890` displays as `12345678901234567000` and `1.0` as `1`, number-like keys are reordered, and duplicate keys are dropped.
4. Text and HTML responses are shown as an escaped JSON string.
5. Binary responses are shown as garbled text.
6. Pressing Send twice can show the first response over the second, if the first is slower.

### Accessibility

1. The status is announced through `aria-live` on a read-only input. Live regions watch text content rather than input values, so it may never be announced. Needs a screen reader check.
2. Nothing indicates that a request is in progress.
3. Headings are nested inside labels, which is invalid HTML.
4. The body and headers fields don't mention that they must be JSON.
5. Errors are not tied to the field that caused them.
6. The footer heading skips from level 2 to level 4.
7. The GitHub link has no space before it, so it runs into the previous word.

### Visual

1. The Send button is unreadable in the default theme: black text on near-black, about 1.1 to 1. In the high contrast dark theme it is black on dark green, and on hover it is black on black.
2. The footer link is dark blue on dark gray, about 1.7 to 1.
3. A typo puts the light theme's hover rule on `.dark-theme`.
4. The page doesn't adapt to phones. At 390 pixels wide it scrolls sideways to 651.
5. Text is in the browser's default serif font, and the Send button is a large distorted oval.
6. A white strip shows below the footer, because only the app container is themed.
7. The theme resets on every reload.

### Repo

1. No tests. The test libraries are installed but unused.
2. No LICENSE file, though `package.json` says ISC.
3. Repo links use the old `PhoenixTilea` account name. They redirect for now.
4. `dev` has no commits that aren't on `master`.
5. `saving` has one unfinished commit. By reading, it would crash, since it uses names that don't exist. Worth taking the idea but not the code.
6. The manifest spells the name "HTTP Acess".
7. No secrets turned up in a filename and keyword search of the history.

## Recommended approach

Rewrite it in place. There are only about 600 lines of hand-written code, and nearly all of them change. Keep the git history, since a 2020 project visibly growing into a 2026 one makes a good story.

### Stack

Everything moves to current versions. Versions below were the latest on November 28, 2026 unless noted. Use whatever is current when each phase starts.

- **TypeScript** throughout, in strict mode. Use 7.0.x, as the portfolio does. `typescript-eslint` 8.74 doesn't support it, so any linter should be one that does, such as the portfolio's oxlint.
- **pnpm** (12.23.0) instead of npm, pinned with `packageManager`. One `package.json`, one `pnpm-lock.yaml`, and both `package-lock.json` files go.
- **Node 24 and up**, with CI on 24 and 26.
- **Server:** Express 5 (5.3.0). It is the only runtime dependency.
- **Sending requests:** Node's built-in `fetch`, with no HTTP package. The client uses the browser's `fetch`.
- **Client:** Vite 8 (8.4.0) and React 19 (19.3.1), with CSS modules and native form controls. No component library, because the app needs about six controls and owning their markup is the point. React is bundled, so it is a dev dependency.
- **Tests:** Vitest 5 (5.1.2) for the server and shared code, Playwright (1.65.1) with axe for the UI.
- **GitHub Actions** for type checks, tests, and the build.
- **TypeScript on the server:** Node 24 runs `.ts` files directly in development. It refuses to for files under `node_modules`, so the published package needs the server compiled to JavaScript.

### What built-in fetch does and doesn't do

All run on Node 24.16, except where marked.

It handles these without extra work:

- Gzip responses are decompressed.
- With `redirect: "manual"`, the real status, Location header, and body come back.
- Bodies work on POST, DELETE, and OPTIONS. Status text and separate Set-Cookie headers are kept.
- Cookie, Origin, Referer, and User-Agent can be set, unlike in a browser.
- Refused, DNS, TLS, timeout, and canceled requests can be told apart by error name or cause code.

It needs care with these:

- A string body gets `Content-Type: text/plain`. Send bytes instead and set the Content-Type ourselves.
- Lowercase `patch` is sent as lowercase, and Node's HTTP server answers 400. Always send uppercase methods.
- `data:` URLs succeed. Allow only `http:` and `https:`.
- `Content-Length` on a gzipped response is the compressed size. Count the decoded bytes instead.
- By default it gives up after 5 minutes without headers or data (not run). Keep our timeout below that.

It can't do these, so the app has to say so:

- GET and HEAD can't carry a body.
- URLs with a username and password in them are refused.
- Some ports are blocked, such as 6000.
- `Transfer-Encoding`, `Expect`, `Upgrade`, and `Keep-Alive` headers are refused.
- A custom `Host` is silently ignored, so the app refuses it instead.
- A `Content-Length` that doesn't match the body isn't always caught, and can break the connection. The app checks it first.
- `Accept-Language` and `Sec-Fetch-Mode` are added to every request. `Sec-Fetch-Mode` can't be overridden.
- Repeated response headers other than Set-Cookie are joined with commas.
- Certificate checks can't be turned off for one request without adding a package. Certificates can be trusted instead: `tls.setDefaultCACertificates` and `NODE_EXTRA_CA_CERTS` both work with `fetch`.

### How people run it

- **Main way:** `npx http-access` (or `pnpm dlx http-access`), which starts the server and opens the browser. That replaces the clone, install, install, build steps, and delivers the simpler install the README hoped for.
- **From a clone:** `pnpm install`, `pnpm build`, `pnpm start`. Development uses `pnpm dev`.
- **Portfolio demo:** a static page with no server. Requests go straight from the browser, so it only works with APIs that allow CORS, and it says so. It comes preloaded with a PokeAPI request. This costs nothing to host and can't be abused as a proxy.

## Phases

Each is meant to be one sitting or so, and leaves the app working.

### Phase 1: Foundation (done)

- Work directly on `main`.
- Move to pnpm, TypeScript, Vite, React 19, and Express 5.
- Replace `axios` with `fetch` on both sides. Following redirects and sending JSON keep it close to today's behavior until phase 2.
- Delete Create React App, `json-format`, `morgan`, and the Heroku script.
- Express 5 breaks two things in the old server (by reading): `/*` is no longer a valid route, and changes to `req.query` don't stick. The second is the double decoding code, which can simply go.
- Same features as now. Other fixes wait for the next phases.
- Add CI and an ISC LICENSE file.

Done when a fresh clone installs, builds, and runs on Node 24 and 26 with a clean `pnpm audit`.

### Phase 2: Request engine (done)

Contract:

- Define one typed contract shared by the client and server. A reply is either a response or a failure with a reason, such as refused, DNS, timeout, canceled, TLS, connection closed, bad response, blocked port, invalid URL, or invalid header.
- Write it so the static demo can use it too. A browser can't see redirect details, why a request failed, or some headers, so those have to be optional, with a general "network or CORS" reason.
- Put the target URL in the request body instead of the query string, which removes the logging problem.

Sending:

- Send the body exactly as typed, including invalid JSON. No body means no body.
- Default Content-Type to `application/json` when there is a body, and let the headers field override it. Default User-Agent to `http-access`.
- For GET and HEAD, send without the body but keep what was typed, and say that the body wasn't sent.
- Add `http://` to a URL with no scheme, including `localhost:3000`. Allow only `http:` and `https:`.
- Add HEAD and OPTIONS, a timeout, and cancel. Canceling also aborts the outgoing request on the server.
- Explain the requests that `fetch` refuses, rather than showing its raw error.
- Trust the operating system's certificate store at startup, so local HTTPS works with a certificate installed there, such as one from mkcert. The TLS failure message mentions that and `NODE_EXTRA_CA_CERTS`. There is no switch to ignore certificate errors.

Receiving:

- Report redirects instead of following them, with the Location header.
- Return the raw body plus its content type, size, and duration. Set a size limit and report when it is reached.
- Raise the 100 KB request limit, and report when the new one is reached.

Server:

- Listen on 127.0.0.1 only, and check the Host and Origin headers. In development, also allow the Vite dev server's origin.
- Require `application/json` on requests to the server, so other sites can't post to it without a preflight. No per-launch token: one embedded in the page would add little beyond these checks.
- Use a fixed port, since browser storage is tied to it. If it is taken, say so and explain how to choose another. Avoid 8000, 3000, 5173, and 8080, which people are likely to be testing.

Test every item under "Requests that are sent wrong" and "Security", and each `fetch` limit above.

Done when those tests pass.

### Phase 3: Screen reader experience (done with NVDA and Firefox)

- A live region that announces a short result, such as "200 OK, 1.2 KB, 85 milliseconds", or the reason for a failure.
- Announce "Sending" only if the request takes longer than about half a second.
- Focus stays where it was, so nothing interrupts typing.
- Ctrl+Enter sends from any field.
- Cancel is an ordinary button, available while a request is running. (Added in phase 2.)
- No Escape handling. It keeps doing whatever the browser and screen reader already do with it.
- Headings contain their labels rather than the other way around, so jumping by heading still works.
- Errors are tied to their field with `aria-invalid` and `aria-describedby`. These are for things that can't be sent, such as a bad URL or header name.
- Invalid JSON never blocks Send, and nothing comments on it.
- Messages are short. No field hints: a Help section covers Ctrl+Enter and the body.
- An error is heard once, even when focus is in the field it belongs to. Errors in a field stay out of Status.
- Response text areas wrap, since very long lines make NVDA stop responding.
- Headers are entered as a name and a value field each, with Remove and Add Header buttons. Adding or removing one moves focus to a sensible place, and a header error is tied to the exact field.
- Pretty-print JSON by reformatting its tokens rather than parsing it, so numbers, key order, and duplicate keys survive. Show other text as is, and describe binary responses instead of showing them.
- An empty response says it is empty.
- Only the latest request may update the response. (Done in phase 2, but needs a UI test.)

Done when axe is clean, keyboard-only tests pass, and you've listened through it with your screen reader. Your pass is the one that counts.

### Phase 4: Look (done, except trying it in Windows high contrast)

- Rebuild the layout: side by side on wide screens, stacked on small ones, and no sideways scrolling at 320 pixels.
- Rebuild the four themes on CSS variables, checked for contrast by tests. These cover text, borders, focus outlines, and hover colors, which axe only partly does.
- Follow the system's dark and contrast settings by default ("Match System"), and remember a manual choice.
- Support Windows high contrast mode.
- Share some of the portfolio's style without copying it: its charcoal, garnet, font, and corners, but not its gothic headings or castle.
- Focus outlines always show, even after a click, since NVDA's browse mode clicks buttons.

Done when every theme meets WCAG AA for text and controls, and AAA for text in the high contrast pair.

### Phase 5: Release

- The `npx` command, with the server compiled to JavaScript. (Built and tested from a local tarball, but not published.) `http-access` returned 404 on npm on November 28, 2026, so the name looks free. Check again before publishing.
- The static demo.
- Include the font's license (SIL OFL) in the published package, and the licenses of the bundled React packages. (Done)
- README: usage, one-command install, pnpm steps for a clone, and an accessibility section. The "But, why?" section stays in your own words, with the claims about Postman and Hoppscotch rechecked.
- Remove `dev` and `saving` once you're happy to lose them.
- Add it to the portfolio.

### Phase 6: Extras, if you want them

In the order I'd do them:

1. Saved requests, picking up the idea from `saving`. Leave out Authorization headers unless asked to keep them.
2. Bearer and basic auth fields.
3. Paste a curl command to fill in the form, and copy one back out.
4. Form and multipart bodies.
5. Variables, such as a base URL.
6. Request history.

## Decided

1. **Packages:** current versions throughout, including Express 5.
2. **Language:** TypeScript.
3. **Package manager:** pnpm.
4. **HTTP requests:** Node's built-in `fetch`, with no extra package.
5. **Escape:** no special behavior.
6. **Invalid JSON:** allowed, and sent as typed.
7. **Branch:** `master` is now `main`, and work goes straight to it.
8. **Hosting:** `npx` plus the static demo, and no hosted proxy.
9. **Redirects:** shown by default, with a "Follow redirects" checkbox.
10. **Headers:** name and value fields, one pair per header.
11. **Response text areas:** kept.
12. **Saved requests:** after the first release.
13. **Body on GET and HEAD:** sent without it, and the app says so.
14. **Self-signed certificates:** installed certificates only, with no way to ignore errors.

## Smallest version worth linking

Phases 1 to 3, the Send button and contrast fixes from phase 4, and the README. The demo can follow.
