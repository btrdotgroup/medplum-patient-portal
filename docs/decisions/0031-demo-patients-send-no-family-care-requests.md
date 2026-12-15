# 0031. Demo patients send no family care requests

Status: Accepted
Date: 2026-12-15

## Context

- This record supersedes, for the demo patients only, the access policy that decision 3 of [0023](0023-hosting-the-demo-on-cloudflare-pages.md) gives them, and the requests that decisions 1 and 2 of [0025](0025-family-care-requests-and-limited-access.md) let them send.
- The demo publishes its patients' emails and their shared password, and everyone signed in as the same patient shares one account ([0023](0023-hosting-the-demo-on-cloudflare-pages.md)). The portal's policy lets that account send a family care request, a `proposed` `Consent` that describes the family member by name and date of birth, and read every request it sent ([0025](0025-family-care-requests-and-limited-access.md)). So whatever one visitor types into a request, every later visitor signed in as that patient reads on People & access, and anyone can read it through Medplum's API with the published password ([#141](https://github.com/jalantechnologies/medplum-patient-portal/issues/141)). On a local Medplum server, a request sent from People & access as Eleanor Walsh was returned to a second, separate sign-in as her.
- Medplum enforces what a patient may change only through the access policy on their project membership, never through the portal's screens. A membership gives its account the policy in its `accessPolicy` and the policy of each entry under `access`, and the grants add up ([0025](0025-family-care-requests-and-limited-access.md)).
- `npm run load:example` invites each example patient with the portal's policy, and stops when a patient's account holds a policy that is not one of the portal's. Since [0030](0030-updating-the-demo-medplum-project.md), every merge that changes what the load writes runs it on the demo with `--update-access-policies`, which creates each policy in `data/core/` that the project lacks, and every load sets the demo patients' password, which ends all of their sessions.
- `VITE_DEMO_PATIENTS` lists the accounts whose password is public ([0027](0027-first-page-and-demo-patients.md)). It is blank by default, and the demo's build requires it.
- `MedplumClient.getAccessPolicy` returns the access policy Medplum combined for the signed-in account, and `accessPolicySupportsInteraction` in `@medplum/core` says whether a policy grants an interaction on a resource type. `satisfiedAccessPolicy` checks one resource against the policy, so it needs the request before it is written.

## Decision

1. **Demo patients hold an access policy of their own, without family care requests.** [`data/core/demo-patient-access-policy.json`](../../data/core/demo-patient-access-policy.json), "Patient Portal Demo Patient Access Policy", is the portal's policy without its one entry that creates a `Consent`. A demo patient still reads the requests that name them and the clinic's answers, and changes nothing. A test keeps it equal to the portal's policy apart from that entry and its name, so a change to the portal's policy fails the tests until the demo patients' policy has it too.
2. **The loader gives that policy to each account that `VITE_DEMO_PATIENTS` lists, and the portal's policy to every other example patient.** It swaps one for the other wherever the membership names it, in `accessPolicy` and in each entry under `access`, and leaves the family policies' entries as they are. It updates the membership with `If-Match`, so that a change made in the meantime is not overwritten. A patient added to the list, or taken off it, moves at the next load. The loader needs all four of the portal's policies in the project.
3. **The loader then deletes the requests sent from each listed account**: every `proposed` `Consent` with the `patient-privacy` scope that names the account's `Patient` as its actor and that the account wrote itself, as Medplum records in `meta.author`, from every page of the search, in one batch. It deletes them after the account holds the demo patients' policy, so that no request can be sent between the search and the move. A request the clinic has answered, a request staff wrote for the patient, and every other consent, stays. When Medplum refuses a deletion, the load stops and names it, and loading again deletes the rest.
4. **The loader stops before writing anything when `VITE_DEMO_PATIENTS` lists an email that belongs to no example patient**, since it could not keep that account from sending requests.
5. **The `update-demo-project` workflow gives the load the repository's `VITE_DEMO_PATIENTS`, and stops when it is empty**, since a load without it would give every demo patient the portal's policy back.
6. **People & access offers "Manage family care" only when the signed-in account's policy lets it create a `Consent`**, read with `MedplumClient.getAccessPolicy`, checked with `accessPolicySupportsInteraction`, and read again each time Medplum refreshes the profile, as booking is ([0026](0026-booking-through-medplum-scheduling.md)), so a change to the account's policy shows without a reload. Without it, the empty state leaves out its invitation to send a request. An account with no access policy counts as allowed, as Medplum allows it everything. Requests already sent still show, with their status.

## Consequences

- No visitor to the demo can send a family care request, through the portal or through Medplum's API, and the requests sent before this change are deleted by the first load with it, which the workflow runs when it merges.
- The demo's portal and its Medplum project change in two workflows that may finish in either order ([0030](0030-updating-the-demo-medplum-project.md)). Until the load runs, the demo offers "Manage family care" and requests still go through. The load signs out every demo visitor, who then signs in under the demo patients' policy and no longer sees it.
- The demo no longer shows a request being sent. To try one on a local server, leave `VITE_DEMO_PATIENTS` blank, or sign in as an example patient it does not list.
- A clinic's own copy of the portal lists no demo patients, so each of its accounts keeps the portal's policy, and the loader asks its project for one more policy, which `--update-access-policies` creates.

## Alternatives considered

- **Hiding "Manage family care" on the demo only.** Visitors could still send a request through Medplum's API with the published password, and the requests already sent would stay readable. `AGENTS.md` leaves what a patient may change to the access policy.
- **Keeping requests, with a warning, and deleting them at every load.** Each visitor would still read what earlier visitors typed until the next load, which waits for the next merge that changes what the load writes.
- **Moving the demo accounts by hand in Medplum's app.** The next load would give them the portal's policy back.
- **Checking the request with `satisfiedAccessPolicy`.** It needs the request itself, written before the patient opens the form, while the question is whether the account may send one at all.
