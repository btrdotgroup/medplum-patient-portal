# 0039. The welcome while a patient's record is empty

Status: Accepted; asked only of the types the account may search by [0045](0045-family-history.md)
Date: 2026-12-24

## Context

Source: Medplum's [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted 2026-12-24 on the web. The change reads the same resource types as before, so it adds no resource type, profile or access rule.

- A person who has just created an account lands on Home and sees "No ongoing plans", "No sources", "None booked" and "No records received yet.", with nothing that says this is expected or what happens next ([#114](https://github.com/btrdotgroup/medplum-patient-portal/issues/114)).
- Home must know that the record is empty before it says so. The nearest answer it has is "Received", the newest record across every type the patient may search ([0015](0015-naming-each-record-source.md)). It counts only records that carry a `meta.source`, so that a visit the patient books does not move it ([0026](0026-booking-through-medplum-scheduling.md)). On a local Medplum 5.2.18 server, a patient whose only record was a booked visit with no source saw that visit under "Next visit" and "No records received yet." on the same page.
- An account can also open a family member's record ([0024](0024-one-account-several-patient-records.md)), and some records there may be hidden from it ([0025](0025-family-care-requests-and-limited-access.md)).

## Decision

1. **A record is empty when it holds nothing of any type behind "Received", with or without a source.** "Received" keeps its own request and its own answer. When it finds that no source has sent a record, Home asks one more question, in one batch: is there any record of the same types, whatever its source?
2. **Home shows the welcome only when it knows.** Every part of Home has its answer, no error is on screen, no "Try again" is under way, and Home shows no plan and no visit.
3. **The welcome is for the account's own record.** It says that the account is ready and speaks to the person who made it. On a family member's empty record Home shows what it showed before, and does not ask the second question: the account is not that patient's, and "empty" may only mean hidden from this account.
4. **What Home says below the welcome stays as it is.** Each line is still true.

## Consequences

- A patient with a record from a source costs no more requests than before. A patient with none costs one more batch each time their Home loads. Health profile asks for "Received" alone, as before.
- When only the second question fails, Home shows its error with "Try again" and no welcome, and "Connected records" still says "No records received yet.", which Home knows.
- The patient's own `Patient`, their list of sources and their family care requests are not records here, as for "Received". A patient whose clinic is connected but has sent nothing still sees the welcome, beside "1 source".
- A record that no page shows, such as a draft care plan or one entered in error, still ends the welcome.
- On a return to Home the welcome stays while Home asks again, as every last answer does ([0011](0011-shared-data-across-pages.md)). It goes as soon as Home shows a plan or a visit, or learns of any other record. It also goes when an answer fails, though the last answers stay, because Home then no longer knows that the record is still empty, and it comes back only once a retry has every answer.
- The welcome stands above the summaries and appears once Home knows, so everything below it moves down when it appears and up when it goes. The first time, that is after the summaries can be read.
- A record type added to the patients' access policy joins both questions, since a test holds their list to the policy.

## Alternatives considered

- **"Received" alone.** Not chosen: a patient who has booked a visit would be welcomed as if they had no record.
- **The answers already on Home: no plan, no visit, no source, nothing received.** Not chosen: a past visit, or an allergy with no source, shows in none of them.
- **Asking both questions at the same time.** Not chosen: it doubles the searches for every patient, to answer a question that matters only when nothing was received.
- **One answer for both questions, shared with Health profile.** Not chosen: Health profile would wait for a question it never asks, and show "Could not load" when only that question fails.
- **Keeping room for the welcome while Home loads.** Not chosen: every patient who has records would see an empty gap.
- **Hiding the summaries while the record is empty.** Not chosen: the issue asks only for a welcome.
- **A welcome worded for a family member.** Not chosen, for the reasons in decision 3.
