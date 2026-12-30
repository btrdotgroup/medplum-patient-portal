# 0046. A last activity in the future

Status: Accepted
Date: 2026-12-29

## Context

- This record extends [0032](0032-sign-out-after-inactivity.md) and [0044](0044-signing-in-counts-as-activity.md). The portal counts the time without activity from the time of the last activity, which every tab shares in the browser's `localStorage`, by the clock of the patient's computer. 0032 says that changing the clock changes when the warning and the sign-out come. It does not say what happens when the last activity is then in the future.
- It is in the future when the clock is set back after the portal was used, such as when a library computer that ran 45 minutes fast is corrected, or when a correct clock is set back two hours by mistake. The warning and the sign-out then waited for the clock to pass that time again, key presses and clicks did not replace it, and nothing on screen said so ([#191](https://github.com/btrdotgroup/medplum-patient-portal/issues/191)). On a computer that runs an hour or more fast nobody can sign in: Medplum's client takes the new token, which lasts one hour, for an expired one.
- The time stays in the browser when a session ends ([0034](0034-page-after-sign-in.md), point 7). A new sign-in writes over it ([0044](0044-signing-in-counts-as-activity.md)). An open session, a stored session opened again, and the other tabs do not.
- Browsers keep a timer's delay in 32 bits, about 24.8 days. Some longer ones, such as 30 days, run at once, so with a last activity 30 days ahead the portal checked up to 200 times a second.
- Without a change to the clock, a time in the future is never more than a moment ahead: every tab runs on the same computer, and browsers can read its clock a few milliseconds apart.
- Nothing the portal stores says when the clock was changed, or how long ago an activity in the future really was. Changing the time zone does not move the clock that the portal reads.

## Decision

1. **A last activity in the future counts as now, and the current time is saved in its place.** The warning then comes 14 minutes later and the sign-out 15 minutes later, unless the patient is active. Because the time is saved, later checks and the other tabs go on from it, and do not start the count again.
2. **It is replaced wherever the portal reads it:** when a session opens, when the tab's timer runs, when the tab is shown again, when another tab saves a time, and at "Stay signed in". While no warning is open, it is also replaced at a key press, a press of a mouse button, pen or finger, or a turn of the mouse wheel, signed in or not.
3. **The patient is not signed out for it.** Someone may be using the portal at the moment the clock is corrected.
4. **There is no margin.** A time a few milliseconds ahead is replaced too: it was saved a moment ago, so counting from now changes nothing the patient could notice.
5. **When the browser refuses to save the time,** the tab replaces the time it keeps in its own memory in the same way.

## Consequences

- The protection of a shared computer no longer stops. In an open tab whose timer runs on time, the portal reads the time again at most 14 minutes after the last activity, or 15 once the warning is open. So a patient who walks away just before the clock is set back is then signed out about 30 minutes after their last activity at the latest, not 15. A hidden tab's timer can run late, as 0032 says, so for that tab there is no such limit: it warns or signs out when its timer runs, or when it is shown again. Setting the clock back again starts the count again. Medplum still ends the session an hour after sign-in ([0007](0007-authentication.md)).
- A warning that is open when the clock is set back, and that nobody answers, closes at the next check and comes back 14 minutes later when the last activity is then in the future. After a smaller change it comes back sooner, or stays open for as much longer than its minute as the clock was set back.
- A stored session opened again with a time in the future opens, and is signed out after 15 minutes without activity, even if the patient left it longer ago than that. Medplum's server refuses the session an hour after sign-in, whatever the computer's clock says, so no more of the record loads after that.
- When the clock is set back while the computer sleeps, and the last activity is in the future when it wakes, the portal cannot tell how long it slept. The session stays open, and is signed out after 15 minutes without activity. The same hour limits what it can load.
- When the clock is set back between the press on "Sign in" and the start of the session, and the time of the press is then in the future, the count starts with the session, not at the press as 0044 says. A sign-in that finishes more than 15 minutes after the press is then not signed out at once.
- A clock set back by less than the time without activity leaves the last activity in the past, and the portal cannot tell. The time without activity counts as shorter by as much as the clock was set back. This holds after a sleep and for a late sign-in too: after 20 minutes and a change of one minute, the last activity is 19 minutes old, and the patient is signed out at the next check.
- A clock set forward still signs the patient out at the next check, as 0032 says, once it passes 15 minutes after the last activity.

## Alternatives considered

- **Sign the patient out.** Not chosen: a patient in the middle of reading would lose their page because the computer corrected its clock, even by a second.
- **Count it as now without saving it.** Not chosen: every check would start the count again, so the sign-out would never come.
- **Sign out only when the time is far ahead, such as more than 15 minutes.** Not chosen: the size of the correction says nothing about whether the patient is still there.
- **Measure the time without activity with the browser's own running time, `performance.now()`, beside the clock.** Not chosen: it would keep to 15 minutes in an open tab, but each tab has its own, some browsers stop it while the computer sleeps, and it is gone when the tab closes. The portal would need both, for the 15 minutes at most that it would save.
- **Limit the timer's delay.** Not chosen on its own: it would end the repeated checks, and the patient would still not be signed out. With the time replaced, the delay is never longer than 14 minutes.
