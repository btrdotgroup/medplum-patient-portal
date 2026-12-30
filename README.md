# Patient Portal

An open source patient platform on [Medplum](https://www.medplum.com/), built by [Better](https://btr.group/). A patient has one account and sees, in one place, what every hospital and clinic they have visited recorded about them, each record showing where it came from.

A patient signs in on a phone or a laptop and sees their own health record, manages appointments, messages their care team, follows their care plans and sees their bills. The platform runs one Medplum project, which holds every patient's account and the records from every source. A clinic can also run its own copy for its own patients.

## Status

Early development. Anyone who opens the portal without signing in sees a first page that says what the portal is, with a tour of its pages, steps for developers, and, on the demo, the demo patients to sign in as ([decision 0027](docs/decisions/0027-first-page-and-demo-patients.md)). A person can create their own account where the portal and its Medplum project allow it ([Patient sign-up](#patient-sign-up)). A patient who forgot their password can reset it by email where the portal is set up for it ([Password reset](#password-reset)). A patient can sign in with their Medplum account, see Home with their ongoing care plans, how many sources their records come from, their next visit, their care plans with the clinic of each, and when the portal last received their records, see a summary of their health in Health profile, with how many sources it draws on, when the portal last received their records, and any other names their clinics recorded them under, see their prescriptions in Medications, see their lab reports and their results in Test results, see their current and past care plans, their goals, their referrals and orders, and the clinicians on their care teams in Care plans, see their conditions, allergies, procedures, immunizations, measurements, family history and devices in Health records, together newest first or by kind, see their upcoming and past visits, with each clinic's address and how to prepare, in Appointments, see which clinic sent each condition, allergy, procedure, immunization, measurement, prescription and test report, see when the portal received each record, open the record of a family member they look after from the switcher in the header, where the clinic has given their account access to it, move around the portal on a phone or a laptop, and sign out, or be signed out after 15 minutes without activity. The screens for the rest of their health record come next.

## Demo

Try the portal at [patient-portal-demo.btr.group](https://patient-portal-demo.btr.group). Its first page lists the demo patients, each with their email and password, and signs in as one in a click. You can also sign in as any of the seven demo patients that [Example data](#example-data) lists, each with their own journey and email, and the shared password `OakHarborMaplePine26`: Eleanor Walsh, for example, signs in with `eleanor.walsh@example.com`. The patients and their records are synthetic, and each record shows where it came from. The demo offers no sign-up and no password reset, and its patients cannot send a family care request, since everyone signed in as the same patient would read what one visitor typed into it ([decision 0031](docs/decisions/0031-demo-patients-send-no-family-care-requests.md)). Everyone who signs in as the same patient shares that patient's account, so each visitor can see the network address, browser and operating system of the others signed in as that patient within the past hour, and sign them out ([decision 0023](docs/decisions/0023-hosting-the-demo-on-cloudflare-pages.md)).

## Prerequisites

- Node.js 26.13.0, the version in `.nvmrc`. With nvm, run `nvm use` in the project folder.
- A Medplum server with a project and a patient account in it, set up as in [Patient access](#patient-access). For local development, [run Medplum locally](https://www.medplum.com/docs/contributing/run-the-stack) and load the example patients as in [Example data](#example-data).

## Getting started

```sh
npm install
cp .env.example .env.local
npm run serve
```

Fill in `.env.local` before starting:

| Variable                          | What it holds                                                                                                                                                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `VITE_MEDPLUM_SERVER_ADDRESS`     | The Medplum server's address, for example `http://localhost:8103/`                                                                                                                                                                                     |
| `VITE_MEDPLUM_PROJECT_IDENTIFIER` | The identifier of the Medplum project the patients belong to. Patient accounts belong to a single project, so sign-in needs it                                                                                                                         |
| `VITE_SIGN_UP_ENABLED`            | `true` shows "Create account" on the first page and "Create your account" on the sign-in page, so a person can create their own account. Leave it `false`, the default, until the Medplum project allows it, as in [Patient sign-up](#patient-sign-up) |
| `VITE_PASSWORD_RESET_ENABLED`     | `true` shows "Forgot your password?" on the sign-in page. Leave it `false`, the default, until the Medplum project has the Bot that sends the email, as in [Password reset](#password-reset)                                                           |
| `VITE_RECAPTCHA_SITE_KEY`         | Optional: the site key of the portal's own reCAPTCHA keys, for a Medplum server that requires reCAPTCHA. Leave it blank, the default, for a server that does not, such as a local one, as in [reCAPTCHA](#recaptcha)                                   |

`VITE_DEMO_PATIENTS` is optional. Leave it blank, the default, and the first page lists no demo patients, and the build holds no demo sign-in. To list some, as the demo does, set it to a JSON list with one entry per patient, each with `name`, `journey`, `record`, `sources` (the names of their sources), `email` and `password`, for example `[{"name":"Eleanor Walsh","journey":"Three clinics · one active plan","record":"Eczema care, a care review to come, records of every kind.","sources":["Oak Dermatology","Harbor Laboratory","Maple Dental","Pine Family Clinic"],"email":"eleanor.walsh@example.com","password":"your-example-password"}]`. A value that is not such a list stops the app when it starts, with a message that names the setting. Every value it holds is built into the app and readable by anyone who opens it, so list only accounts whose passwords are meant to be public ([decision 0027](docs/decisions/0027-first-page-and-demo-patients.md)). `npm run load:example` gives each patient it lists the demo patients' access policy, under which no family care request can be sent, as in [Example data](#example-data), so leave it blank to try sending one.

Then open the address the development server prints. The first page says what the portal is; "Sign in" opens the sign-in page, where you sign in with a patient account.

## Patient access

Each patient may see only their own care plans, goals, referrals and orders, care teams, conditions, allergies, procedures, immunizations, family history, devices, test reports, observations and prescriptions, the appointments they take part in, and the lists about them, such as the list of the sources their records came from. Observations cover every kind: Health records shows the measurements, and Test results the results in each report. Medplum enforces this with an [access policy](https://www.medplum.com/docs/access/access-policies) on the patient's project membership, not the portal: a patient can call Medplum's API directly, so what the portal's screens leave out is not hidden from them. The portal's policy is [`data/core/patient-access-policy.json`](data/core/patient-access-policy.json). It lets a patient search those resource types, and no others, and change nothing apart from sending a family care request. It also lets a patient read any medicine (`Medication`) in the project by its identifier, including an earlier version of it, so a prescription that points to a medicine, or to the version prescribed, shows the drug's name. A medicine describes a drug, not a patient. Patients cannot search medicines, so none can look up which medicines another patient takes. In the same way, it lets a patient read any clinic (`Organization`) by its identifier, so that each record can name the clinic it came from, and never search clinics, so that no patient can look up which clinics another patient visits. Likewise it lets a patient read any place (`Location`) by its identifier, so that a visit can show its clinic's address, and never search places. An account can also open the records of a dependent, such as a parent opening a child's. Each entry under "Access" on the account's project membership that has one of the two family policies in [Family care requests](#family-care-requests) and sets the `patient` parameter to a dependent's `Patient` opens that dependent's record, and the portal's header then lets the account switch between the records it can open. Only a project admin can add such an entry: a patient cannot change their own membership. So that the portal can list those records, the policy lets an account search `Patient`, limited to its own record and its dependents' records, and never find any other patient ([decision 0024](docs/decisions/0024-one-account-several-patient-records.md)). It also lets an account read its own `Patient` by its identifier, and no other: a project that turns on `checkReferencesOnWrite` has Medplum read the account's own `Patient` when the account sends a family care request, which names it ([decision 0025](docs/decisions/0025-family-care-requests-and-limited-access.md)). The policy also lets an account ask the clinic for access to a family member's record, from People & access: it may create a `Consent` with the status `proposed` that names the account's own patient as its only actor and describes the family member inside the request, and search the privacy `Consent`s that name it, so it sees its requests and the clinic's answers. A clinic's other consents that name the account, such as an advance directive naming the account owner as healthcare agent, stay out of its reach. A privacy refusal that names the account does not: FHIR has no search parameter for a consent's `provision.type`, so the policy cannot leave out a refusal of that scope, and the person refused can read it, with any document it attaches. A request cannot name a second actor, or a patient already in the project, so no account can put a request on anyone else's page. Nor can it record a policy, a basis, an end of access or an identifier, which only the clinic sets, or a `provision.type`, `provision.data`, another scope or another category, which the portal never sends and People & access would not show. It cannot change or approve one, and a request opens no record ([decision 0025](docs/decisions/0025-family-care-requests-and-limited-access.md)). An appointment shared by several patients, such as a group visit, shows each of them every participant.

As a project admin in Medplum's app:

1. **Create the policy.** Open `/AccessPolicy/new/json`, paste the contents of the file and save.
2. **Make it the default for invited patients.** Open `/Project/<project identifier>/json`. In `defaultAccessPolicies`, set the `Patient` entry, or add it, to `{ "profileType": "Patient", "accessPolicy": { "reference": "AccessPolicy/<policy identifier>" } }`, and save. Patients you then [invite](https://www.medplum.com/docs/app/invite) without choosing a policy get it.
3. **Move patients invited earlier.** In `/admin/users`, open each patient, choose "Go to ProjectMembership", and on its Edit tab set the access policy to the new policy and remove every entry under "Access" except those that give the patient a dependent's record, which set `patient` to the dependent's `Patient`: set their policy to the family policy or the limited family policy, as in [Family care requests](#family-care-requests). Medplum adds those entries to the access policy, so an entry left in place keeps everything it granted.

   Then record the clinic's approval of each such entry, since no request comes before it: until then, People & access lists the record with "Access not recorded by the clinic", and every page of it shows that warning. Open `/Consent/new/json` and save the following, with the dependent's and the account's `Patient` identifiers, the dependent's name, the basis, the end of access, or no `period` if it has none, and the policy you gave the entry, as in step 3 of [Family care requests](#family-care-requests). The role is the account owner's relationship to the dependent: `PRN` for a parent, as here, `CHILD` for a child, or `SIGOTHR` for a spouse or partner, with the `display` "parent", "child" or "significant other".

   ```json
   {
     "resourceType": "Consent",
     "status": "active",
     "scope": {
       "coding": [
         {
           "system": "http://terminology.hl7.org/CodeSystem/consentscope",
           "code": "patient-privacy"
         }
       ]
     },
     "category": [
       { "coding": [{ "system": "http://loinc.org", "code": "59284-0" }] }
     ],
     "policyRule": {
       "coding": [
         {
           "system": "http://terminology.hl7.org/CodeSystem/v3-ActCode",
           "code": "OPTIN"
         }
       ]
     },
     "patient": {
       "reference": "Patient/<dependent's identifier>",
       "display": "<dependent's name>"
     },
     "sourceAttachment": { "title": "Parent of a minor" },
     "policy": [
       {
         "uri": "https://github.com/jalantechnologies/medplum-patient-portal/blob/main/data/core/family-access-policy.json"
       }
     ],
     "provision": {
       "period": { "end": "<last day of access, as YYYY-MM-DD>" },
       "actor": [
         {
           "role": {
             "coding": [
               {
                 "system": "http://terminology.hl7.org/CodeSystem/v3-RoleCode",
                 "code": "PRN",
                 "display": "parent"
               }
             ]
           },
           "reference": { "reference": "Patient/<account's identifier>" }
         }
       ]
     }
   }
   ```

A patient membership with no access policy and no "Access" entries can read and change every record in the project, so make sure none is left that way.

### Family care requests

A patient asks for access to a family member's record from People & access. The clinic checks the person's identity and authority, and approves in Medplum's app; the portal shows the request as waiting until then ([decision 0025](docs/decisions/0025-family-care-requests-and-limited-access.md)). A family member's record opens through one of two more policies, never the account owner's own. [`data/core/family-access-policy.json`](data/core/family-access-policy.json) gives full access: everything the portal's policy grants, without the records labeled restricted or very restricted (`R` or `V` in HL7's `Confidentiality`) and without family care requests. [`data/core/limited-family-access-policy.json`](data/core/limited-family-access-policy.json) gives limited access: the family member's appointments and the lists about them, such as their list of sources, without those labeled restricted or very restricted. A third, [`data/core/demo-patient-access-policy.json`](data/core/demo-patient-access-policy.json), is the portal's policy without family care requests, for the accounts whose password is public: `npm run load:example` gives it to the patients that `VITE_DEMO_PATIENTS` lists ([decision 0031](docs/decisions/0031-demo-patients-send-no-family-care-requests.md)). Create all three once, as in step 1 above. As a project admin in Medplum's app:

1. **Find the request.** Open `/Consent?status=proposed`. Each request names the account's patient under "Provision", with their relationship, and describes the family member in a contained `Patient`.
2. **Open the record**, after checking identity and authority. Find or create the family member's `Patient`. In `/admin/users`, open the account, choose "Go to ProjectMembership", and on its Edit tab add an entry under "Access" with the family policy for full access, or the limited family policy for limited access, and a parameter `patient` set to the family member's `Patient`. This entry is what opens the record; the `Consent` only describes it. Until step 3, People & access lists the record with "Access not recorded by the clinic".
3. **Approve the request.** On the request's JSON page, set `status` to `active`, set `patient` to the family member's `Patient`, with their name as `display`, and remove `contained`, set `sourceAttachment.title` to the basis, such as "Parent of a minor" or "Healthcare power of attorney", and set `provision.period.end` if access ends on a date. Set `policy` to the policy you gave in step 2: `[{ "uri": "https://github.com/jalantechnologies/medplum-patient-portal/blob/main/data/core/family-access-policy.json" }]` for full access, or `[{ "uri": "https://github.com/jalantechnologies/medplum-patient-portal/blob/main/data/core/limited-family-access-policy.json" }]` for limited access. People & access reads full or limited access from it, and shows "Access not recorded by the clinic" without it. It reads that from the `Consent`, not from the entry, so give both the same policy: if they differ, the page says one thing while Medplum enforces the other. Leave `provision.type` unset, as the request has it.

To decline a request, set its `status` to `rejected`; People & access then shows it as not approved and asks the account to contact the clinic, for 30 days after that change, and then leaves it out. To end access, remove the entry under "Access", which closes the record on the account's next request, and set the `Consent`'s `status` to `inactive`. Do both: People & access shows an `active` `Consent` whose record does not open as a request still waiting for review. Access does not end by itself on its end date: People & access shows it as due for review, and the record still opens until the entry is removed.

Both family policies leave out records labeled restricted or very restricted, but a label covers only the record it is on: a report labeled restricted is hidden while its unlabeled observations still show, and a care plan about a restricted condition shows unless it is labeled too. To keep something from a family member, label every record about it. A family history record is about a relative, who may be named in it: full access includes it unless it is labeled, and limited access does not include it. The same holds for the person's devices, which can show a condition the clinic labeled: a pacemaker says as much as a heart condition.

### Online booking

A patient will book a visit from Book an appointment, opened from Home or Appointments on their own record, at any clinic that publishes a schedule, using Medplum's [scheduling](https://www.medplum.com/docs/scheduling), which is in beta. Booking waits for a Medplum Bot that books on the patient's behalf: until then the portal's policy grants no booking, and no patient sees it ([decision 0026](docs/decisions/0026-booking-through-medplum-scheduling.md)). A clinic can publish its schedules now, as a project admin in Medplum's app:

1. **Describe each kind of visit.** Create a `HealthcareService` with `active` set to `true`, a `name` such as "Skin concern", `providedBy` set to the clinic's `Organization`, `location` set to the one `Location` where it takes place, its hours in `availableTime`, and a [`SchedulingParameters`](https://www.medplum.com/docs/scheduling) extension with the visit's `duration`, the clinic's `timezone` and an `alignmentInterval` for how often a visit may start, such as 30 minutes; without it, visits start only on the hour. Its `name` is the reason for the visit that patients choose. A clinic that books new and returning patients differently creates one for each. A kind of visit that lists more than one place is not offered, since the patient would not choose one, so a clinic with several sites creates one for each site.
2. **Publish each clinician's calendar.** Create a `Schedule` with `active` set to `true`, `actor` set to the clinician's `Practitioner` with their name as `display`, which is the name patients see, and one `serviceType` for each kind of visit they offer, pointing to its `HealthcareService` with the extension `https://medplum.com/fhir/service-type-reference`. Medplum's `all` code offers every active kind of visit in the project, from every clinic, so in a project shared with other clinics, list the clinic's own.
3. **Find bookings.** Each booking will be an `Appointment` with the status `booked`, the clinician and the patient as participants, each `accepted`, the clinic's place as its site in `supportingInformation`, and the kind of visit as `description`; open `/Appointment?status=booked` to list them.

A clinic stops offering booking when its schedules are made inactive. The example data, loaded with `npm run load:example`, publishes schedules for Dr. Mira Chen at Oak Dermatology, Dr. Lena Park at Maple Dental and Dr. Owen Brooks at Westside Primary Care, on weekdays from 9 to 5, US Central time, in 30-minute visits that may start every 30 minutes.

The portal shows booking only to accounts whose access policy allows it, so it shows none under the portal's policy.

Medplum 5.2.18 and later let patients register themselves only when the project turns on `openPatientRegistration` ([Patient sign-up](#patient-sign-up)), and give them the `Patient` entry of `defaultAccessPolicies`. The older field `defaultPatientAccessPolicy` is used only when that entry is missing. Earlier releases let patients register themselves whenever the project sets `defaultPatientAccessPolicy`, and give them that policy instead; Medplum sets it on projects created with versions 5.1.17 to 5.2.2. On a release before 5.2.18, remove the field on the project's JSON page, or point it at the portal's policy if the clinic creates patients through SCIM, which needs the field there.

When an update to the portal changes the policy file, open the policy's JSON page (`/AccessPolicy/<policy identifier>/json`), replace its `name` and `resource` with the file's, keep its `id`, and save. Medplum needs the `id` to update the policy in place. Update the policy before deploying the portal that needs it: Medplum refuses a request the old policy does not grant, and the portal shows that failure to every patient.

## Patient sign-up

A person can create their own account from the sign-in page, with their name, their email and a password. Medplum creates the account and the person's own patient record, and gives them the `Patient` entry of `defaultAccessPolicies`, the portal's policy from [Patient access](#patient-access). They then land on Home, signed in, which welcomes them until their record holds something ([decision 0039](docs/decisions/0039-welcome-while-the-record-is-empty.md)). Sign-up needs Medplum 5.2.18 or later. As a project admin in Medplum's app:

1. **Set up the portal's access policy** as in [Patient access](#patient-access), steps 1 and 2.
2. **Turn on open registration.** Open `/admin/settings`, add a setting named `openPatientRegistration` with the boolean value `true`, and save ([Medplum's guide](https://www.medplum.com/docs/user-management/open-patient-registration)).
3. **Turn on sign-up in the portal** with `VITE_SIGN_UP_ENABLED=true`.

Anyone who knows the project's identifier can then create an account, through the portal or through Medplum's API. Medplum accepts at most 5 new accounts a minute from one address ([rate limits](https://www.medplum.com/docs/rate-limits)), and does not ask a new patient to confirm their email ([decision 0007](docs/decisions/0007-authentication.md)).

### reCAPTCHA

A Medplum server that requires reCAPTCHA, such as Medplum's hosted service, creates an account only with a token from Google's reCAPTCHA v3, a check that a person, not a bot, is signing up, which asks the person nothing. A server without it, such as a local one ([server configuration](https://www.medplum.com/docs/self-hosting/server-config)), needs none of this, so leave `VITE_RECAPTCHA_SITE_KEY` blank there. Keys from Google work only at the addresses registered with them, so each portal needs its own:

1. **Get the keys from Google.** Signed in to a Google account, [register a new site](https://www.google.com/recaptcha/admin/create): choose the score-based type (v3), and add the portal's domain without `https://`, a port or a path, such as `portal.example.com`. Google gives a site key, which is public, and a secret key, which is not. Google Cloud's console shows the same two as the key ID and the legacy secret key. To try it on your own computer, register a separate pair for `localhost`.
2. **Add the keys to the Medplum project.** As a project admin in Medplum's app, open `/admin/sites`, add a site with a name, the portal's domain, the site key and the secret key, and save. The secret key belongs only there: everything in a `VITE_` variable can be read by anyone who opens the portal.
3. **Give the portal the site key** with `VITE_RECAPTCHA_SITE_KEY`, then restart or build it.

Google's script then loads on the page to create an account and on the page that asks for a [password reset](#password-reset), and on no other page. Google sees the network address, browser and device of everyone who opens those pages, so cover it in the portal's privacy notice ([decision 0036](docs/decisions/0036-recaptcha-on-sign-up.md)). When Medplum refuses a token, the page shows Medplum's reason: "Invalid recaptchaSiteKey" means that no site of the project has the portal's site key, "Invalid recaptchaSecretKey" means that the site has no secret key, and "Recaptcha failed" means that Google did not accept the token, for example because the secret key belongs to another site key. When the page says that reCAPTCHA could not finish for everyone, not only for a person whose browser blocks it, look in the browser's console for Google's reason: a wrong site key or a domain that is not registered with Google can also cause it.

## Password reset

A patient who forgot their password chooses "Forgot your password?" on the sign-in page, enters their email, and gets a link to choose a new one in the portal. The link works once, for one hour, and a newer link replaces it. The page answers the same whether or not the email has an account ([decision 0037](docs/decisions/0037-password-reset.md)). Password reset needs Medplum 5.2.18 or later, the version it is tested on: 5.2.8 and earlier leave the account signed in elsewhere after its password changes.

A Medplum [Bot](https://www.medplum.com/docs/bots) sends the email, so set it up before turning the setting on: without it, the portal would promise an email that never comes. The Medplum project needs the `bots` and `email` [features](https://www.medplum.com/docs/self-hosting/project-settings#project-feature-flags), which only a super admin can turn on: on Medplum's hosted service, ask Medplum. A Medplum server you run yourself must also be able to send email. Then, as a project admin in Medplum's app:

1. **Say where the portal is.** In `/admin/secrets`, add a secret named `portalAddress`, of the type string, with the portal's address, such as `https://portal.example.com`, and save. The Bot builds the link from it.
2. **Send from an address your patients know.** Otherwise the email comes from the Medplum server's own sender, which a patient may take for phishing. In the same place, add the secrets of your email service: `smtpHost`, `smtpPort` (an integer), `smtpUsername`, `smtpPassword` and `smtpFromAddress`, such as `"Example Clinic" <no-reply@example.com>` ([project SMTP](https://www.medplum.com/docs/user-management/project-smtp)). Once `smtpHost` is there, Medplum sends no email for the project while any of the others is missing.
3. **Create the Bot's access policy.** Open `/AccessPolicy/new/json` and save `{ "resourceType": "AccessPolicy", "name": "Password reset email Bot" }`. It names no type of record on purpose: with it, the Bot can read accounts and send email, but no patient's records.
4. **Create the Bot.** Open `/admin/bots/new`, name it "Password reset email", choose that access policy, and choose "Create Bot".
5. **Make it a project admin**, which reading reset requests and sending email need. In `/admin/bots`, open the new Bot, choose "Go to ProjectMembership", and on its Edit tab check "Admin", keep the access policy, and choose "Update".
6. **Deploy its code.** Run `npm run build:bot`. On the Bot's Editor tab, replace the code with the contents of `dist-ssr/password-reset-email.bot.js`, choose "Save", then "Deploy". Anyone who can change this code can read every reset link, so keep that to the project's admins.
7. **Run it for each reset.** Open `/Subscription/new/json`, paste the contents of [`password-reset-email.subscription.json`](src/apps/bots/password-reset-email/password-reset-email.subscription.json), put the Bot's identifier in place of `<bot identifier>`, and save. Keep both extensions: without them the Bot also runs when a link is used and when someone is invited.
8. **Try it, then turn it on in the portal** with `VITE_PASSWORD_RESET_ENABLED=true`, and restart or build it. On a server that requires reCAPTCHA, such as Medplum's hosted service, set up [reCAPTCHA](#recaptcha) first.

When no email arrives, open the Bot's `AuditEvent` in Medplum's app: it holds Medplum's reason, such as "Email feature is not enabled for this project", and never the link. A staff account, or a patient's account that is turned off, gets no email, since the portal signs in neither. A new password ends every session of the account, on every device.

Deploy the Bot again when an update to the portal changes `src/apps/bots/` or the address of the page to choose a password.

## Example data

`npm run load:example` loads seven synthetic patients into the project named in `VITE_MEDPLUM_PROJECT_IDENTIFIER`, one for each journey a clinic or a developer may want to see, and gives each an account. Each record keeps the source it came from, in `meta.source` and in an identifier from that source, and each patient has a list of their sources, which the portal reads to name the source of each record. Each patient is a FHIR transaction bundle in [`data/example/`](data/example/):

| Patient       | Journey                                                                                                           | Sources                                                              | Email                       |
| ------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------- |
| Eleanor Walsh | Three clinics, one active plan: eczema care, with her care review to come, and records of every kind              | Oak Dermatology, Harbor Laboratory, Maple Dental, Pine Family Clinic | `eleanor.walsh@example.com` |
| Marcus Bell   | Two clinics, two active plans: psoriasis care and gum care, with a cleaning to come                               | Oak Dermatology, Harbor Laboratory, Maple Dental                     | `marcus.bell@example.com`   |
| Sofia Ramirez | One clinic, ongoing care: acne care, with her follow-up to come                                                   | Oak Dermatology                                                      | `sofia.ramirez@example.com` |
| Maya Thompson | First visit, no history: her first visit to come and nothing else, so every other page shows its empty state      | Oak Dermatology                                                      | `maya.thompson@example.com` |
| Daniel Okafor | New clinic, history from another: his first visit at a new clinic, and his earlier blood pressure care at another | Westside Primary Care, Harbor Laboratory, Pine Family Clinic         | `daniel.okafor@example.com` |
| Grace Adeyemi | Past care, no active treatment: finished plans, a resolved condition and past visits                              | Oak Dermatology, Harbor Laboratory, Maple Dental                     | `grace.adeyemi@example.com` |
| Liam Carter   | Seen once: an urgent care visit for strep throat                                                                  | Cedar Urgent Care                                                    | `liam.carter@example.com`   |

Eleanor Walsh also looks after Theo Walsh, a synthetic seven-year-old with his own records from Pine Family Clinic, in [`data/example/dependents/theo-walsh.json`](data/example/dependents/theo-walsh.json). He has no account of his own: his record names Eleanor as his contact, by her email, and the command gives her account his record as in [Patient access](#patient-access): an entry under "Access" on her project membership with the family policy and `patient` set to his `Patient`, in place of any earlier entry for him. It also records the clinic's approval, as in [Family care requests](#family-care-requests): a `Consent` that names her as his parent and the family policy as its policy, with "Parent of a minor" as its basis, until his eighteenth birthday, so People & access shows him as a family member with full access. The approval carries an identifier of its own, so loading again updates only it, and leaves alone any other `Consent` about Theo, such as a request Eleanor sent that the clinic approved. Signed in as her, the portal's header switches between her record and his. The portal keeps the record chosen while she moves between pages, and opens her own record again after a reload, in a new tab and at every sign-in. Loading again keeps that one entry and that one `Consent`.

The command moves every date by the same number of days, so that each bundle's `timestamp` falls on the day of the load: the records keep their spacing, and each visit to come falls 33 to 40 days after the load. Each time keeps its clock time in US Central time, where the prototype places the sources, and takes the Central offset from UTC of its new day, so Eleanor's care review stays at 10:30 AM Central with or without daylight saving time. Loading again updates the same records in place instead of copying them. The patients share clinics, clinicians and places, and each bundle holds the same copy of each, so every load writes the same one.

Medplum saves a bundle all or nothing only for a project with the `transaction-bundles` feature. Otherwise it saves each record on its own ([Medplum's batch guide](https://www.medplum.com/docs/fhir-datastore/fhir-batch-requests#batches-vs-transactions)): when it refuses one, the others stay saved, and the command stops before that patient's account and before the next patient, and for a dependent's record, before giving the account that record. Loading again after the fix completes the rest.

Loading again updates every record of the example data, and Medplum notifies each active subscription in the project whose criteria match a record and its change ([subscription extensions](https://www.medplum.com/docs/subscriptions/subscription-extensions)). So before it writes anything, the command reads the project's active subscriptions. When one is notified only of updates to a type of record that the example data writes by a conditional update and that no other record refers to, such as `Appointment`, the command deletes each of those records just before loading its patient, so that the load creates it again, with a new identifier, and the subscription is not notified. When one of them matches more than one record, the command stops before deleting any of that patient's records. Any other subscription on a type of record that the load writes stops it before it writes anything, including the records Medplum writes for the patients' accounts: `User`, `ProjectMembership` and, for each patient it invites, `UserSecurityRequest`. The subscription of the [password reset](#password-reset) Bot is one of these: set its `status` to `off` before loading and back to `active` afterwards. After the load, the command waits 30 seconds and fails if Medplum recorded a delivery to a subscription it worked around about one of the records it created again. A delivery about any other record, such as Medplum retrying an earlier failed one, does not fail it.

Load it into a development or demo project, never into one with real patients: the steps below put a project admin's secret in `.env.local`. Before the first load, as a project admin in Medplum's app:

1. **Set up the portal's access policies** as in [Patient access](#patient-access) and [Family care requests](#family-care-requests). The command finds each by the name in its file: "Patient Portal Access Policy" in [`data/core/patient-access-policy.json`](data/core/patient-access-policy.json), which it gives to each patient it invites, whatever the project's `defaultAccessPolicies` says, "Patient Portal Family Access Policy" in [`data/core/family-access-policy.json`](data/core/family-access-policy.json), which opens Theo's record, "Patient Portal Limited Family Access Policy" in [`data/core/limited-family-access-policy.json`](data/core/limited-family-access-policy.json), and "Patient Portal Demo Patient Access Policy" in [`data/core/demo-patient-access-policy.json`](data/core/demo-patient-access-policy.json), which it gives to each patient that `VITE_DEMO_PATIENTS` lists in place of the portal's. It stops before loading anything when the project has no access policy of one of those names, or more than one. With `npm run load:example -- --update-access-policies`, the command sets them up itself before loading: it updates the one policy of each file's name in place, keeping its identifier, so that every account that holds it gets the change, and creates it when the project has none. It still stops, before writing any policy, when the project has more than one of a name. It also stops when a patient's existing account has no access policy, or any policy other than those four, since such a patient could read, or change, records the portal's policy keeps from them, and when the account is a project admin, which could change the portal's policy itself.
2. **Create a client application.** Open `/admin/clients/new`, give it a name such as "Example data", and choose "Create Client".
3. **Make it a project admin**, which inviting the patients and setting their passwords need. In `/admin/clients`, open the new client, choose "Go to ProjectMembership", and on its Edit tab check "Admin" and choose "Update".
4. **Fill in `.env.local`:**

| Variable                    | What it holds                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `MEDPLUM_CLIENT_IDENTIFIER` | The client application's identifier, shown on its page                                                                                     |
| `MEDPLUM_CLIENT_SECRET`     | The client application's secret, shown on its page. Vite gives the browser only variables that start with `VITE_`, so this one stays local |
| `EXAMPLE_PATIENT_PASSWORD`  | The password of every example patient, at least 8 characters and not one found in a data breach, which Medplum refuses                     |

The command reads the same files as the development server, `.env`, `.env.local`, `.env.development` and `.env.development.local`, in [Vite's order](https://vite.dev/guide/env-and-mode#env-files), with variables already set in the shell taking precedence. With `-- --mode demo` it reads `.env.demo` and `.env.demo.local` in place of the two development files, as in [Deploying the demo](#deploying-the-demo).

Each patient's email is the one email in their record, at `example.com`, a domain where no one receives mail: Medplum emails it each time the command turns off the patient's multi-factor authentication. Each email must be one that no one else in the project uses.

Then run `npm run load:example`, open the portal and sign in with any patient's email and `EXAMPLE_PATIENT_PASSWORD`. On every load, the first one included, the command turns off any multi-factor authentication on each patient's account and sets their password to `EXAMPLE_PATIENT_PASSWORD`, which undoes either change by a visitor signed in as them. Medplum ends every session of an account whose password is set, so each load also signs out everyone signed in as an example patient. If a user with a patient's email is already in the project, for example after their project membership was removed, Medplum gives them that user. If a patient's account has an email other than the one in their record, for example after the email in their record changed, the command stops before changing their sign-in: set the email in their record back, or remove their project membership so that the next load invites them again. When you no longer need the client application, uncheck "Admin" on its membership or remove it.

On every load, the command also gives the account of each patient that `VITE_DEMO_PATIENTS` lists the demo patients' policy in place of the portal's, in its entries under "Access" too, and gives the portal's policy back to an account the list no longer names. It then deletes the family care requests waiting for review that each listed account sent, so that no visitor reads what another typed. A request the clinic has answered, or that staff wrote for the patient, stays. It stops before writing anything when `VITE_DEMO_PATIENTS` lists an email that belongs to no example patient ([decision 0031](docs/decisions/0031-demo-patients-send-no-family-care-requests.md)).

## Deploying the demo

The demo is the portal built with the demo's settings and served by [Cloudflare Pages](https://developers.cloudflare.com/pages/) at [patient-portal-demo.btr.group](https://patient-portal-demo.btr.group), with a Medplum project on Medplum's hosted service as its backend, in which the demo patients and their records are synthetic ([decision 0023](docs/decisions/0023-hosting-the-demo-on-cloudflare-pages.md)). Pages serves the app at every page address without a redirect rule.

1. **Set up the demo project** as in [Patient access](#patient-access) and [Example data](#example-data).
2. **Put the demo's settings in `.env.demo.local`**, which git ignores. Set every variable that `.env.local` sets, since one left out falls back to `.env.local`: the address of the demo's Medplum server as `VITE_MEDPLUM_SERVER_ADDRESS` (`https://api.medplum.com/` for Medplum's hosted service), the demo project's identifier, its client application, and the demo patients' password, the one the [Demo](#demo) section publishes. Also set `VITE_DEMO_PATIENTS` to the seven patients in [Example data](#example-data), each with that password, as in [Getting started](#getting-started), so that the first page lists them.
3. **Sign in to Cloudflare once**, with the account that hosts the demo: `npx wrangler login`.
4. **Create the Pages project once:** `npx wrangler pages project create patient-portal-demo --production-branch main --force`. When an AI coding assistant runs the command, Wrangler creates a Cloudflare Worker instead, unless given `--force`.
5. **Give the project the demo's address once.** In Cloudflare's dashboard, open Workers & Pages, then the project, then Custom domains, and add the address. Then, at the domain's DNS host, add a CNAME record from the address to `patient-portal-demo.pages.dev` ([custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/)). The record alone, without the address added in the project, does not serve the demo.
6. **Set up deploying on every merge once.** In the repository's settings on GitHub, under Secrets and variables, then Actions, add the repository variables `VITE_MEDPLUM_SERVER_ADDRESS`, `VITE_MEDPLUM_PROJECT_IDENTIFIER` and `VITE_DEMO_PATIENTS`, each with its value in `.env.demo.local`, without quotes around it. `VITE_RECAPTCHA_SITE_KEY` is optional: a deploy without it builds the demo as before, and the site key has no effect while the demo offers no sign-up. Then, under Environments, create an environment named `demo` that only `main` may deploy from, and give it the secrets `CLOUDFLARE_ACCOUNT_ID`, the identifier of the account that hosts the demo, and `CLOUDFLARE_API_TOKEN`, an API token created in Cloudflare's dashboard with only the permission Account, Cloudflare Pages, Edit ([decision 0029](docs/decisions/0029-deploying-the-demo-on-every-merge.md)). To load the example data on every merge too, create a client application of the workflow's own in the demo project and make it a project admin, as in [Example data](#example-data), then give the `demo` environment its identifier and secret as the secrets `MEDPLUM_CLIENT_IDENTIFIER` and `MEDPLUM_CLIENT_SECRET`, and the demo patients' password as the variable `EXAMPLE_PATIENT_PASSWORD` ([decision 0030](docs/decisions/0030-updating-the-demo-medplum-project.md)).
7. **Deploy.** Every merge to `main` deploys the demo: the `deploy-demo` workflow runs the tests, checks the build settings with the app's own schema, builds with `npm run build -- --mode demo`, and uploads the build with Wrangler. To deploy by hand, run `npm run deploy:demo`. It runs `npm run build -- --mode demo`, so the demo never gets a build made with other settings, then `wrangler pages deploy`, which deploys to the current git branch. Run it from an up-to-date `main`, the project's production branch, which the demo's address serves, so that the demo shows what is merged. From any other branch, the build gets a preview address of its own. `npx wrangler pages deploy dist` run by hand uploads whatever `dist/` holds.
8. **Load the example data into the demo.** Every merge to `main` that changes what the load writes, which is `data/`, the command in `scripts/` other than its tests, `src/apps/frontend/constants/fhir.ts`, and `src/apps/frontend/configuration/demo-patients.ts`, which reads the list of demo patients, runs the `update-demo-project` workflow, which applies the access policies and loads the example data with `npm run load:example -- --mode demo --update-access-policies` and the repository's `VITE_DEMO_PATIENTS`, after checking the project's subscriptions as in [Example data](#example-data). Each run signs out everyone using the demo, since it sets the demo patients' password. To set the demo patients' password back and turn off any multi-factor authentication, start the workflow from the repository's Actions tab, or run the same command by hand. Changing the repository's `VITE_DEMO_PATIENTS` starts no workflow, so start this one by hand right after, so that a patient newly listed holds the demo patients' policy before the next deploy lists them on the first page.

Medplum's hosted service answers requests from any site. A Medplum server you run yourself answers the portal only if its [`allowedOrigins`](https://www.medplum.com/docs/self-hosting/server-config) lists the portal's address.

## Scripts

| Command                 | What it does                                                                                              |
| ----------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run serve`         | Starts the development server                                                                             |
| `npm run build`         | Checks types and builds for production into `dist/`                                                       |
| `npm run build:bot`     | Builds the Bot that emails password reset links into `dist-ssr/`, as in [Password reset](#password-reset) |
| `npm test`              | Runs the tests once with Vitest                                                                           |
| `npm run preview`       | Serves the production build                                                                               |
| `npm run load:example`  | Loads the example patients, as in [Example data](#example-data)                                           |
| `npm run deploy:demo`   | Builds with the demo's settings and deploys the demo, as in [Deploying the demo](#deploying-the-demo)     |
| `npm run lint`          | Lints the TypeScript and JavaScript code with oxlint                                                      |
| `npm run lint:markdown` | Lints the Markdown files with remark                                                                      |
| `npm run format`        | Formats every file with Prettier                                                                          |
| `npm run format:check`  | Checks the formatting of every file without changing it                                                   |

## Documentation

- [Product requirements](docs/product-requirements.md): what the portal does, for whom, and how each part is accepted.
- [Architecture](docs/architecture.md): how it is built.
- [Decision records](docs/decisions/README.md): why it is built this way.
- [AGENTS.md](AGENTS.md): the standards every change follows, for people and AI coding assistants alike.

## Contributing

A feature starts from an issue that names the requirement it delivers. Every change goes through a reviewed pull request; nothing is pushed to `main` directly.

- A pre-commit hook checks the formatting, the code lint and the Markdown lint of the staged files. It reports problems and never changes the files.
- A pre-push hook refuses any push to `main`.
- GitHub Actions checks every pull request, drafts included, and every push to `main`: the formatting, the code lint, the Markdown lint, the type check with the production build, and the tests. A pull request merges only when it is up to date with `main` and its `lint`, `test` and `build` checks pass ([0028](docs/decisions/0028-checks-on-every-pull-request.md)).
- Dependabot opens a pull request when a package the app uses has a known security fix, and once a week with new versions of the actions in `.github/workflows/`.
- Every pull request fills in the [pull request template](.github/pull_request_template.md).

## Data

Use synthetic data only: in code, tests, screenshots, issues and demos. Never put real patient data in this repository or anything linked from it.

## License

[Apache License 2.0](LICENSE), the license [Medplum](https://github.com/medplum/medplum) uses.
