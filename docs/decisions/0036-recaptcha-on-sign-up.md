# 0036. Google's reCAPTCHA on the page to create an account

Status: Accepted; extended by [0037](0037-password-reset.md), under which the page that asks for a password reset loads Google's script too, and by [0043](0043-another-programs-recaptcha-script.md)
Date: 2026-12-23

## Context

- Medplum's hosted service refuses every new account that comes without a reCAPTCHA token, Google's check that a person, not a bot, is signing up. The portal sent none, so nobody could create an account in a portal that runs there ([#51](https://github.com/jalantechnologies/medplum-patient-portal/issues/51)).
- Medplum checks the token on two requests: creating an account, and asking for a new password ([`auth/routes.ts`](https://github.com/medplum/medplum/blob/v5.2.18/packages/server/src/auth/routes.ts)). When the request names a site key that is not the server's own, Medplum looks for a site of the project with that key and checks the token with that site's secret key ([`validateRecaptcha`](https://github.com/medplum/medplum/blob/v5.2.18/packages/server/src/auth/utils.ts)). It answers "Recaptcha token is required", "Invalid recaptchaSiteKey", "Invalid recaptchaSecretKey" or "Recaptcha failed", and names no field.
- Medplum reads only whether Google calls the token valid. It does not read the score that reCAPTCHA v3 gives each person, nor the action.
- A token lasts two minutes ([Google's v3 guide](https://developers.google.com/recaptcha/docs/v3)) and is accepted once ([verifying a token](https://developers.google.com/recaptcha/docs/verify)). Medplum's client sends a request again, up to twice, when the server cannot be reached or answers with a server error, and each time with the same token.
- Google's script runs with the rights of the page that loads it. It adds a second script, a badge, frames and listeners to the page, and has no way to take them out again. The portal changes pages without loading a new document, so whatever a page loads stays on every page after it.
- Since April 2, 2026, Google handles what reCAPTCHA collects as a processor for whoever runs the site, only to provide and protect the service. It no longer asks for links to its privacy policy and terms. A site may hide the badge as long as it shows "This site is protected by reCAPTCHA." ([Google's FAQ](https://docs.cloud.google.com/recaptcha/docs/faq)).

## Decision

- **An optional setting, `VITE_RECAPTCHA_SITE_KEY`.** Without it the portal loads nothing from Google, shows no notice and sends the same request as before.
- **Google's script loads only on the page to create an account**, as soon as that page opens, since Google judges better the more it sees of the page. It is acceptable there because Medplum's hosted service creates no account without it, and because the page shows no patient's record. No other page needs it.
- **Every way out of that page loads the next page as a new document**, whether the person signs up, follows a link or goes back. The router changes the address first. Then, before anything of the next page is drawn or any record is asked for, the portal reloads. Nothing of Google's runs on a page with a patient's records. A person who leaves before Google gives a token creates no account and does not wait. One who leaves after the account was sent to Medplum waits until that finishes, since cutting it short could leave an account without a patient record ([0007](0007-authentication.md)).
- **One token for each request.** The portal asks for a token when the person presses "Continue", asks for a new one each time after that, and turns off Medplum's own resending for that request alone. The token is needed only to create the user, so finishing an account Medplum already created asks for none.
- **A check that fails says so.** A token Medplum refuses shows Medplum's reason. When Google's script is blocked, gives no token or takes longer than 15 seconds, the page says that nothing was sent and what to try, and Google's own reason goes to the browser's console, where whoever runs the portal can find a wrong site key. The next "Continue" tries again, and loads the script again when it had not finished loading. The unfinished one stays in the page, since a browser runs a script that is on its way even after it is taken out, and the portal has to know it is there to load the next page as a new document.
- **Google's words in place of its badge.** "This site is protected by reCAPTCHA." stands under "Continue", and `style.css` hides the badge with the rule Google gives for it. The badge is fixed to the corner of the window, where it can cover the form on a small screen.
- **One service and one component.** `RecaptchaService` is the only code that calls Google. `Recaptcha` loads the script and shows the notice together, so a page cannot do one without the other. `PAGES_WITH_RECAPTCHA` lists the pages the script may stay on.

## Consequences

- A person can create an account in a portal on Medplum's hosted service, once its admin has registered keys with Google and added them to the Medplum project, as the README describes.
- **What Google sees.** Google learns the network address and browser of everyone who opens the page to create an account, that they opened it on this portal, and what its script gathers about their device and how they use the page. That someone is signing up with a clinic can be sensitive in itself, so whoever runs the portal covers it in their privacy notice.
- **What Google's script could reach.** The portal gives it no name, email or password. But it runs with the page's rights, so it could read what is typed there, and the new session in the browser's storage in the moment between sign-in and the new document. On a shared computer it could also read the identifiers of the last patient and the last record opened in that tab, which the portal keeps after a sign-out ([0034](0034-page-after-sign-in.md)). They name no one and open no record. The portal trusts Google with this on that page, and on no other.
- **What stays afterwards.** No script, badge, frame or listener. Google leaves one entry of its own in the browser's storage for the portal's address, `_grecaptcha`, and a cookie, `_GRECAPTCHA`, on its own address. The portal reads neither, and leaves them.
- reCAPTCHA is a light barrier here: Medplum does not read the score, so a token Google gives to a likely bot is accepted too. Medplum's limit on new accounts from one address still applies.
- When Medplum's answer to a new account is lost, or the server fails, the person sees the general error at once, instead of after two more tries, and presses "Continue" again. If Medplum had created the user after all, the next answer is "Email already registered", as it already was after Medplum's own resends ([0007](0007-authentication.md)).
- A person whose browser blocks Google cannot sign up on a server that requires reCAPTCHA. They are told why.
- Leaving the page to create an account takes a moment longer when the setting is on, since the next page loads as a new document. Without a connection the browser shows its own offline page instead, until the person reloads. That is the price of keeping Google's code off the next page.

## Alternatives considered

- **Taking the script and the badge out of the page when the person leaves it.** Not chosen: removing a script does not stop code that already ran, so its listeners and timers would stay on the pages with records.
- **Loading the script when "Continue" is pressed.** Fewer people would reach Google. Not chosen: Google advises against it, since it would judge people without having seen them use the page, and each sign-up would wait for the download.
- **Loading the script in a frame of its own.** The form would be out of its sight only if the frame had another address, which means a second site to host and to register with Google, and Google describes no such setup.
- **Keeping Google's badge.** Not chosen: on a small screen it can cover part of the form, and Google allows its words in its place.
- **`initRecaptcha` and `getRecaptcha` from `@medplum/react`.** Not chosen: the portal does not use that package ([0002](0002-base-web-for-the-ui.md)), and they neither notice a script that failed to load nor stop waiting for one.
- **A Bot, or a server of our own, that creates the account.** It would keep Google out of the browser. Not chosen: it would let bots create accounts, which is what Medplum's check is there to stop.
