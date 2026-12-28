# 0042. Page titles, and focus after signing in

Status: Accepted
Date: 2026-12-28

## Context

- This record extends [0034](0034-page-after-sign-in.md), which says which page opens after signing in, and nothing about how a patient learns which one it is.
- Every page of the portal had one title, "Patient Portal". After signing in, focus was on the page's `body`: the form or the button that had it had left the page. A screen reader was given neither a new title nor a heading, and the next Tab started from the top of the page ([#175](https://github.com/btrdotgroup/medplum-patient-portal/issues/175)).
- WCAG 2.2 asks for a title that describes the page ([2.4.2 Page Titled](https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html), level A).
- A title shows in the browser's tabs and is kept in its history, which people who share a computer can read.
- The portal moves focus to a page's heading when the page's history state holds `HEADING_FOCUS_STATE` ([0032](0032-sign-out-after-inactivity.md)). The browser keeps that state when the page is reloaded, and when the patient comes back to it.
- A sign-in on the sign-in page, and a new account, reach the next page by a redirect. A demo patient who signs in on the first page does not: the first page and Home share the address `/` ([0027](0027-first-page-and-demo-patients.md)).
- Where the portal uses reCAPTCHA, the page after creating an account loads as a new document ([0036](0036-recaptcha-on-sign-up.md)). Anything kept only in memory is lost there. The history state is not.

## Decision

1. **Every page and screen sets a title: its own name, then the portal's,** such as "Test results - Patient portal". Where the name is the page's heading, both come from one constant or property. Two headings are not used: Home's greets the patient by name, so its title is "Home", and the sign-in page's already ends with the portal's name, so its title is "Sign in".
2. **No title holds anything from a record,** nor a patient's name, whichever record is open and whatever is chosen on the page. A page whose heading changes with its step, such as a password reset, changes its title with it.
3. **While the portal loads, the title is the portal's name alone,** so that it never names a page that is no longer on screen.
4. **After signing in, or creating an account, focus goes to the heading of the page that opens.** The guard that sees the sign-in happen passes `HEADING_FOCUS_STATE`: `PublicRoute` with its redirect, and `ProtectedRoute` by replacing the history entry when a demo patient signs in on the first page. The replacement also takes the section off the address, as [0033](0033-first-page-dates-and-sections.md) asks.
5. **Only a sign-in on that page counts.** A patient who is already signed in and opens the sign-in page's address, or a bookmark, keeps focus where the browser puts it.
6. **Focus moves once.** Behind sign-in, the portal removes the note from the history state as soon as the page is drawn, in the same step that notes whose record the page shows. Back, Forward and a reload then leave focus alone. The sign-in page's own note stays, as before.
7. **A page that is drawn again gets the note again.** Its first heading, which had focus, has left the page, and the note is already gone. This happens in two cases:
   - A family member's access ends while their record is open, so the portal goes back to the account's own record. The page then takes the note only when nothing has focus. A patient who has moved to the menu or the header keeps their place, and so does one who chooses another record in the header.
   - The patient chooses "Try again" on a page that failed. The button leaves the page with the error.
8. **A page that fails gives focus to the error's heading,** but only when nothing on the page has it. A patient whose focus is in the navigation keeps it.

## Consequences

- A new page sets its title with `usePageTitle`, and gives its `h1` the reference from `useHeadingFocus` and a `tabIndex` of -1. A test lists every route with its title, and fails when a route is missing from the list.
- A person who signs in with the keyboard sees the browser's focus ring around the heading. One who signs in with a mouse does not, with one exception: after a new account with reCAPTCHA the page is a new document, and a browser can draw the ring there whatever the person used.
- The next Tab goes to the first control after the heading. Safari's Tab key skips links, unless the person has changed that, so there it goes to the next control that is not a link. The menu and the choice of record, which come before the heading, are reached with Shift and Tab.
- When a visit or a care plan in the address opens its details, focus goes on to them from the heading. When they close, it goes to the first control after the heading, not to the `body`.
- "View appointments" after a booking, and opening a family member's record, use the same note, so they too move focus once.
- When a family member's access ends, focus goes to the page's heading on every page, where until now it did so only on Home, just after the record was opened.
- A person who leaves the page to create an account while the account is being created lands on a page that loads as a new document, with focus where the browser puts it.

## Alternatives considered

- **A title on each route, set in one place.** Not chosen: one route can show several headings, as a password reset does, and an error or the loading screen replaces a page on any route. The words would be written a second time, away from the heading.
- **The title set only after signing in.** Not chosen: it would go stale on the next page.
- **The note kept in memory only.** Not chosen: it would be lost when the page after a new account loads as a new document.
- **The note left in the history state.** Not chosen: every Back to that page would take focus from where the patient has moved it, and every reload would move it again.
- **Focus on the page's `main` landmark.** Not chosen: a screen reader could read the whole page, where the heading is its name.
