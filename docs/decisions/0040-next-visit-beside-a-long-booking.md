# 0040. Home's next visit beside a long booking

Status: Accepted
Date: 2026-12-28

## Context

Source: Medplum's [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted 2026-12-28 on the web. The change reads `Appointment` only, as before, so it adds no resource type, profile, search parameter or access rule.

- This record supersedes decision 2 of [0035](0035-visit-upcoming-until-it-ends.md): Home's next visit is the booked visit that starts soonest among those that end now or later. The rest of 0035 still holds.
- 0035 chose that rule so that a late patient still sees a visit in progress. It does not mention visits that last days. A patient with a booked hospital stay from December 23 to January 6 saw "Dec 23 · 2:16 PM" as the next visit on December 26, and neither the visit running at that moment nor the one the next day ([#207](https://github.com/btrdotgroup/medplum-patient-portal/issues/207)). A visit saved with an end time that is too late does the same until that time.
- Home shows booked visits only. A clinic that marks the stay as arrived takes it off Home, but not every clinic does.

## Decision

1. **Home's next visit is the booked visit that starts soonest among those that began within the last 24 hours or have yet to begin, and that end now or later.** A visit of up to 24 hours stays Home's next visit until it ends, also across midnight, and a booking that began more than 24 hours ago no longer hides the visits after it.
2. **When there is no such visit, Home shows the booked visit still in progress that began last.** A patient whose only booked visit is the stay sees the stay until it ends, with "View". Home reads "None booked" only when no booked visit ends now or later.
3. **The 24 hours are elapsed time**, counted back from the moment Home asks, not a day on the calendar. They are the same in every time zone and when the clocks change.
4. **Appointments does not change.** The stay is listed under Upcoming until it ends, as 0035 decides.

## Consequences

- Home and Appointments agree: until it ends, the visit Home shows is under Upcoming, where "View" opens it, and Home never reads "None booked" while Upcoming lists a visit as "Scheduled".
- A stay hides the visits after it for its first 24 hours, as any visit in progress does. A patient whose stay began this morning sees the stay, not this afternoon's visit, until tomorrow morning.
- A visit saved with an end time that is too late counts as one still in progress until then. It hides the visits after it until that end, for at most its first 24 hours, and, when it is the only booked visit, it stays Home's next visit until that end.
- A booked visit that lasts more than 24 hours gives way to the next booked visit after its first 24 hours, however far ahead that visit is. The stay is then only under Upcoming.
- Home asks Medplum a second question only when the first finds no visit, so a patient with no recent or coming visit costs one more request each time their Home loads. Both questions are asked as of the same moment, so no visit falls between them.
- When only the second question fails, Home says that the next visit could not load, with "Try again", and not "None booked".

## Alternatives considered

- **The 24 hours alone, with "None booked" when the stay is the only booked visit.** Not chosen: Home would say that nothing is booked while Upcoming lists the stay as "Scheduled", and the patient would lose the link to it that they have today.
- **The visit that ends soonest.** Not chosen: a short visit inside a longer one would show before the longer one, against 0035, and a visit in the middle of a stay next month would show before the stay.
- **Visits that began today, on the patient's calendar.** Not chosen: a visit from 11:50 PM to 12:20 AM would leave Home at midnight.
- **Leaving out visits longer than some number of hours.** Not chosen: a search cannot compare a visit's start with its end, and a stay that begins tomorrow should show.
- **Reading every visit that has not ended and choosing in the browser.** Not chosen: Home would read every coming visit to show one.
