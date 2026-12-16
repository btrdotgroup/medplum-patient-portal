# 0033. The first page's dates and sections

Status: Accepted
Date: 2026-12-17

## Context

- This record extends [0027](0027-first-page-and-demo-patients.md), which still holds in full. 0027 keeps the tour's next visit two weeks ahead and says nothing about its other dates. It shows the first page after signing out on Home, and does not say where on that page the visitor lands.
- The tour draws Eleanor Walsh's example records. Their dates were fixed text in the drawings, so they grew older each day while the next visit stayed two weeks ahead: on December 16, 2026, Home's drawing said the records were last received on October 29 ([#142](https://github.com/jalantechnologies/medplum-patient-portal/issues/142)).
- `npm run load:example` moves every date in Eleanor's records by the number of days from the data's own day, October 29, 2026, to the day of the load. Her son Theo's access ends on his eighteenth birthday, which the loader counts from his birth date once moved.
- At one instant, two visitors can be on different calendar days. Rule 23 of `AGENTS.md` asks for every date in the reader's own time zone.
- The first page and Home share the address `/`. The first page scrolls to the section its address names, such as `#demo`, the demo patients' section. Signing in from that section kept `#demo` in Home's address, so signing out on Home opened the first page at that section and not at its top.
- Any change of address closes the phone's menu, and the sign-out button in that menu shows that the sign-out is under way. A filter or a tab is part of the address too.

## Decision

1. **The tour's dates count from the visitor's day.** Apart from the next visit, every date in the tour is the date in Eleanor's example data, moved by the number of days from the data's own day to the visitor's day. "Last received" is then the visitor's day, and each other date keeps its distance from it. Theo's access ends on his eighteenth birthday, counted from his moved birth date, as the loader counts it.
2. **The day is the visitor's own, read once.** It is the calendar day in the visitor's time zone when the first page opens, and all of the tour's drawings share it.
3. **A section belongs to the first page only.** Once a signed-in patient is on Home, the portal removes the section from the address. It replaces the history entry, and keeps the rest of the address and the entry's state. Signing out does not change the address itself.

## Consequences

- The tour reads as Eleanor's record does after a load on the visitor's day, apart from the next visit, which 0027 sets.
- A visitor who leaves the first page open past midnight sees the day it was opened until they load it again.
- The tour repeats dates that the example data holds. A test compares the two, so changing one without the other fails.
- Signing out on Home opens the first page at its top, in every tab left open on Home. A visitor who has not signed in and opens `/#demo` still lands on the demo patients.
- The phone's menu stays open and shows that the sign-out is under way, and a filter or a tab stays as the patient left it.
- Home cannot have sections of its own in its address while this rule stands.

## Alternatives considered

- **Newer fixed dates.** Not chosen: they would grow old again.
- **The day in the example data's own time zone, US Central.** Not chosen: for part of each day a visitor in India or Australia would read yesterday as "Last received".
- **Each drawing reading the clock when it is shown.** Not chosen: during a tour watched past midnight, two pages would count from different days.
- **Moving the date Theo's access ends by the same number of days.** Not chosen: it can be a day off his eighteenth birthday, because the birth date and the end date do not always cross the same number of February 29ths.
- **Removing the section while signing out.** Not chosen: the change of address closes the phone's menu at once, and the patient sees nothing until Medplum answers.
- **Removing the section only at sign-in.** Not chosen: a signed-in patient who opens `/#demo` from a bookmark would still sign out to that section.
- **Opening `/` after every sign-out.** Not chosen: 0027 keeps the sign-in page after signing out on any page other than Home.
