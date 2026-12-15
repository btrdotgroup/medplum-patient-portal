import {
  ALL_SERVICE_TYPES_CODE,
  getReferenceString,
  SCHEDULING_SERVICE_TYPE_SYSTEM,
  ServiceTypeReferenceURI,
  type WithId,
} from "@medplum/core";
import type {
  HealthcareService,
  Location,
  Organization,
  Schedule,
} from "@medplum/fhirtypes";
import { describe, expect, it } from "vitest";

import { CODE_SYSTEM, RESOURCE_TYPE } from "../../constants/fhir";
import type { BookingDirectory } from "../../types";
import { readOpenTimeWindow } from "../../utilities";
import {
  summarizeBookableClinicians,
  UNNAMED_CLINICIAN,
} from "./bookable-clinician";

const oak: WithId<Organization> = {
  resourceType: RESOURCE_TYPE.ORGANIZATION,
  id: "oak",
  name: "Oak Synthetic Dermatology",
};

const createService = (
  identifier: string,
  fields: Partial<HealthcareService> = {},
): WithId<HealthcareService> => ({
  resourceType: RESOURCE_TYPE.HEALTHCARE_SERVICE,
  id: identifier,
  active: true,
  providedBy: { reference: getReferenceString(oak) },
  ...fields,
});

const skinConcern = createService("skin-concern", { name: "Skin concern" });
const followUp = createService("follow-up", { name: "Follow-up review" });

const offer = (...services: WithId<HealthcareService>[]) =>
  services.map((service) => ({
    extension: [
      {
        url: ServiceTypeReferenceURI,
        valueReference: { reference: getReferenceString(service) },
      },
    ],
  }));

const referClinician = (identifier: string) =>
  getReferenceString({
    resourceType: RESOURCE_TYPE.PRACTITIONER,
    id: identifier,
  });

const createSchedule = (
  identifier: string,
  fields: Partial<Schedule> = {},
): WithId<Schedule> => ({
  resourceType: RESOURCE_TYPE.SCHEDULE,
  id: identifier,
  active: true,
  actor: [
    { reference: referClinician(identifier), display: "Dr. Mira Synthetic" },
  ],
  serviceType: offer(skinConcern),
  ...fields,
});

const OPEN_TIME_WINDOW = readOpenTimeWindow(
  new Date("2026-12-14T15:00:00.000Z"),
);

const summarize = (directory: BookingDirectory) =>
  summarizeBookableClinicians(directory, OPEN_TIME_WINDOW);

describe("summarizeBookableClinicians", () => {
  it("names each clinician, their clinic and the kinds of visit their schedule offers, in the order it lists them", () => {
    expect(
      summarize({
        locations: [],
        organizations: [oak],
        schedules: [
          createSchedule("mira", { serviceType: offer(skinConcern, followUp) }),
        ],
        services: [skinConcern, followUp],
      }),
    ).toEqual([
      {
        clinic: "Oak Synthetic Dermatology",
        identifier: "mira",
        name: "Dr. Mira Synthetic",
        scheduleReference: getReferenceString(createSchedule("mira")),
        visits: [
          {
            address: "",
            clinic: "Oak Synthetic Dermatology",
            name: "Skin concern",
            reference: getReferenceString(skinConcern),
            service: skinConcern,
          },
          {
            address: "",
            clinic: "Oak Synthetic Dermatology",
            name: "Follow-up review",
            reference: getReferenceString(followUp),
            service: followUp,
          },
        ],
      },
    ]);
  });

  it("names the clinic of each kind of visit apart, and every clinic on the clinician, for a schedule that offers kinds of visit at two clinics", () => {
    const maple: WithId<Organization> = {
      resourceType: RESOURCE_TYPE.ORGANIZATION,
      id: "maple",
      name: "Maple Synthetic Dental",
    };
    const checkup = createService("checkup", {
      name: "Dental checkup",
      providedBy: { reference: getReferenceString(maple) },
    });

    const [clinician] = summarize({
      locations: [],
      organizations: [oak, maple],
      schedules: [
        createSchedule("mira", { serviceType: offer(skinConcern, checkup) }),
      ],
      services: [skinConcern, checkup],
    });

    expect(clinician.clinic).toBe(
      "Oak Synthetic Dermatology, Maple Synthetic Dental",
    );
    expect(clinician.visits.map(({ clinic, name }) => [name, clinic])).toEqual([
      ["Skin concern", "Oak Synthetic Dermatology"],
      ["Dental checkup", "Maple Synthetic Dental"],
    ]);
  });

  it("offers every active kind of visit on a schedule marked as offering all of them", () => {
    const [clinician] = summarize({
      locations: [],
      organizations: [oak],
      schedules: [
        createSchedule("mira", {
          serviceType: [
            {
              coding: [
                {
                  system: SCHEDULING_SERVICE_TYPE_SYSTEM,
                  code: ALL_SERVICE_TYPES_CODE,
                },
              ],
            },
          ],
        }),
      ],
      services: [skinConcern, followUp],
    });

    expect(clinician.visits.map(({ name }) => name)).toEqual([
      "Skin concern",
      "Follow-up review",
    ]);
  });

  it("leaves out a schedule whose kinds of visit are not active or not listed, and a kind of visit listed twice once", () => {
    expect(
      summarize({
        locations: [],
        organizations: [oak],
        schedules: [
          createSchedule("closed", { serviceType: offer(followUp) }),
          createSchedule("none", { serviceType: undefined }),
          createSchedule("twice", {
            serviceType: offer(skinConcern, skinConcern),
          }),
        ],
        services: [skinConcern],
      }).map(({ identifier, visits }) => ({
        identifier,
        visits: visits.map(({ name }) => name),
      })),
    ).toEqual([{ identifier: "twice", visits: ["Skin concern"] }]);
  });

  it("names a clinician with no name, a clinic only by its reference's name or not at all, and a kind of visit by its type or as a visit", () => {
    const typedService = createService("typed", {
      providedBy: { display: "Maple Synthetic Dental" },
      type: [
        {
          coding: [
            {
              system: CODE_SYSTEM.SNOMED_CLINICAL_TERMS,
              display: "Dental checkup",
            },
          ],
        },
      ],
    });
    const unnamedService = createService("unnamed", { providedBy: undefined });

    expect(
      summarize({
        locations: [],
        organizations: [],
        schedules: [
          createSchedule("lena", {
            actor: [{ reference: referClinician("lena") }],
            serviceType: offer(typedService, unnamedService),
          }),
        ],
        services: [typedService, unnamedService],
      }).map(({ clinic, name, visits }) => ({
        clinic,
        name,
        visits: visits.map((visit) => visit.name),
      })),
    ).toEqual([
      {
        clinic: "Maple Synthetic Dental",
        name: UNNAMED_CLINICIAN,
        visits: ["Dental checkup", "Visit"],
      },
    ]);
  });

  it("says where each kind of visit takes place by its place's address, else the place's name or the name on its reference, though its one place is listed twice", () => {
    const addressedPlace: WithId<Location> = {
      resourceType: RESOURCE_TYPE.LOCATION,
      id: "addressed",
      name: "Oak Synthetic Dermatology",
      address: { line: ["120 Example Lane"], city: "Austin", state: "TX" },
    };
    const textAddressedPlace: WithId<Location> = {
      resourceType: RESOURCE_TYPE.LOCATION,
      id: "text-addressed",
      address: { text: "Second floor, Oak Synthetic Tower" },
    };
    const namedPlace: WithId<Location> = {
      resourceType: RESOURCE_TYPE.LOCATION,
      id: "named",
      name: "Oak Synthetic Annex",
    };
    const services = [
      createService("addressed", {
        name: "Addressed",
        location: [
          { reference: getReferenceString(addressedPlace) },
          { reference: getReferenceString(addressedPlace) },
        ],
      }),
      createService("text-addressed", {
        name: "Text addressed",
        location: [{ reference: getReferenceString(textAddressedPlace) }],
      }),
      createService("named", {
        name: "Named",
        location: [{ reference: getReferenceString(namedPlace) }],
      }),
      createService("unreadable", {
        name: "Unreadable",
        location: [
          {
            reference: getReferenceString({
              resourceType: RESOURCE_TYPE.LOCATION,
              id: "unreadable",
            }),
            display: "Oak Synthetic Clinic",
          },
        ],
      }),
      createService("nowhere", { name: "Nowhere" }),
    ];

    const [clinician] = summarize({
      locations: [addressedPlace, textAddressedPlace, namedPlace],
      organizations: [oak],
      schedules: [createSchedule("mira", { serviceType: offer(...services) })],
      services,
    });

    expect(
      clinician.visits.map(({ address, name }) => ({ address, name })),
    ).toEqual([
      { address: "120 Example Lane, Austin, TX", name: "Addressed" },
      { address: "Second floor, Oak Synthetic Tower", name: "Text addressed" },
      { address: "Oak Synthetic Annex", name: "Named" },
      { address: "Oak Synthetic Clinic", name: "Unreadable" },
      { address: "", name: "Nowhere" },
    ]);
  });

  it("leaves out a kind of visit offered at more than one place, which one booking could not name alone, and a clinician who offers only such kinds", () => {
    const atTwoPlaces = (identifier: string, name: string) =>
      createService(identifier, {
        name,
        location: [
          {
            reference: getReferenceString({
              resourceType: RESOURCE_TYPE.LOCATION,
              id: "oak-downtown",
            }),
          },
          { display: "Oak Synthetic North Clinic" },
        ],
      });
    const downtownAndNorth = atTwoPlaces("both-sites", "Skin check");
    const elsewhere = atTwoPlaces("elsewhere", "Mole review");

    expect(
      summarize({
        locations: [],
        organizations: [oak],
        schedules: [
          createSchedule("mira", {
            serviceType: offer(downtownAndNorth, skinConcern),
          }),
          createSchedule("lena", {
            actor: [
              {
                reference: referClinician("lena"),
                display: "Dr. Lena Synthetic",
              },
            ],
            serviceType: offer(elsewhere),
          }),
        ],
        services: [downtownAndNorth, elsewhere, skinConcern],
      }).map(({ name, visits }) => ({
        name,
        visits: visits.map((visit) => visit.name),
      })),
    ).toEqual([{ name: "Dr. Mira Synthetic", visits: ["Skin concern"] }]);
  });

  it("names a clinician only from the clinicians a schedule lists, not its rooms or other actors, and leaves out a schedule that lists no clinician", () => {
    const southWing = getReferenceString({
      resourceType: RESOURCE_TYPE.LOCATION,
      id: "south-wing",
    });

    expect(
      summarize({
        locations: [],
        organizations: [oak],
        schedules: [
          createSchedule("mira", {
            actor: [
              {
                reference: referClinician("mira"),
                display: "Dr. Mira Synthetic",
              },
              { reference: southWing, display: "South Wing" },
            ],
          }),
          createSchedule("lena", {
            actor: [
              {
                type: RESOURCE_TYPE.PRACTITIONER_ROLE,
                display: "Dr. Lena Synthetic, dermatologist",
              },
              { display: "Laser suite" },
            ],
          }),
          createSchedule("room", {
            actor: [{ reference: southWing, display: "South Wing" }],
          }),
          createSchedule("device", {
            actor: [{ display: "Imaging device" }],
          }),
        ],
        services: [skinConcern],
      }).map(({ identifier, name }) => [identifier, name]),
    ).toEqual([
      ["lena", "Dr. Lena Synthetic, dermatologist"],
      ["mira", "Dr. Mira Synthetic"],
    ]);
  });

  it("leaves out a schedule whose planning horizon leaves no time in the next two weeks, and keeps one that overlaps them or sets none", () => {
    const withHorizon = (identifier: string, start?: string, end?: string) =>
      createSchedule(identifier, {
        actor: [
          {
            reference: referClinician(identifier),
            display: `Dr. ${identifier}`,
          },
        ],
        planningHorizon: { start, end },
      });

    expect(
      summarize({
        locations: [],
        organizations: [oak],
        schedules: [
          withHorizon(
            "ended",
            "2026-11-01T00:00:00.000Z",
            "2026-12-14T14:59:00.000Z",
          ),
          withHorizon("later", "2026-12-28T15:01:00.000Z"),
          withHorizon("ending", undefined, "2026-12-14T15:00:00.000Z"),
          withHorizon("starting", "2026-12-28T15:00:00.000Z"),
          withHorizon(
            "within",
            "2026-12-20T00:00:00.000Z",
            "2026-12-21T00:00:00.000Z",
          ),
          createSchedule("unset"),
        ],
        services: [skinConcern],
      })
        .map(({ identifier }) => identifier)
        .toSorted(),
    ).toEqual(["ending", "starting", "unset", "within"]);
  });

  it("lists clinicians by name, whatever order Medplum returns them in", () => {
    expect(
      summarize({
        locations: [],
        organizations: [oak],
        schedules: [
          createSchedule("owen", {
            actor: [
              {
                reference: referClinician("owen"),
                display: "Dr. Owen Synthetic",
              },
            ],
          }),
          createSchedule("lena", {
            actor: [
              {
                reference: referClinician("lena"),
                display: "Dr. Lena Synthetic",
              },
            ],
          }),
          createSchedule("mira", {
            actor: [
              {
                reference: referClinician("mira"),
                display: "Dr. Mira Synthetic",
              },
            ],
          }),
        ],
        services: [skinConcern],
      }).map(({ name }) => name),
    ).toEqual([
      "Dr. Lena Synthetic",
      "Dr. Mira Synthetic",
      "Dr. Owen Synthetic",
    ]);
  });
});
