# 0045. The family history the clinics recorded

Status: Accepted; the provider that reads what the policy allows is shared with devices by [0048](0048-devices.md)
Date: 2026-12-29

## Context

Sources: Medplum's [planning steps](https://www.medplum.com/ai/planning.md) and [rules for applications](https://www.medplum.com/ai/medplum-rules.md), consulted 2026-12-29 on the web, and FHIR R4's [FamilyMemberHistory](https://hl7.org/fhir/R4/familymemberhistory.html).

- [FR5](../product-requirements.md#fr5-health-records) and [#132](https://github.com/btrdotgroup/medplum-patient-portal/issues/132) ask for a Family history tab on Health records: each relative the clinics recorded, their conditions, and when each began. The prototype shows the tab only empty.
- A `FamilyMemberHistory` is about one relative of the patient. It needs a `status` (`partial`, `completed`, `entered-in-error` or `health-unknown`), the `patient` and a `relationship`. All else is optional: the `date` it was recorded or last updated, the relative's `name`, which may be a description such as "my cousin with the red hair", their `sex`, birth, age and death, notes, and any number of `condition`s, each with a `code`, an `outcome`, `contributedToDeath`, notes and an `onset[x]` that is an age, a range of ages, a period or text. No element names who wrote it.
- The record holds the health of a person who is not the patient and has not agreed to share it here.
- Medplum's search parameters for it are `patient`, `status`, `date`, `code` (each condition's code), `relationship`, `sex`, `identifier` and two for protocols. None reads the relative's name or an onset. Checked on a throwaway local Medplum 5.2.18 server: `_sort=-date` lists the records with no date first, `date:missing` tells them apart, `status:not=entered-in-error` leaves out only that status, and `_filter=relationship co "moth" or code co "moth"` finds the text in either, as `:text` does on one parameter.
- The demo's Medplum project gets the new access policies from a workflow that may finish after the app is deployed ([0030](0030-updating-the-demo-medplum-project.md)). Until then, the server refuses every search of the new type, also inside the batch behind "Received" ([0015](0015-naming-each-record-source.md)).

## Decision

1. **Each relative is one row**, titled with the relationship, with a line for each condition and when it started ("Type 2 diabetes · Started at age 52"), then the source and the date, a status tag and "View record". A relative with no condition reads "No conditions recorded", never that they are healthy. Rows are newest first by `date`, those with no date last, and a record entered in error is not listed.
2. **When a condition started is worded from all four forms**: "at age 52", "at 8 months old", "before age 50", "between age 40 and age 50", "at age 40 or later", "between March 2011 and June 2012", or the clinic's own words after "Started:". The unit's code decides, since FHIR makes it the exact one, and its words only when there is no code. In a range with a unit on one end, that unit counts for both, and a number with no unit at all is read as years.
3. **The status tag says what the clinic knows**: "Recorded" for `completed`, since "Completed" beside an illness could be read as cured, "Partly recorded" for `partial`, and "Health unknown" for `health-unknown`.
4. **Only the details show the relative's name**, so that it is not on a list others may see over the patient's shoulder, and two sisters can still be told apart. The details also show each condition's outcome, whether it contributed to the relative's death, its notes, the record's own notes, whether or when the relative died, and why their history is missing, with FHIR's four reasons in plain words, such as "The relative is not known", unless the clinic wrote its own words.
5. **The relative's age, date of birth and sex are not shown.** They identify another person, and an age is out of date as soon as it is written. Also not shown: why the history was taken, the protocols it followed, a death recorded as `false`, which was true only on the day it was written, and a condition marked as not contributing to a death, which would read as if a living relative had died.
6. **Search finds a relationship or a condition**, since both are on the row. FHIR combines two parameters only with "and", so the portal sends one `_filter`, FHIR's own [filter parameter](https://hl7.org/fhir/R4/search_filter.html), with "or". The text is quoted and escaped, so nothing a patient types is read as part of the filter.
7. **The access policies decide who may read it, and grant `search` only:**
   - The patient's policy and the demo patients' policy: the patient's own records, `FamilyMemberHistory?patient=%patient`, with any label, as for every other type.
   - The family policy, for full access: the same for the person whose record is opened, without records labeled restricted or very restricted, as [0025](0025-family-care-requests-and-limited-access.md) sets for every type.
   - The limited family policy: nothing.
8. **The portal shows family history only where the account's policy lets it be searched.** Without that, Health records has no such tab, Health profile no link to it, an address that names the tab opens All records, and nothing asks Medplum for it.
9. **"Received" and the welcome ask only for the types that the account's policy lets it search**, with family history among them. This extends [0015](0015-naming-each-record-source.md) and [0039](0039-welcome-while-the-record-is-empty.md): one type that a project does not grant yet no longer costs Home the whole answer.

## Consequences

- The portal works before and after a project's policies are updated. Once they are, the tab shows when Medplum next refreshes the account's profile, at the latest at the next load of the page.
- When a policy starts to allow family history while All records is open, the records on screen stay while it loads, with nothing that says it is loading, and a relative can then appear among them, as after "Try again" in 0020.
- When a policy stops allowing it while the page is open, a relative's open details close, and All records opens in place of the tab. Keyboard focus then goes to the top of the page, and the address still names the tab.
- All records reads up to twelve searches where [0020](0020-all-records-tab.md) counted ten.
- What a policy lets an account read, the account can also read through Medplum's API, the relative's name, age and date of birth included. Leaving them off the screen spares the patient and the relative, and protects neither from the account itself.
- A clinic that wants to keep a relative's history from a family member with full access labels the record restricted.
- A relationship recorded only as a code, with no text or display, reads "Relative", and a condition "Condition", as on the other tabs.
- A clinic that records "No known problems" does so as a condition, and the row shows those words. A family history that a clinic keeps as an empty list, with the reason on the `List`, is not shown.
- Two relatives with the same relationship have the same title. Their conditions, or the name in the details, tell them apart.
- When a policy leaves out a type the portal knows, "Received" no longer shows an error for it, and answers from the other types.

## Alternatives considered

- **Hiding the relative's name from family members with `hiddenFields` in the family policy.** Not chosen: 0025 makes full access everything the clinic has not labeled, and without a name two aunts could not be told apart.
- **Leaving family history out of the family policy.** Not chosen: a parent needs a child's family history for the child's care, and 0025 grants every type.
- **Showing the name on the row.** Not chosen: see decision 4.
- **One row for each condition.** Not chosen: the issue asks for each relative, and a relative with no condition would have no row.
- **Searching the conditions alone, as Conditions does.** Not chosen: "mother" would find nothing while a row titled "Mother" is on screen.
- **Two searches, merged in the browser.** Not chosen: their pages and totals could not be combined in one order.
- **Leaving family history out of "Received" until every project is updated.** Not chosen: the welcome could then greet a patient whose only record is a relative's.
- **Showing the tab always, with an error until the project is updated.** Ruled out by `AGENTS.md`.
