# 0043. Another program's reCAPTCHA script

Status: Accepted
Date: 2026-12-29

## Context

- This record extends [0036](0036-recaptcha-on-sign-up.md), under which every page after one with Google's reCAPTCHA script loads as a new document, so that nothing of Google's that the portal loaded runs on a page with a patient's records.
- The portal knew the script was there by looking in the page for any script with Google's address. A script that something else adds, such as a browser extension, has the same address. When it is added on every load, each load led to another, and no page opened, with or without a reCAPTCHA key ([#209](https://github.com/btrdotgroup/medplum-patient-portal/issues/209)). No extension that does this is known.
- Another program can also take the portal's script out of the page, or give its own script the `id` the portal used. In the first case Google's code stayed on the next page. In the second, signing up never finished.
- Every reCAPTCHA script on a page shares one object, `window.grecaptcha`. When another program's script is ready, that object exists and its `ready()` answers at once, but it refuses the portal's site key until shortly after the portal's own script has loaded: up to 0.2 seconds later in our checks, and longer on a slow connection.
- Google's script can call a function of the page when it has finished loading, named in its address with `onload`. Google describes it for reCAPTCHA v2, and its [guide to v3](https://developers.google.com/recaptcha/docs/v3) allows it there too. With Google's real scripts in Chrome, Firefox and WebKit, the site key was accepted at that call every time, whichever other reCAPTCHA script was in the page, and with two scripts of the portal.

## Decision

1. **The portal remembers the scripts it added,** in memory, and does not look for them in the page. The memory lasts exactly as long as the document, which is as long as Google's code can run. A script that failed to load, or that came back empty in a page with no other reCAPTCHA, is forgotten, unless Google calls the portal back after all (point 3).
2. **Only the portal's own script calls for a new document.** Another program's script does not, on any page.
3. **The portal asks for a token only once Google has called it back,** whatever `window.grecaptcha` already holds. The function is `onPortalRecaptchaReady`, on `window`. The call does not say which script it comes from, and does not need to: the site key is accepted from then on, for the whole page. The portal keeps the object it finds at that call, so signing up still works when another program replaces or deletes `window.grecaptcha` afterwards. A call that comes while there is no such object is ignored.
4. **No call within the time limit means that the script is loaded again** at the next "Continue" or "Send link", as 0036 says. This also covers a script that came back empty beside another program's reCAPTCHA. A call that comes late still counts, for the request that is waiting or for the next one. A request that has already failed, or whose page the person has left, asks for no token then.

## Consequences

- With another program's reCAPTCHA script in the page, every page opens as usual, and a person can create an account or ask for a password reset.
- Another program's script stays on pages with a patient's records. The portal cannot keep it out: whatever added it already has the page's rights, and adds it again after each load.
- A script that came back empty beside another program's reCAPTCHA is noticed only after 15 seconds, and the page after it loads once as a new document, though nothing of Google's ran.
- A program that replaces `onPortalRecaptchaReady` keeps the portal from learning that Google is ready. The person is told that reCAPTCHA could not finish, and the next try sets the function again.
- If the object the portal keeps stopped working and another one took its place, no later try would work until the person reloads the page, as the error suggests. In our checks with Google's real scripts the object never changed.

## Alternatives considered

- **A mark on the script the portal adds, looked for in the page.** It stops the reloads. Not chosen: the mark leaves the page when another program takes the script out, and Google's code would stay on the next page.
- **Asking for a token when the portal's script has loaded.** Not chosen: beside another program's reCAPTCHA, Google still refuses the site key at that moment.
- **Asking again and again until Google accepts the site key.** Not chosen: a wrong site key is refused with the same words, so its reason would reach the console only after the time limit.
- **A limit on the number of reloads.** Not chosen: the first page would still load more than once for nothing, and a limit reached for the wrong reason would leave the portal's own script on a page with records.
- **Taking out the other program's script.** Not chosen: code that already ran stays, and the program can add it again.
