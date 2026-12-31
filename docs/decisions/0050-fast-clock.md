# 0050. Signing in on a device whose clock is fast

Status: Accepted
Date: 2026-12-30

## Context

- This record extends [0007](0007-authentication.md), which says how a patient signs in.
- Medplum answers a sign-in with an access token that is valid for one hour by default, counted by the server's clock. Before Medplum's client keeps the token, `verifyTokens` compares its end with the clock of the device ([`client.ts`](https://github.com/medplum/medplum/blob/v5.2.13/packages/core/src/client.ts), 5.2.13). On a device whose clock is an hour or more fast, every new token looks expired, so the client refuses it.
- The patient's email and password were right, yet the alert read "Unauthorized; Token expired", at every try ([#218](https://github.com/btrdotgroup/medplum-patient-portal/issues/218)).
- A device can show the right time and still be hours off, when its time zone is wrong and its clock was set by hand to match.
- A patient often cannot correct the clock of a shared computer, such as one in a library.
- The client refuses a token in the same way on a device whose clock is right, when it slept for an hour between asking for the token and reading it. A token's end is rounded down to a whole second, so this can happen up to a second before the hour is over.

## Decision

1. **When Medplum's client refuses a new token as expired, the portal says that the device's date, time or time zone looks wrong,** and asks the patient to fix it or to use another device. The text is short, so that a demo patient's alert, which also names the patient, stays in view in a small window. The sign-in form, the demo patients and a sign-in after a password reset all show it, since they share one step of `AuthenticationService`.
2. **"Create your account" gives its own advice:** fix it and choose "Continue", or sign in on another device with the same email and password. The account and its patient record exist by then, so creating the account again on another device ends in "Email already registered".
3. **Only the client's own refusal counts.** The portal recognizes it by the outcome the client throws, `unauthorizedTokenExpired`, which Medplum exports. An answer from Medplum's server is never that same object, whatever its code or its text, so it keeps its own reason. So does a wrong password, which Medplum refuses before there is a token.
4. **After a wait of an hour for the token, less the second that is lost to rounding, the portal says "Something went wrong. Please try again."** The token can then have expired on the way, on a device whose clock is right. The wait is counted from the request for the token, not from the press on "Sign in".
5. **The portal never accepts the refused token,** and leaves no session on the device, as after any sign-in that fails.

## Consequences

- Medplum has started a session by the time its client refuses the token. The portal never gets to see that token, so it cannot revoke it. The session ends on the server within the hour. It was so before this decision.
- The client compares two clocks and cannot tell which one is wrong. If the server's clock is an hour or more slow, every patient is told that their own device is wrong. Whoever gets many such calls checks the server's clock first.
- A device whose clock is less than an hour fast, or slow, signs in as before.
- A stored session still opens on a fast clock: Medplum's client compares the token's end with the clock only when the token is new. When the clock jumps ahead, so that the last activity looks 15 minutes old or more, the portal signs the patient out for inactivity ([0032](0032-sign-out-after-inactivity.md)). This message comes when they sign in again.
- If the Medplum project gives its tokens a shorter life than an hour, the message comes from a smaller error of the clock. After a sleep longer than that life and shorter than an hour, it would blame a clock that is right.
- An upgrade of `@medplum/core` has to keep `unauthorizedTokenExpired` as what the client throws. The tests use the real client, so they fail if it does not.

## Alternatives considered

- **Accepting the token anyway.** Not chosen: the check is inside Medplum's client, in a private method.
- **Recognizing the error by its issue code, `expired`.** Not chosen: an answer from Medplum's server can carry the same code, and would then blame a clock that is right.
- **Comparing the device's clock with the server's before each sign-in.** Not chosen: it needs a request of its own, and the client's refusal already tells.
- **The general message alone.** Not chosen: trying again fails until the clock is corrected.
