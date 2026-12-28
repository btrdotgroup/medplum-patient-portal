# 0035. A visit stays upcoming until it ends

Status: Accepted; the moment each tab compares with superseded by [0038](0038-one-moment-and-address-in-step.md); which visit is Home's next superseded by [0040](0040-next-visit-beside-a-long-booking.md)
Date: 2026-12-21

## Context

Source: Medplum's [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted 2026-12-21 on the web. The change reads `Appointment` only, as before, so it adds no resource type, profile or access rule.

- This record supersedes the moment at which decision 1 of [0018](0018-appointments-page.md) moves a visit from Upcoming to Past visits, and which visit 0018 counts as Home's next visit. The rest of 0018 still holds.
- Under 0018, Upcoming listed the visits that start now or later, Past visits those that started earlier, and Home's next visit was the soonest booked visit from now on, all by the search parameter `date`, which is the visit's `start`. A patient running late for a 10:00 visit who opened the portal at 10:05 to find the clinic's address saw the visit gone from Home and listed under Past visits, still "Scheduled" ([#87](https://github.com/jalantechnologies/medplum-patient-portal/issues/87)). On a local Medplum server, a visit that had started five minutes earlier and had 25 minutes left was listed under Past visits and was not Home's next visit.
- FHIR R4 gives an `Appointment` a `start` and an `end`, both instants, and a `minutesDuration`, which "can be less than the duration between the start and end times", for example around a planned break ([Appointment](https://hl7.org/fhir/R4/appointment-definitions.html#Appointment.minutesDuration)). Invariant app-2 says a visit has both a start and an end, or neither.
- FHIR R4 defines no search parameter for an `Appointment`'s `end`. Medplum adds one, `end`, a `date` parameter on `Appointment.end` ([medplum#5328](https://github.com/medplum/medplum/pull/5328)). The portal runs on Medplum only ([0001](0001-frontend-only-app-on-medplum.md)).
- Medplum's server refuses a visit that breaks app-2. On a local Medplum 5.2.18 server, creating a visit with only a start, with a start and a `minutesDuration`, or with only an end each failed with "Constraint app-2 not met". The project setting that could turn validation off, `strictMode`, is deprecated, and only a super admin can set it.
- On the same server, `end=ge` and `end=lt` with the same instant matched a visit exactly once, a millisecond before its end, at its end and a millisecond after, for an end written in UTC and for one written with a `-06:00` offset.

## Decision

1. **A visit is upcoming until it ends.** Upcoming lists the visits that end now or later, and Past visits those that ended earlier, split by Medplum's `end` search parameter at the moment each tab first asks. Past visits reads every further page, when the patient presses "Show more", with that same moment. Upcoming stays soonest first and Past visits newest first, both by start. Everything else about the tabs stays as 0018 decides: visits entered in error and visits with no time show on neither tab, and a visit is placed by its time, not its status.
2. **Home's next visit is the booked visit that starts soonest among those that end now or later.** A visit in progress stays Home's next visit until it ends.
3. **`minutesDuration` is not read.** FHIR lets it be shorter than the time from start to end, and a visit with a start always has an end.

## Consequences

- A patient who is late sees the visit first under Upcoming, with its clinic's address, its clinician and its preparation, until the visit's end, and on Home while the clinic has it as booked.
- A visit moves from Upcoming to Past visits as it ends, the next time the tab asks. Each tab asks when it is first opened on the page and keeps its answer while the page stays open, as under 0018. So a visit that ends after Upcoming is opened and before Past visits is opened is listed under both until the page is opened again, and one that ends after Past visits is opened and before Upcoming is opened is listed under neither until then. Under 0018 the same happens to a visit that starts between the two.
- A visit that ends while Past visits is open is listed there only once the page is opened again, also when the patient presses "Show more" in between. Each further page is read by position, after the visits already listed. Asked with a later moment, the newly ended visit would join the list among the visits already listed and push every later visit down one place: the visit itself would never be shown, or would be shown out of turn, depending on where it sorts. Under 0018 the same happened to a visit that started between two pages.
- Home's "View" opens a visit in progress under Upcoming. If the visit has ended since Home read it, it is under Past visits, and nothing opens.
- Home shows booked visits only, as under 0018. A visit the clinic marks as arrived or checked in leaves Home then, and stays under Upcoming, as "Arrived" or "Checked in", until its end.
- A visit the clinic has marked canceled, completed or missed before its end is listed under Upcoming, as "Canceled", "Completed" or "Missed", until its end, since 0018 places a visit by its time, not its status, and turns down splitting the tabs by status. Home never shows it.
- A visit with only a start or only an end would show on neither tab. Medplum refuses to store one, as above.
- The searches use a parameter FHIR does not define, so another FHIR server would refuse them. Moving off Medplum would need its own decision anyway ([0001](0001-frontend-only-app-on-medplum.md)).

## Alternatives considered

- **The start plus `minutesDuration`.** Not chosen: FHIR lets the duration be shorter than the visit, and a FHIR search cannot add a duration to a start, so the portal would have to read every visit to split them.
- **The start, with a margin such as an hour.** Not chosen: the margin guesses the visit's length, so a two-hour visit would still leave early and a 15-minute visit would stay long after it ended.
- **A prefix on `date`, such as `eb`.** Not chosen: `date` is the visit's `start` alone, an instant, so no prefix on it can see when the visit ends.
- **Splitting in the browser.** Not chosen: Past visits reads one page at a time, so the portal would have to read every visit to place each one.
