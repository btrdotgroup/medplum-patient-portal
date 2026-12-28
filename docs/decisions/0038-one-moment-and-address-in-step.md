# 0038. One moment for both tabs, and an address in step

Status: Accepted
Date: 2026-12-24

## Context

Source: Medplum's [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted 2026-12-24 on the web. The change reads `Appointment` and `CarePlan` as before, so it adds no resource type, profile, search parameter or access rule.

- This record changes four points of earlier records, and the rest of the three still holds. One is of [0035](0035-visit-upcoming-until-it-ends.md): that each tab of Appointments splits the visits at the moment the tab first asks. Two are of [0018](0018-appointments-page.md): a visit its address names that is not on the open tab, or not under the chosen source, "opens nothing", which now also takes it out of the address; and the separator between a visit's places, which 0018 does not name. One is of [0019](0019-care-plans-page.md): a plan its address names that is not listed "opens once the patient lists more or clears the source".
- Under 0035, a visit that ended after one tab was opened and before the other was listed under both tabs or under neither until the page was opened again ([#152](https://github.com/btrdotgroup/medplum-patient-portal/issues/152), [#184](https://github.com/btrdotgroup/medplum-patient-portal/issues/184)). 0035 named this as a known consequence.
- Past visits and each tab of plans list one page of 100 at a time, with "Show more". The address of Appointments and Care plans names the opened visit or plan, so a reload can open it again. A record opened from a later page is not on the first page a reload lists. The address went on naming it with nothing open, and its details opened on their own, over the list, once "Show more" or a chosen source listed it.
- Home's next visit was worded with its month and day only, so a visit on March 5, 2027 read on March 2, 2026 as three days away.
- React Router moves to a new address at once, and draws it a moment later, as an update that can wait. A list that arrives in between is drawn while the page still shows the old address. An address written then, from what is on screen, replaces the one the patient has just chosen.
- A visit's places were joined with a comma and a space, which Medplum's `formatAddress` also puts between the parts of each address, so two places read as one address.

## Decision

1. **Both tabs of Appointments split the visits at one moment, taken when the page opens.** `AppointmentListProvider` takes it and gives it to every search of either tab: the first, one for another source, one tried again after a failure, and every "Show more" on Past visits. Opening the page again takes a new moment. Which time of the visit is compared stays as 0035 decides: its end.
2. **The address names only a record that is open or can still open.** Once the open tab's list has loaded for the chosen source without the visit or plan the address names, the portal removes it from the address. While that list loads, and after it fails to load, the address keeps it, and it opens when the list loads with it. On a tab of Care plans that lists no plans (Goals, Referrals & orders and Care team), it removes a named plan at once, since no list there can hold it. The portal replaces the history entry, so Back still leaves the page.
3. **What the patient has just chosen comes first.** The portal removes the record only while the router is still at the address on screen. If the patient has already chosen another tab, source or page, it leaves the address alone.
4. **Choosing a source drops the opened record from the address, as changing tab does.** The patient has then turned to another list, also when the first one is still loading or has failed.
5. **Home gives the next visit's year when it is not the year of today**, both on the patient's own calendar: "Mar 5, 2027 · 9:00 AM", and "Nov 3 · 10:30 AM" for a visit this year. The first page's tour, which words the visit as Home does ([0027](0027-first-page-and-demo-patients.md)), follows the same rule.
6. **A visit's places are set apart by " · "**, the separator between the other parts of its card, each place once.

## Consequences

- Each visit is under exactly one tab for as long as the page stays open, whichever tab is opened first. One that ends meanwhile stays under Upcoming until the page is opened again. Choosing "Appointments" in the menu while on the page does not open it again.
- Home reads its next visit on its own each time it opens. If that visit has ended since, "View" opens Upcoming without it, nothing opens, and the address stops naming it.
- After a reload, a record opened from a later page has to be found and opened again.
- Taking a record out of the address is a change of address, which closes the phone's menu ([0033](0033-first-page-dates-and-sections.md)). A patient who opens the menu in the first moments of the page can see it close by itself, as the list loads without the record its address names, or at once on a tab that lists no plans. They have to open it again.
- Rule 3 reads the router's own position from React Router's `UNSAFE_DataRouterContext`, since `useLocation` gives the address on screen. The name warns that it can change in any release. If it does, the type check or the tests that choose a tab or a page just as a list arrives fail.
- A visit in progress across midnight on New Year's Eve reads with the old year from midnight on, such as "Dec 31, 2026 · 11:50 PM".

## Alternatives considered

- **Asking both tabs again whenever either is opened.** Not chosen: every change of tab would ask Medplum twice instead of showing the answer the page already holds.
- **Asking again on a timer as a visit ends.** Not chosen: the list would change under the patient while they read it.
- **Reading further pages after a reload until the record is found.** Not chosen: a visit from years ago could take many requests, and the patient would wait for a list they did not ask for.
- **Reading the one record the address names.** Not chosen: its details would open over a list that does not hold it, on a tab it may not belong to.
- **Keeping the record in the address and opening it only when the patient chooses it.** Not chosen: the address would go on naming a record that is not on screen, and a shared or bookmarked link would open it for no visible reason.
- **Writing the address without asking the router where it is.** Not chosen: a tab or a page the patient chose just as the list arrived was undone. Waiting with `useDeferredValue`, drawing at once with `flushSync` and comparing the location's key were tried, and did not prevent it.
- **Showing the year from some number of days ahead.** Not chosen: any number is a guess, and around New Year a visit a few days away is in another year.
- **A line for each place.** Not chosen: the card gives the clinician, the clinic and the place on one line, as in the prototype.
