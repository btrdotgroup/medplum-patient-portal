# 0048. The devices the clinics recorded

Status: Accepted
Date: 2026-12-29

## Context

Sources: Medplum's [planning steps](https://www.medplum.com/ai/planning.md) and [rules for applications](https://www.medplum.com/ai/medplum-rules.md), FHIR R4's [Device](https://hl7.org/fhir/R4/device.html) and US Core's [Implantable Device](https://hl7.org/fhir/us/core/StructureDefinition-us-core-implantable-device.html), version 8.0.1.

- [FR5](../product-requirements.md#fr5-health-records) and [#133](https://github.com/btrdotgroup/medplum-patient-portal/issues/133) ask for a Devices tab on Health records: each device's name or type, its status, its unique device identifier where the clinic recorded one, and its source. The prototype shows the tab only empty.
- FHIR requires no element of a `Device`. It can have several `deviceName`s, each with a kind (`user-friendly-name`, `patient-reported-name`, `udi-label-name`, `manufacturer-name`, `model-name` or `other`), one `type`, a `status` (`active`, `inactive`, `entered-in-error` or `unknown`) and several `udiCarrier`s. A clinic's own equipment is a `Device` too, and names no `patient`.
- US Core requires `udiCarrier.deviceIdentifier`, the part that names the model, wherever a carrier is recorded. `carrierHRF` is the whole identifier as people read it, and `carrierAIDC` the barcode's bytes.
- FHIR R4 gives `Device` no date to search or sort by. `expirationDate` and `manufactureDate` are about the product, not about when the patient received it.
- Checked on a throwaway local Medplum 5.2.18 server: `_sort=device-name` orders devices by whichever of a device's names and type words comes first in the alphabet, which need not be the one a row shows; `_sort=-date` is refused; `device-name:contains` finds text anywhere in any name, in the type's text or in a coding's name, ignoring case; and `status:not=entered-in-error` keeps a device with no status. FHIR's `_filter` joins `device-name`, `udi-carrier` and `udi-di`, the parameters that read an identifier, with "or".

## Decision

1. **Devices are listed by the name each row shows, in alphabetical order**, ignoring case and with "Sensor 2" before "Sensor 10". The server cannot sort by that name, so the portal reads every page of the patient's devices, 100 at a time, and sorts them once it has them all. The tab has no "Show more".
2. **On All records, devices come last**, in the same order, with the other records that have no date ([0020](0020-all-records-tab.md)).
3. **A device is titled with its name, else its type, else "Device".** Of several names, the first of these kinds is the title: user-friendly, reported by the patient, on the label, the manufacturer's, the model's, then any other. The details show the type and the other names, so a brand name is never the only thing a patient has to go by.
4. **The identifier is on the row and in the details.** The form people read is the "Unique device identifier". The part that names only the model is a "Device identifier", shown when no full identifier holds it as its own model part, read as GS1, HIBCC and ICCBBA write it, since it is not unique to the device. A device without one shows no line and no empty field. Two devices with the same title also show the serial number, else the model number, on the row and in the name of "View record".
5. **The status tag uses FHIR's own words**, "Active", "Inactive" or "Unknown", and the details give each reason the clinic recorded. A device with no status has no tag, and one entered in error is not listed.
6. **The details also show** the safety information, such as whether the device is safe in an MRI scan, the manufacturer, the model, lot and serial numbers, the distinct identifier of a tissue product, which a recall may name, and the clinic's notes.
7. **The expiration date is not shown.** For an implant it is the last day the product could be implanted, so a past date would read as if the device in the patient's body had failed. Also not shown: the manufacture date, the parent device, the owner, the location, the contact, and the settings and versions. US Core marks the expiration and manufacture dates "must support", which asks an app to be able to handle them, not to show them to the patient.
8. **Search finds a device by any of its names, its type or its identifier**, with one `_filter`, as 0045 does for family history.
9. **The access policies decide who may read devices, and grant `search` only:**
   - The patient's policy and the demo patients' policy: the patient's own devices, `Device?patient=%patient`, with any label, as for every other type. A device that names no patient is never found.
   - The family policy, for full access: the same for the person whose record is opened, without devices labeled restricted or very restricted, as [0025](0025-family-care-requests-and-limited-access.md) sets for every type.
   - The limited family policy: nothing. A device can reveal a condition, and limited access covers appointments only.
10. **The portal shows devices only where the account's policy lets them be searched**, as [0045](0045-family-history.md) does for family history. One provider now answers for both kinds (`HealthRecordAccessProvider`), so a further kind adds an answer to it rather than a provider of its own. "Received" and the welcome count devices too.
11. **A long word wraps wherever it must**, in every list, detail and dialog, through `overflow-wrap` in `style.css`, since Base Web has no property for it. Ordinary words stay whole, an identifier stays one piece of text for a screen reader, and tables keep their own layout.

## Consequences

- The portal works before and after a project's policies are updated, with the timing that 0045 describes.
- When any page of the devices cannot be read, none is listed, and "Try again" reads them all again: a partial list in alphabetical order would hide which devices are missing.
- All records reads up to thirteen searches, and one more for each further 100 devices, where 0045 counted twelve.
- A patient with more than 100 devices waits for each further page, one after another, on Devices and the first time All records opens. Other records show meanwhile only on their own tabs.
- On All records, a device shows only once every dated record has been read, so a patient with a long history presses "Show more" before reaching it. The Devices tab shows it at once.
- A device whose identifier is recorded only as the barcode's bytes, which US Core does not allow, shows no identifier.
- A type recorded only as a code, with no text or display, reads "Device", as on the other tabs.
- Two devices with the same title and no identifier, serial number or model number read the same in the list. Only the details or the clinic's notes can tell them apart.

## Alternatives considered

- **The server's own order, `_sort=device-name`, one page at a time.** Not chosen: a pacemaker titled "Sample Pacer" would be listed under "Cardiac pacemaker", its type, and the list would look unordered.
- **The first name recorded as the title.** Not chosen: FHIR gives the names no order, so the title could be a model number.
- **Newest first by when the portal received each device.** Not chosen: an import can bring years of devices in one day, and the date would read as the day the patient got the device.
- **Active devices first.** Not chosen: a second order inside the list is harder to scan, and the tag already says which are active.
- **The expiration date in the details.** Not chosen: see decision 7.
- **A second access provider, beside the one for family history.** Not chosen: it would repeat the same subscription for each kind.
