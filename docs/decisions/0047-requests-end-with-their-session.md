# 0047. Requests end with their session

Status: Accepted
Date: 2026-12-30

## Context

- This record extends [0007](0007-authentication.md), which says how a patient signs in and out. It also changes one thing that [0034](0034-page-after-sign-in.md) describes: Medplum's client no longer ends the session whenever a request is answered "unauthorized".
- The portal can be used on a shared computer, where the next person signs in in the same browser tab ([0032](0032-sign-out-after-inactivity.md)). A request that the first patient's pages sent can still be open then.
- Medplum's client answers every "unauthorized" (HTTP status 401) the same way: `handleUnauthenticated` calls `clear()`, which ends whichever session is there, and removes everything the client stored, the code verifier that a sign-in under way needs to finish included. It never compares the answer with the session that asked ([`client.ts`](https://github.com/medplum/medplum/blob/v5.2.13/packages/core/src/client.ts), 5.2.13, and the same on Medplum's `main` on December 29, 2026). So a late answer signed the next patient out, or made their sign-in fail with "Missing code verifier" ([#176](https://github.com/btrdotgroup/medplum-patient-portal/issues/176)).
- Other late answers reach the next session too. Medplum's `signOut` calls `clear()` whenever its own request is answered, so a slow "Sign out" that the sign-out after a period without activity overtook ended the next session. A late record was kept in the client's cache, and a late answer to `auth/me`, the request for the signed-in patient, put the earlier patient back.
- An unfinished sign-in or sign-up is a late answer too. Its last requests, for the token and for `auth/me`, could open the session of the person who had left it, in place of the one who had signed in since. A late refusal signed that second person out.
- A tab that the browser had put away hears nothing of what the others do ([0034](0034-page-after-sign-in.md)). When it comes back it still holds the ended session, and the "unauthorized" that its next request gets ended the session of whoever had signed in in another tab.
- The portal has no refresh token ([0007](0007-authentication.md)), so the client never renews a session.
- An `AbortSignal` ends the browser's wait for an answer, and the reading of it. Medplum's server finishes a request it has already received.

## Decision

1. **Every request belongs to the session it was sent in, and ends with it.** The portal's client, `SessionBoundMedplumClient`, extends Medplum's. It gives each request the `AbortSignal` of its session, and aborts it when the client ends that session, whatever the reason: "Sign out", the sign-out after a period without activity, or an "unauthorized" answer. A request that waits to be sent again after a failure ends too. The time between two sessions counts as a session of its own. Medplum's client asks for the token outside `wrappedFetch`, the method that the other requests go through, so the portal's client also gives it a `fetch` that adds the signal to a request without one.
2. **The last person to press "Sign in" or "Continue" is the one who is signed in.** Pressing either ends a sign-in or a sign-up that has not finished. When that earlier attempt then fails, it leaves the session of the later one alone.
3. **"Unauthorized" ends a session only when that session asked.** The client compares the token the request was sent under with the one stored in the browser. When they are the same it leaves the answer to Medplum's own handling, so a session that Medplum has ended still ends at once.
   - An answer to a request sent with no session ends nothing. A page can send one as it closes, such as the check that follows a failed booking.
   - In a tab whose session another tab has ended, only that tab is signed out, and nothing in the browser's storage that belongs to a sign-in under way is removed.
   - In a tab whose session another one has replaced, the tab loads again, once, and shows the current session, as Medplum's client makes every other tab do. Its requests stay unanswered until then, so no error shows for a moment.
4. **Requests end when the session does, not when the patient presses "Sign out".** The session ends once Medplum has answered the sign-out, or could not be reached. A booking sent just before has reached Medplum by then.
5. **A sign-out that finishes late ends only the session it was asked to end.** `AuthenticationService` notes the token before it asks Medplum, and clears the session only while that token is the current one.

## Consequences

- Nothing keeps a session open that Medplum has ended, and nothing new is stored. Signing out does the same on the device as before, and also drops the earlier patient's unfinished answers.
- A booking or a request for family access that is under way at sign-out may still be made, as before. The patient finds it at their next sign-in.
- A person who presses "Sign out" in a tab that still shows an ended session signs out whoever is signed in in that browser, as before: on a shared computer that is the safe side. Medplum is asked to end the old session, not the current one, whose token then works until it expires, an hour after sign-in.
- A sign-up that someone else's sign-in ends between its steps can leave an account with no patient record. Its owner can then neither sign up again nor sign in, as 0007 says of a person who leaves the page at that point. Only a project admin can fix the account.
- An answer that is half received when the session ends makes Medplum's client write "Error parsing response" and "The session has ended." to the browser's console. It is not a failure, and the patient sees nothing.
- If the portal asks for refresh tokens one day, this record has to be looked at again: a renewal changes the token that points 3 and 5 compare.
- An upgrade of `@medplum/core` has to keep `wrappedFetch` and `clearActiveLogin`, two public methods, and the `fetch` option. The tests use the real client, so they fail if it does not.

## Alternatives considered

- **A client of its own for each session.** Not chosen: every client shares the session stored in the browser, so the old client's `clear()` would still end the new session. It would also mean building the whole portal again at each sign-in.
- **Only ignoring a late "unauthorized".** Not chosen: a late record or a late `auth/me` would still reach the next session, and the pages' later steps would be sent with the next patient's token.
- **Aborting when "Sign out" is pressed.** Not chosen: it could stop a booking before it reached Medplum, and it would not cover a session that ends in another way.
- **Letting an unfinished sign-in go on until the later one succeeds.** Not chosen: when the earlier one finished first, the person who had just pressed "Sign in" saw someone else's record.
- **Medplum's `onUnauthenticated` option.** Not chosen: the client calls it after `clear()`, when the session is gone.
- **The `fetch` option alone, without `wrappedFetch`.** Not chosen: a request can wait in the client before `fetch` is called, and by then another session may have started.
- **`AbortSignal.any`, to join a request's own time limit with its session.** Not chosen: Firefox 114 and Safari 16.4 do not have it.
- **A page that loads again at every sign-out.** Not chosen: it would lose the focus that [0041](0041-focus-when-a-session-ends.md) moves to the next page's heading.
