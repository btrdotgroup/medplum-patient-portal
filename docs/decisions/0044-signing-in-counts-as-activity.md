# 0044. Signing in counts as activity

Status: Accepted; extended by [0046](0046-last-activity-in-the-future.md)
Date: 2026-12-29

## Context

- This record extends [0032](0032-sign-out-after-inactivity.md), which says what counts as activity: a key press, a press of a mouse button, pen or finger, or a turn of the mouse wheel. It corrects the reason given in [0034](0034-page-after-sign-in.md), point 7.
- 0034 keeps the time of the last activity in the browser when a session ends, because "Signing in takes a key press or a click, which counts as activity under 0032". A click on its own does not count: the portal listens for `keydown`, `pointerdown` and `wheel`. A press through Firefox's accessibility interface, which assistive software uses, sends only `mousedown`, `mouseup` and `click`, and the browser can fill in the email and password by itself.
- A patient who signed in that way, more than 15 minutes after the last activity in that browser, was signed out at once, and again each time they tried ([#189](https://github.com/btrdotgroup/medplum-patient-portal/issues/189)). It was the same for a demo patient and for a new account.
- Medplum's client tells the other open tabs of a new session before the tab that signs in shows it, and those tabs load again at once. A tab that then finds an old time ends the session for every tab.
- Medplum's client also starts a session by itself: when a page with a stored session loads, and when it renews a token. Nobody did anything then.
- Before it asks for the session, Medplum's client sends one request to check a password, and two or three to create an account. Google's reCAPTCHA can take up to 15 seconds before the first of those ([0036](0036-recaptcha-on-sign-up.md)). A computer can sleep during any of these. The answer then comes when it wakes, or Medplum's client sends the request again.
- In Chrome, a tab that hears that a stored value was removed finds nothing stored, even when the other tab writes a new value right after.

## Decision

1. **Signing in is activity, at the moment the patient presses the button.** The portal notes the time when the patient presses "Sign in", "Continue" or a demo patient's button. Once Medplum has accepted the password, or created the account, the portal saves that time as the last activity, just before it asks Medplum for the session. This one step is shared by the form, a demo patient, a new account, and a sign-in after a password reset or on the way to another page. So every new session counts its 15 minutes from the press, whatever time was stored, even one in the future.
2. **Nothing but a sign-in saves the time this way.** The time is not saved when a stored session is opened again, when Medplum's client renews a token, or when Medplum refuses the password. A stored session opened after more than 15 minutes is still signed out at once.
3. **A sign-in that finishes more than 15 minutes after the press is signed out at once,** whichever of Medplum's answers was late, such as on a computer that slept in between: nobody may be in front of it any more. A key press made before the portal asks for the session does not count, since the time of the press replaces it.
4. **The new time is written over the old one,** never removed first, so no other tab finds it missing.
5. **When the browser refuses to save this one value, the old one is removed and the tab counts from its own memory.** The sign-in still finishes, and the warning and the sign-out still come after 14 and 15 minutes. In a browser with no room left at all nobody can sign in, as before: Medplum's client has to store the session itself, and the portal says "Something went wrong. Please try again."

## Consequences

- Signing in works the same whichever events the patient's software sends.
- A click on its own still does not count as activity once the patient is signed in. A patient whose software sends nothing else is warned after 14 minutes, and "Stay signed in" keeps them signed in, as 0032 says.
- A slow answer from Medplum takes its few seconds off the first 15 minutes.
- The time of the press can replace a slightly later one, when the patient presses a key while Medplum answers. The count then starts a few seconds earlier than it would have.
- A key press made while the portal waits for the session itself, Medplum's last answers, still counts as activity. On a computer that slept at that point and is woken with a key, the record opens, as before.
- A late sign-in can show the page behind sign-in on the way out, until Medplum has answered the sign-out, for at most 5 seconds. This is how 0032 signs out any session whose time has run out, and it was so before.
- When Medplum accepts the password and then refuses the session, the new time stays. It keeps no session open, since the portal ends any session stored in the browser at that point, as before.
- When the browser refuses to save the time, a tab knows nothing of the activity in the others, so it can warn and sign out while the patient is active in another tab. A reload starts its count again. So does the start of the session: a sign-in that finishes after the computer slept then stays open.
- A new way of signing in has to go through the same step of `AuthenticationService`.

## Alternatives considered

- **Count `click` as activity.** Not chosen: it would still depend on which events each tool sends, and it would change what keeps a session open on a shared computer.
- **Save the time once Medplum has answered.** Not chosen: the other tabs have loaded again by then, and the check for inactivity may have started.
- **Save the time when the portal sees a patient become signed in.** Not chosen: a stored session opened again, and one that Medplum's client renews, look the same from there.
- **Save the time when Medplum has accepted the password.** Not chosen: after a sleep in between, the record would open with a new 15 minutes, in front of whoever woke the computer.
- **Refuse a late sign-in before asking Medplum for the session.** Not chosen: the form would stay filled in, ready for the next person to press "Sign in", and it would not cover an answer that is late only then.
- **Remove the time when a session ends,** as before 0034. Not chosen: a session can run out while no tab of the portal is open to remove it, and the next sign-in would still find the old time.
