# 0034. The page a patient lands on after signing in

Status: Accepted; extended by [0041](0041-focus-when-a-session-ends.md), [0042](0042-page-titles-and-focus-after-sign-in.md) and [0047](0047-requests-end-with-their-session.md); point 7 corrected by [0044](0044-signing-in-counts-as-activity.md)
Date: 2026-12-17

## Context

- This record extends [0007](0007-authentication.md), which still holds in full. 0007 says when a patient signs in and when a session ends, and not which page opens afterwards, apart from a new account, which lands on Home. Until now every sign-in on the sign-in page opened Home, so a patient who followed a bookmark to Test results, or whose session ended on Care plans, had to find the page again ([#147](https://github.com/jalantechnologies/medplum-patient-portal/issues/147)).
- The portal can be used on a shared computer ([0032](0032-sign-out-after-inactivity.md)), so the next person to sign in may be another patient.
- An address can hold what a patient chose on a record: a plan, a visit, a search or a source. The page's history state notes the record the choice was made on, and the portal drops the choice when another record is shown. An address opened from a link or a bookmark notes no record.
- Only the portal writes a page's history state. The browser keeps it when the page is reloaded, though Chrome has been seen to lose it when the reload comes within a fraction of a second of the page opening. An address, such as `/sign-in?next=...`, can be written by anyone.
- Signing out leaves the portal's other open tabs to Medplum's client, which reloads them with nothing to say why the session ended. It ends the session in this tab when the patient signs out, and also whenever Medplum answers a request with "unauthorized", in whichever tab made the request. With no storage prefix, ending a session empties the whole of `localStorage`; with one, it removes only the keys that start with it ([`storage.ts`](https://github.com/medplum/medplum/blob/v5.2.13/packages/core/src/storage.ts), 5.2.13). `sessionStorage` belongs to one tab, and a reload keeps it.
- Browsers drop background tabs to save memory and load them again when they are shown, and keep a page left for another site in a back/forward cache, which brings it back as it was. Such a tab hears nothing from the others while it is away.
- Choosing a family member's record shows it at once, and notes it in the page's history state a moment later. A session can end in between.
- A tab hears another tab's change to `localStorage` a moment late, and a reload that Medplum's client asks for starts a moment after it is asked for. In between, a request that the tab had already sent can come back "unauthorized" and take it to the sign-in page. The reload then brings back the page the tab was on before.

## Decision

1. **Signing in returns to the page that asked for it.** A visitor who opens a page behind sign-in, or a patient whose session ended on one, lands on that page, with its search, its section and its history state. This covers a session that ran out and the sign-out after a period without activity, whose notice still shows. It is the same for the form and for a demo patient on the sign-in page. A sign-in that fails changes nothing.
2. **The page is kept in the sign-in page's history state,** beside the notice's own key. After sign-in it replaces the sign-in page in the history, as Home did, so Back does not return there.
3. **Every other sign-in opens Home:** one from the sign-in page opened by itself, one from the first page, a new account, one from an address that is none of the portal's pages, such as `/login`, and one after a session that ended with a family member's record on screen. The account's own record opens at sign-in, so the same page would show the patient's own records where the family member's were, and look much the same. Each tab keeps the identifier of the record on screen in its `sessionStorage`, so it knows even when the session ended before the history state could note it.
4. **A patient who chooses "Sign out" asked for no page.** The next sign-in opens Home in every tab where a patient was signed in: after a reload, in a tab that a browser had dropped or kept in its back/forward cache, and even when Medplum never answered the "Sign out". This lasts until someone signs in successfully. A page opened afresh after "Sign out", from a bookmark for example, is kept as in 1.
5. **How a tab knows.**
   - Medplum's client keeps its keys under the prefix `medplum:`, so ending a session removes only them. When the portal starts, it moves the keys an earlier version stored without the prefix under it, so nobody is signed out by the change and no token is left under the old name.
   - "Sign out" writes a note in `localStorage` before it asks Medplum to end the session, so the other tabs hear of it before Medplum reloads them. Only a sign-in that succeeds removes it.
   - Each tab keeps, in its `sessionStorage`, the record identifier of the last patient signed in there and of the record last on screen.
   - A tab counts a patient as signed out when the note is there and a patient was signed in in that tab. A page opened afresh, which the browser tells apart from a reload (`PerformanceNavigationTiming.type`), starts with no last patient.
6. **Every choice notes its record.** When a page opens with a plan, a visit, a search or a source in its address and no record noted, the portal notes the record shown. If the session ends before it could, or the page loses its history state in a reload, the kept page notes the last patient's own record. If another patient then signs in, they open the same page without the choice.
7. **This supersedes two parts of [0032](0032-sign-out-after-inactivity.md).** 0032 relies on Medplum's client having no storage prefix, so that `clear()` empties all of `localStorage` and removes the time of the last activity with the session. With the prefix in 5, `clear()` removes only Medplum's keys, so the time stays when a session ends. Signing in takes a key press or a click, which counts as activity under 0032, so the next session still counts from then. Other tabs still hear the session end, as the removal of Medplum's `medplum:activeLogin`, and reload as 0032 describes.

## Consequences

- Another patient who signs in after a session ended opens the page the previous patient was on, with their own records and none of the previous patient's choices. The page itself says only which section was open.
- The previous patient's choice stays in the sign-in page's history state, which nothing on screen shows, until someone signs in there. The browser's own history holds the same address. The tab also keeps the record identifiers of the last patient and of the last record on screen, which say nothing about them without a session. The patient's goes when a page is opened in the tab afresh, and both go when it is closed.
- A choice in a link that a visitor opened before signing in belongs to no record yet, so it is kept for whoever signs in.
- A tab that loads again only after someone has signed in, in another tab, shows the page it was on: nobody signed in there. The choices of another patient are still dropped, unless the browser also lost the page's history state in that reload.
- A page added to the portal's routes is returned to by default. One that needs no sign-in has to be listed in `PAGES_WITHOUT_SIGN_IN`, beside the routes in `constants/routes.ts`.
- The kept page is read back only if it is a page of the portal, so history state left by an older version of the portal cannot send a patient anywhere else.
- A tab brought back from the browser's back/forward cache still shows the record it showed when it was left, until something on the page asks Medplum, as it did before this change. The next sign-in then opens Home.
- A patient who goes from the sign-in page to the first page, or to create an account, leaves the page they had opened.
- When the browser has no room to keep one of these notes, the portal goes on without it.
  - "Sign out" still ends the session. A note already there stays. With none, the next sign-in follows the rules for a page kept with no "Sign out" noted.
  - The tab keeps the record on screen in memory instead, so a family member's record still leads to Home while the page stays open. A reload while signed in notes the record again as the page loads.
  - A record identifier that cannot be written replaces the older one with nothing, so an older identifier never counts.
  - A session from an earlier version that cannot be moved under the prefix ends, and the patient signs in again.

## Alternatives considered

- **The page in the sign-in page's address, as `?next=`.** Not chosen: a link could then choose where a patient goes after signing in.
- **The page in `sessionStorage`.** Not chosen: it would outlive the sign-in page, so a later sign-in from the first page would open it.
- **Home after "Sign out" until the next sign-in, whatever is opened in between.** Not chosen: a patient who signs out each time they leave would never reach a bookmark.
- **A note in each tab's `sessionStorage` beside the shared one, which a tab writes back after Medplum's client empties `localStorage`.** Not chosen: a tab cannot tell another tab's sign-in from Medplum emptying storage, so a tab that could not reach Medplum brought an old "Sign out" back during a later session. Seen in Chrome, Firefox and Safari's engine.
- **The prefix added with no move of what is stored.** Not chosen: every patient signed in at the time would be signed out once, and their tokens would stay in `localStorage` under the old names.
- **The record on screen guessed from the page's history state.** Not chosen: a session that ends just after a family member's record is chosen left the page noted as the patient's own. Seen in Chrome and in Safari's engine.
- **Home for another patient, and the page only for the same one.** Not chosen: a page says only which section was open, never what was in it, and one rule for every sign-in is easier to foresee.
- **The family member's record opened again.** Not chosen here: the portal forgets the chosen record at sign-in, and opening it again means waiting for Medplum to say the account may still open it.
- **The address as it is, shown to the visitor as "Page not found" after sign-in.** Not chosen: a patient who types `/login` would sign in to an error.
