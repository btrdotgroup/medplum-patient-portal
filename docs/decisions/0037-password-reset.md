# 0037. Resetting a forgotten password by email

Status: Accepted; extended by [0043](0043-another-programs-recaptcha-script.md), under which another program's reCAPTCHA script does not count as the portal's
Date: 2026-12-23

## Context

- A patient who forgets their password cannot get back into their account: the sign-in page offers no way to reset it ([#135](https://github.com/jalantechnologies/medplum-patient-portal/issues/135)). [0007](0007-authentication.md) left password recovery to a decision of its own. The facts below were read in Medplum's code at 5.2.18 and checked on a local server of that version.
- Medplum resets a password in two requests. [`auth/resetpassword`](https://github.com/medplum/medplum/blob/v5.2.18/packages/server/src/auth/resetpassword.ts) takes an email and a project and creates a `UserSecurityRequest`, whose identifier and secret make the link. [`auth/setpassword`](https://github.com/medplum/medplum/blob/v5.2.18/packages/server/src/auth/setpassword.ts) takes both with the new password.
- A link works once, for one hour, and a newer request cancels it. Medplum checks a link only together with a password: nothing says beforehand whether a link still works. A canceled link gets the same answer as a used one, "Already used".
- Medplum's own email is titled "Medplum Password Reset" and links to Medplum's app. Its page there offers to sign in to Medplum's app, ignores the request's `redirectUri`, and offers no new link when the old one has expired.
- Medplum supports a project's own email instead ([custom emails](https://www.medplum.com/docs/user-management/custom-emails)): the request says `sendEmail: false`, and a Subscription runs a Bot for each new `UserSecurityRequest`. Only a project admin may read that record or send email, and the project needs the `bots` and `email` features, which only a super admin turns on.
- Medplum answers "ok" whether or not the email has an account. It answers differently for an email whose domain signs in to Medplum's app through another service ("Cannot reset password for external auth"), whether or not the email has an account, for an email it finds malformed, and for a reCAPTCHA token it refuses.
- Setting a password ends every session of the account, on every device. Medplum does this from 5.2.9 on: 5.2.8 leaves the sessions open.
- Whoever holds a link's secret can take over the account until the link is used or an hour has passed.

## Decision

1. **The new password is set on a page in the portal.** "Forgot your password?" on the sign-in page opens "Reset your password", which asks for the email. The email's link opens "Choose a new password", which leads to sign-in in the portal.
2. **The answer never says whether an email has an account.** "If the email you entered has an account, we have sent it a link" reads the same either way. What Medplum refuses is shown: a malformed email, a refused reCAPTCHA token, a request that failed, and an email whose domain signs in elsewhere. None of them depends on whether there is an account. For the last one the page says "We can't reset the password for this email here. Please contact your clinic." It does not mention the other service, since the portal has no such sign-in, and Medplum still accepts that email's password there.
3. **A Bot sends the email,** for password resets only, never for invitations, and only to accounts with a patient's membership that is not turned off, the same check Medplum makes at sign-in, since the portal signs in no one else. Its subscription is notified only when a `UserSecurityRequest` of the type `reset` is created. By default Medplum also notifies of updates, and using a link updates the record, which would send a second email.
4. **Bots live in `src/apps/bots/`, one folder each,** beside the frontend, as [0009](0009-folder-structure.md) leaves room for a backend. The Bot is Medplum's kind of server-side logic, not a backend of ours ([0001](0001-frontend-only-app-on-medplum.md)). It shares the frontend's FHIR constants and the function that builds the link, so the Bot and the page cannot disagree about it. Its subscription sits beside it as JSON. `npm run build:bot` bundles it into one file, which an admin pastes into Medplum's app.
5. **The Bot is a project admin with an access policy that names no resource type.** It can then read accounts, memberships and security requests and send email, and no patient's records.
6. **The secret travels in the link's fragment,** the part after `#`, which a browser sends to no server and in no referrer. The page reads it once, takes it out of the address and the history entry, and keeps it in memory only, never in storage or a log. After a reload, the page asks the patient to open the link again. Google's script never runs on that page ([0036](0036-recaptcha-on-sign-up.md)).
7. **Each request is sent once.** Medplum's client otherwise repeats a request the server did not answer: a repeated reset sends a second email that cancels the first, and a repeated password gets "Already used" for a password that was in fact saved. The page for a used link therefore also says to sign in with a password just chosen. The same covers a failure after the password is saved: Medplum saves it and uses up the link first, and ends the account's sessions after that. When ending them fails, the first answer is an error, the next try says that the link was used, and some sessions may stay open until the password changes again.
8. **The link opens for a signed-in patient too,** so its route has no guard. Saving the password ends the session in that browser, since Medplum has already ended the account's sessions, and since the link may belong to someone else on a shared computer. A refused password ends nothing. The page that asks for the email stays behind the public guard, because it loads Google's script and a signed-in patient's session is in the browser's storage: from an unusable link, a signed-in patient chooses "Sign out and send a new link" or "Sign out and sign in". A patient whose session had been idle too long is signed out as [0032](0032-sign-out-after-inactivity.md) says, but stays on this page, without the notice: it shows no record, and sending them to sign-in would lose the link.
9. **An optional setting, `VITE_PASSWORD_RESET_ENABLED`, off by default.** The portal cannot tell whether a project has the Bot, and without it a reset would promise an email that never comes. The demo keeps it off: anyone could otherwise reset the demo patients, whose addresses receive no mail.
10. **A person may leave while their request for a link is on its way.** One who leaves before Google gives a token asks for no link, as on the page to create an account ([0036](0036-recaptcha-on-sign-up.md)). After that, cutting the request short leaves nothing half done, so the next page does not wait, unlike there.

## Consequences

- An admin sets up the Bot, its subscription and the project's features once, as the README describes. On Medplum's hosted service, its staff turn the features on.
- A patient learns that a link is used or expired only after typing a password.
- Medplum answers an email with an account more slowly than one without, since it writes a record. Anyone can measure that on Medplum's API directly, so the portal cannot hide it. A failure while Medplum writes that record would also show as an error, where an unknown email gets the usual answer.
- Medplum does not run the Bot again when it fails, and the portal does not learn of it. Medplum's client in the Bot tries a request again only when the server is out of reach, busy or failing. Medplum records the failure as an `AuditEvent` of the Bot. The page tells the patient what to try when no email comes.
- Medplum's client reloads a tab when someone signs in or out in another one, so doing that clears an open form, and the page asks the patient to open the link again. That is the price of keeping the link out of the browser's storage.
- A password manager may save the new password without an email, since the link does not say whose account it is and the form cannot tell it.
- A patient who opened a page behind sign-in, asked for a new password and then signs in lands on Home, not on that page, as after creating an account ([0034](0034-page-after-sign-in.md)).
- Anyone who knows a patient's email can ask for resets again and again. Each sends an email and cancels the link before it. Medplum allows 600 such requests a minute from one address by default, so reCAPTCHA, where it is set up, is the main barrier. A link already used, and the password, are not affected.
- The browser may note the full address in its own history when it opens the link, before the page can take the secret out. The secret is then worth nothing once the link is used or an hour old.
- Setting a password proves that the patient reads the email, so Medplum marks the email verified.
- `npm run load:example` stops while the subscription is active, since it writes a `UserSecurityRequest` for each patient it invites ([0030](0030-updating-the-demo-medplum-project.md)). The README says to turn the subscription off for the load.
- A staff member who asks for a reset in the portal gets the usual answer and no email. A reset asked for outside the portal, without `sendEmail: false`, sends both Medplum's email and the Bot's.

## Alternatives considered

- **Medplum's own page and email.** Nothing to deploy. Not chosen: the patient is led to sign in to Medplum's app, which is not for patients, and is offered no new link when the old one has expired.
- **Medplum's own email with the portal's page.** Not possible: the email always links to Medplum's app.
- **The secret in the path or the query,** as Medplum's page and Better's template have it. Not chosen: the web server that hosts the portal, and its logs, would see it.
- **The link kept in the browser's storage, so that a reload keeps it.** Not chosen: it would outlive the page on a shared computer. Opening the email's link again costs one press.
- **Ending the session as soon as a signed-in patient opens a link.** Not chosen: anyone could sign a patient out by sending them a link.
- **The usual answer for an email whose domain signs in elsewhere.** Not chosen: the patient would wait for an email that never comes, and the refusal tells only about the domain.
- **A second field to type the password again,** as Better's template has. Not chosen, for the reason in [0007](0007-authentication.md): the button that reveals the password serves instead.
- **A script that sets up the Bot,** as `npm run load:example` does for the example data. Not chosen now: it needs an admin's secret for something done once.
- **Teaching `npm run load:example` that this subscription ignores invitations.** Not chosen here: it changes a safeguard of the demo, which has no Bot.
