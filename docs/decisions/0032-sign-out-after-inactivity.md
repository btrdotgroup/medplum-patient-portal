# 0032. Sign-out after a period without activity

Status: Accepted; where the session is stored, and the last activity removed when it ends, superseded by [0034](0034-page-after-sign-in.md); extended by [0041](0041-focus-when-a-session-ends.md), [0044](0044-signing-in-counts-as-activity.md) and [0046](0046-last-activity-in-the-future.md)
Date: 2026-12-16

## Context

Source: [FR1 Account](../product-requirements.md#fr1-account), "Sign-out after a period without activity". Population: patients, some of them on a shared or public computer.

- A patient who leaves the portal open on a shared computer leaves their record open to the next person who sits down. HIPAA's Security Rule names automatic logoff as a safeguard ([45 CFR 164.312(a)(2)(iii)](https://www.ecfr.gov/current/title-45/subtitle-A/subchapter-C/part-164/subpart-C/section-164.312)).
- A session lasts as long as Medplum's access token, one hour by default, whatever the patient does ([0007](0007-authentication.md)). 0007 left an idle timeout for shared computers to a decision of its own.
- Medplum's client keeps the session in the browser's `localStorage`, which every tab of the portal shares. With no storage prefix, as the portal creates it, `clear()` empties the whole of `localStorage`. Every other tab hears that as a `storage` event and reloads itself ([`client.ts`](https://github.com/medplum/medplum/blob/v5.2.13/packages/core/src/client.ts), `setupStorageListener`, 5.2.13). `signOut` asks the server to revoke the token, waits for its answer with no time limit, then calls `clear()`.
- A tab hears the `storage` events of the other tabs, never its own, and only while it is open.
- Browsers run the timers of a hidden tab late, and none while the computer sleeps. A timer is not a clock. When a computer wakes, a key press can reach the page before the late timer runs: browsers do not order the two.
- A failure in the portal's layout or its providers shows the application error screen in place of the route that failed, with the patient still signed in.
- [WCAG 2.2.1 Timing Adjustable](https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html) asks that a person be warned before a time limit ends, and given at least 20 seconds to extend it with a simple action.
- Every dialog in the portal is Base Web's `Modal`. Its `alertdialog` role, its focus lock and its return of focus are Base Web's own.

## Decision

- **Activity** is a key press, a press of a mouse button, pen or finger, or a turn of the mouse wheel, in any of the portal's tabs, signed in or not. Moving the pointer is not activity.
- **Every tab shares it.** Each tab writes the time of its latest activity to `localStorage`, at most once every 5 seconds, so a burst of scrolling is one write and not one `storage` event in every other tab per turn of the wheel. Each tab counts from the latest time any tab wrote, so the warning can come up to 5 seconds early. A tab reads that time again when its timer fires, when another tab writes it, and when it is shown again, and compares it with the clock, so a late timer or a sleeping computer never keeps a session open. Activity, "Stay signed in" included, that comes once 15 minutes have already passed signs the patient out instead of counting. Medplum's `clear()` removes the time with the session.
- **The warning.** After 14 minutes without activity, every signed-in tab shows a dialog, as an `alertdialog`, whose title and text a screen reader reads as focus moves to its "Stay signed in" button. It says the patient will be signed out within a minute, since a hidden tab or a computer waking from sleep can show it with less time left. "Stay signed in", or closing the dialog, counts as activity and closes the dialog in every tab. While the dialog is open, nothing else counts as activity: a key press that only moves focus inside the dialog does not keep the patient signed in.
- **The sign-out.** After 15 minutes without activity, the tab closes the warning, so "Stay signed in" cannot be pressed once the sign-out has begun, and asks Medplum to revoke the token, waiting at most 5 seconds for the answer. It then ends the session on this device with Medplum's `clear()`, whatever the answer, so a slow or unreachable server never keeps a record open. The "Sign out" button keeps its own sign-out, which waits for Medplum's answer. The tab then shows the sign-in page, which says "You were signed out after 15 minutes without activity." Medplum reloads every other tab when the session is cleared. Before it reloads, a tab whose own time has run out too keeps a note in its `sessionStorage`, and after the reload it shows the sign-in page with the same words. A tab that reloads because the patient pressed "Sign out" shows what it does today.
- **A session reopened later.** A tab that opens a stored session whose last activity is more than 15 minutes old, such as a tab reopened on a shared computer, signs it out the same way at once. A session with no time stored, such as one from before this change, counts from when the tab opens.
- **The notice** on the sign-in page is a status message above the form, and stays until the patient leaves the page. Focus moves to the page's heading, as it does on Home after a record is opened. The status region appears with the page and the notice enters it half a second later: a screen reader reads a change to a live region it already knows, not one that appears already holding its text.
- **The page's history state** says why the patient is on the sign-in page with a key of its own, read by that key alone, so other state can sit beside it.
- **On every screen.** The timer and the warning sit above every route, and the routes below them have an error screen of their own, so a patient left on the application error screen is warned and signed out like anywhere else.
- The two times are constants, not configuration: every deployment of the portal gets the same safeguard.

## Consequences

- A patient who reads a long record for 15 minutes without a key press, a click or a scroll is signed out, after a minute's warning.
- A screen reader in browse mode, such as NVDA's or JAWS's, keeps the keys it reads with, which never reach the page. A patient who only reads with them is warned after 14 minutes, and their "Stay signed in" keeps them signed in, as WCAG 2.2.1 asks.
- The portal counts time by the clock of the patient's computer. Changing that clock changes when the warning and the sign-out come.
- A hidden tab can show its warning, and sign out, late, but no later than when it is shown again or another tab signs out.
- Only the portal counts activity. Medplum still ends the session an hour after sign-in, active or not, and a token copied out of the browser works until then ([0007](0007-authentication.md)).
- Every tab reloads at sign-out, as Medplum already makes it do.

## Alternatives considered

- **Count pointer movement as activity.** Not chosen: a bumped mouse would keep a record open on a shared computer.
- **Share activity through a `BroadcastChannel`.** Not chosen: it keeps nothing, so a tab reopened later would not know how long the portal had been idle, and `localStorage` already tells every tab of a change.
- **A timer in each tab with nothing shared.** Not chosen: a patient reading in one tab would be signed out by another.
- **A shorter session at Medplum.** Not chosen: it ends a session at a set time after sign-in, active or not.
- **An idle-timer library.** Not chosen: the portal needs one time shared in `localStorage`, and the library's own messages between tabs would still have to be fitted to Medplum's reload of every tab at sign-out.
- **The "Sign out" button's own `signOut`.** Not chosen: Medplum's `signOut` waits for the server with no time limit, so a server that accepts the request and never answers would keep the record open.
- **A countdown in the warning.** Not chosen: a screen reader would read a changing number again and again, and the minute is short.
