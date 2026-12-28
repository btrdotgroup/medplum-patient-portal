# 0041. Keyboard focus when a session ends

Status: Accepted
Date: 2026-12-28

## Context

- This record extends [0032](0032-sign-out-after-inactivity.md), as changed by [0034](0034-page-after-sign-in.md), and 0034 itself. It changes neither. 0032 moves focus to the sign-in page's heading, for the sign-out after a period without activity only. 0034 covers the other ways a session ends, and says nothing about focus.
- A session also ends when the patient chooses "Sign out", and when Medplum answers a request with "unauthorized". The link or button that had focus then leaves the page with the rest of the signed-in portal, and the browser puts focus on the page's `body`. The next Tab starts from the top of the page, and a screen reader is given nothing that says another page has opened ([#194](https://github.com/btrdotgroup/medplum-patient-portal/issues/194)).
- On every page but Home the sign-in page replaces the one on screen, by a redirect. On Home the first page replaces it with no redirect, since both have the address `/` ([0027](0027-first-page-and-demo-patients.md)).
- A visitor who opens a bookmark while signed out takes the same redirect, and no session ended for them.
- The browser keeps a page's history state when the page is reloaded, and when the person comes back to it.

## Decision

1. **When a session ends while the portal is open, focus goes to the heading of the page that replaces it:** the sign-in page's, or the first page's on Home. This covers "Sign out" in the sidebar, in the phone's menu and on the error screen, and a session that Medplum ended.
2. **Once for each session that ends.** The heading takes focus when its page opens, and never again. A visitor who was not signed in, a page that is reloaded, apart from the case in point 4, and a page opened from a link or with Back once the note is taken keep focus where the browser puts it.
3. **The portal knows from memory, not from the page's history state.** `AuthenticationProvider` sees a signed-in patient become signed out and notes that focus is due. The first of the two pages to open takes the note. Signing in, or a reload, clears it. When a session ends behind the error screen, that screen stays, so the note waits for the page that replaces it, whether "Try again" or Back opens that page.
4. **The sign-out after a period without activity keeps its own way of moving focus,** described in 0032. Its note stays in the page's history state, so a reload moves focus to the heading again. On Home the first page can show for a moment before the sign-in page does, and its heading must not take focus in between.
5. **The page that resets a password stays on screen when a session ends behind it,** so the portal leaves focus alone there and drops the note. A person typing a new password keeps their place.
6. **The first page's heading has its width limit on a box around it.** The limit is ten characters of the page's own font. In Chrome, for a person who asks for reduced motion, a heading that holds both the limit and a focus ring before that font arrives can keep the narrower width of the font shown first, and break into three lines instead of two. It does not happen every time, and was not seen with motion allowed. The box needs the heading's font, since the limit is measured in it.

## Consequences

- A person who uses the keyboard sees the browser's focus ring around the heading, as on the sign-in page after 0032. A person who signs out with a mouse sees none.
- The next Tab goes to the first control after the heading: the email on the sign-in page, and on the first page the first of "Try a demo patient", "Create account" and "Sign in" that the portal shows. In Safari, whose Tab key skips links unless the person has changed that, it goes to the tour. The links above the heading are reached with Shift and Tab.
- The portal's other open tabs reload when a session ends, as 0032 describes, so their focus starts where the browser puts it.
- When a new build was deployed since the page was opened, a session that ends on Home can make the portal reload once to fetch the first page (0027). The note goes with the reload, so focus then starts where the browser puts it.
- On a reset link that cannot be used, the buttons change when 15 minutes pass without activity, and focus on one of them falls to the `body`, as it did before this record.
- A page that comes to replace the signed-in portal has to take the note too, with `useSessionEndFocus`.

## Alternatives considered

- **`HEADING_FOCUS_STATE` on every redirect to the sign-in page.** Not chosen: a visitor who opens a bookmark takes the same redirect.
- **`HEADING_FOCUS_STATE` on the redirect only when a session has ended.** Not chosen: the state stays with the page, so a reload would move focus again. The first page has no redirect to carry it.
- **Focus moved by `ProtectedRoute`.** Not chosen: the error screen takes its place on the page when the portal fails, so a "Sign out" there would still lose focus.
- **Focus on the first page's heading once its font has arrived.** Not chosen: on a slow connection focus would wait on the `body`, and could then be taken from where the person has moved it.
- **Focus on the email.** Not chosen: a screen reader would name a field and not the page, and 0032 already uses the heading.
