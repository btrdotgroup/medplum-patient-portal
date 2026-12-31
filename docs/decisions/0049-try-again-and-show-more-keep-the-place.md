# 0049. "Try again" and "Show more" keep the patient's place

Status: Accepted
Date: 2026-12-30

## Context

- This record extends [0011](0011-shared-data-across-pages.md), whose rule 1 keeps the last answer on screen and whose rule 6 has "Try again" ask again only for what failed.
- A request clears its earlier error as soon as it starts. On Home, Health profile and every page with a list of records, the error therefore left the page when the patient pressed its "Try again", with the button that had focus. A browser then gives focus to the page's `body`, and a keyboard or a screen reader loses its place. "Show more" did the same when the last page arrived and the button left ([#156](https://github.com/btrdotgroup/medplum-patient-portal/issues/156)).
- People & access, the clinicians on Book an appointment, the notice about access to a family member's record and the list of records in the header already kept their error while they asked again. When the second try failed too, no word in the error changed. In the header and in the access notice only the name of the button changed, to "loading Try again" and back.
- Home asked again for everything it reads, and Current care and Next visit hid an answer the portal still held when a later read failed, against rules 6 and 1 of 0011.

## Decision

These rules hold for the errors that stand on a page: on Home, Health profile, every page with a list of records, People & access and Book an appointment, and, where a rule says so, for the header and the access notice.

1. **The error stays, with its message, until the new try has ended.** A second press while it asks does nothing. `useRetryNotice` does this for a page that reads several things: it asks again only for those that failed, and keeps the message the patient pressed "Try again" under. On a list, a new search or source ends the try at once, since nobody waits for its answer any more. Another tab does not: the error speaks for every tab of the page.
2. **What the try is doing is on the screen.** `RetryStatus` stands under the error. It says "Trying again…", and "Tried again. It did not work." when the read fails again. It is a status message, so a screen reader is told at every try, also at the third. It says so only while the message is the one the try ended with, never for a read that nobody tried again. In the header and the access notice the button itself shows that it is loading, so there the status is for screen readers only and speaks once the try has failed. It does not repeat the message, which those two already have read out again when their button changes.
3. **Focus is moved only when it was lost,** that is, when it is on the page's `body` and the patient has not clicked or tapped on another place since. After a try that succeeds, it goes to the nearest heading above the error, which stays on the page. For the access notice it goes to the notice's own place. After a try that fails, "Try again" still has it.
4. **After the last page of "Show more", focus goes to the title of the record after the last one listed,** the one the patient asked to read next. When that page adds none, it goes to the title of the last record. While more pages remain, focus stays on "Show more".
5. **Moving focus scrolls the page only when the patient has not scrolled since they pressed.** So the place that has focus can be seen, and a patient who scrolled on stays where they are reading.
6. **An answer that could not be read again says so.** "Could not update" stands under each fact and section of Home, and each fact of Health profile, that still shows its last answer. A booking also asks for the next visit again, so that Home does not go back to "None booked".
7. **On Home, when records were last received is one read of two steps:** the last record with a source and, when there is none, whether there is any other record ([0039](0039-welcome-while-the-record-is-empty.md)). When only the second step fails, "Try again" takes both. This is an exception to rule 6 of 0011: the second is only asked for the answer to the first, which may have changed.

## Consequences

- A new page with several reads passes them to `useRetryNotice` with the reference to its heading, and shows `RetryNotice`.
- A new list of records marks each title with `buildRecordTitleProperties`. A list that does not loses focus after the last page, and nothing else breaks.
- When a page of "Show more" fails and "Try again" in the error reads it, focus goes to the page's heading, as after every other "Try again". When the patient presses "Show more" again instead, it goes to the first record added.
- Home and Health profile tell a screen reader "could not update" for an answer they still show and could not read again, and "could not load" only for one they do not have.
- A booking costs one more search.
- The header's "Try again" still moves focus with code of its own: it does not follow points 3 and 5 for a click elsewhere, a try that fails, or a page that has been scrolled.
- The errors inside the booking dialog keep their own way: they leave when the patient tries again, and focus goes to the step's title or the time field.

## Alternatives considered

- **Drawing the error again at each failure, so that a screen reader reads the alert.** Not chosen: the button in it, which has focus, would leave the page.
- **Changing the words of the error after a second failure.** Not chosen: a third failure would again change nothing.
- **Repeating the message after "Tried again."** Not chosen: it would stand twice on the screen, and the header and the access notice would have it read twice.
- **Focus on the error's place when it leaves, as the access notice does.** Not chosen for pages: nothing is left there, and the heading names where the patient is.
- **Focus on the whole record after "Show more".** Not chosen: Narrator reads the record twice, and a test report is long.
- **Focus on the tab after the last page of "Show more".** Not chosen: the patient would go through every record already read to reach the new ones.
- **Never scrolling when focus moves.** Not chosen: after the third page the record that has focus is a hundred records below the screen.
- **A button that stays, disabled, after the last page.** Not chosen: a disabled button loses focus too, and it offers nothing.
