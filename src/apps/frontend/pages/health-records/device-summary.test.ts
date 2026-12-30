import { createReference } from "@medplum/core";
import type { Device } from "@medplum/fhirtypes";
import { HomerSimpson } from "@medplum/mock";
import { beforeAll, describe, expect, it } from "vitest";

import {
  DEVICE_NAME_TYPE,
  DEVICE_STATUS,
  DEVICE_STATUS_REASON,
  DEVICE_TYPE,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import {
  assertValidResource,
  oakDermatology,
  RECEIVED_AT,
} from "../../test-medplum";
import { showDatesInTimeZone } from "../../test-time-zone";
import { DEFINITIONS_TIME_LIMIT } from "../../test-timeouts";
import { RecordSourceNames } from "../../types";
import { listRepeatedDeviceNames, summarizeDevice } from "./device-summary";

const pacemaker = { text: "Cardiac pacemaker" };
const deviceIdentifier = "09506000134352";
const readableIdentifier = `(01)${deviceIdentifier}(10)SAMPLE42(21)1001`;

const summarize = (
  overrides: Partial<Device> = {},
  recordSourceNames = new RecordSourceNames(),
  repeatedNames = new Set<string>(),
) =>
  summarizeDevice(
    assertValidResource({
      resourceType: RESOURCE_TYPE.DEVICE,
      id: "pacemaker",
      status: DEVICE_STATUS.ACTIVE,
      patient: createReference(HomerSimpson),
      type: pacemaker,
      ...overrides,
    }),
    recordSourceNames,
    repeatedNames,
  );

const listShownDetails = (overrides: Partial<Device>) =>
  summarize(overrides)
    .device?.details.filter(({ value }) => value)
    .map(({ label, value }) => [label, value]);

describe("summarizeDevice", () => {
  beforeAll(() => {
    summarize();
  }, DEFINITIONS_TIME_LIMIT);

  it.each<[string, Partial<Device>, string]>([
    ["its type's own words", {}, "Cardiac pacemaker"],
    [
      "the first of its type's codings that has a name",
      {
        type: {
          coding: [
            { ...DEVICE_TYPE.DENTAL_IMPLANT_SYSTEM, display: undefined },
            DEVICE_TYPE.DENTAL_IMPLANT_SYSTEM,
            DEVICE_TYPE.DENTAL_IMPLANT_ABUTMENT,
          ],
        },
      },
      "Dental implant system",
    ],
    [
      "its one name, whatever kind of name it is",
      {
        deviceName: [{ name: "Spare pacer", type: DEVICE_NAME_TYPE.OTHER }],
      },
      "Spare pacer",
    ],
    [
      "nothing more than a device, when it has neither a name nor a type",
      { type: undefined },
      "Device",
    ],
    [
      "nothing more than a device, when its type is only a code",
      {
        type: {
          coding: [
            { ...DEVICE_TYPE.DENTAL_IMPLANT_SYSTEM, display: undefined },
          ],
        },
      },
      "Device",
    ],
  ])("titles a device with %s", (_case, overrides, title) => {
    expect(summarize(overrides).title).toBe(title);
  });

  it("titles a device with several names by the one people use, then the patient's own, the label's, the maker's and the model's, and lists the rest in that order", () => {
    const deviceName = [
      { name: "Kept in a drawer", type: DEVICE_NAME_TYPE.OTHER },
      { name: "SDR-7", type: DEVICE_NAME_TYPE.MODEL_NAME },
      { name: "Sample Rhythm", type: DEVICE_NAME_TYPE.MANUFACTURER_NAME },
      { name: "SAMPLE PACER SDR", type: DEVICE_NAME_TYPE.UDI_LABEL_NAME },
      { name: "My pacer", type: DEVICE_NAME_TYPE.PATIENT_REPORTED_NAME },
      { name: "Sample Pacer", type: DEVICE_NAME_TYPE.USER_FRIENDLY_NAME },
    ];
    const namesInOrder = deviceName.toReversed().map(({ name }) => name);

    namesInOrder.forEach((title, position) => {
      const remainingNames = deviceName.slice(0, deviceName.length - position);
      expect(summarize({ deviceName: remainingNames }).title).toBe(title);
    });
    expect(listShownDetails({ deviceName })).toEqual([
      ["Type", "Cardiac pacemaker"],
      ["Other names", namesInOrder.slice(1).join(" · ")],
    ]);
  });

  it("shows a name recorded twice once, and no type that only repeats the title", () => {
    expect(
      listShownDetails({
        deviceName: [
          {
            name: pacemaker.text,
            type: DEVICE_NAME_TYPE.USER_FRIENDLY_NAME,
          },
          { name: pacemaker.text, type: DEVICE_NAME_TYPE.UDI_LABEL_NAME },
        ],
      }),
    ).toEqual([]);
  });

  it("shows a type that is also one of the names once, and keeps names that hold commas apart", () => {
    expect(
      listShownDetails({
        type: { text: "Knee implant" },
        deviceName: [
          { name: "Left knee", type: DEVICE_NAME_TYPE.USER_FRIENDLY_NAME },
          { name: "Knee implant", type: DEVICE_NAME_TYPE.UDI_LABEL_NAME },
          {
            name: "KNEE PROSTHESIS, TIBIAL, LEFT",
            type: DEVICE_NAME_TYPE.MANUFACTURER_NAME,
          },
          { name: "TK-9", type: DEVICE_NAME_TYPE.MODEL_NAME },
        ],
      }),
    ).toEqual([
      ["Type", "Knee implant"],
      ["Other names", "KNEE PROSTHESIS, TIBIAL, LEFT · TK-9"],
    ]);
  });

  it.each<[string, Device["udiCarrier"], [string, string][]]>([
    ["nothing when the clinic recorded none", undefined, []],
    [
      "the form people read, without the part of it that names the model",
      [{ carrierHRF: readableIdentifier, deviceIdentifier }],
      [["Unique device identifier", readableIdentifier]],
    ],
    [
      "the part that names the model, never as unique, when that is all there is",
      [{ deviceIdentifier }],
      [["Device identifier", deviceIdentifier]],
    ],
    [
      "the model's part in another carrier only when no full identifier holds it",
      [
        { carrierHRF: readableIdentifier },
        { deviceIdentifier },
        { deviceIdentifier: "M320SAMPLE1" },
        { carrierHRF: readableIdentifier },
      ],
      [
        ["Unique device identifier", readableIdentifier],
        ["Device identifier", "M320SAMPLE1"],
      ],
    ],
    [
      "each of several full identifiers",
      [{ carrierHRF: readableIdentifier }, { carrierHRF: "+M320SAMPLE1/7" }],
      [["Unique device identifier", `${readableIdentifier} · +M320SAMPLE1/7`]],
    ],
    [
      "nothing when only the barcode's bytes are recorded",
      [{ carrierAIDC: "MDEwOTUwNjAwMDEzNDM1Mg==" }],
      [],
    ],
    [
      "the model's part of another carrier when it only matches a full identifier's serial number",
      [
        {
          carrierHRF: `(01)00312345678906(21)${deviceIdentifier}`,
          deviceIdentifier: "00312345678906",
        },
        { deviceIdentifier },
      ],
      [
        [
          "Unique device identifier",
          `(01)00312345678906(21)${deviceIdentifier}`,
        ],
        ["Device identifier", deviceIdentifier],
      ],
    ],
    [
      "the model's part of another carrier when it is only the start of a longer one",
      [{ carrierHRF: "+M320SAMPLE1/7" }, { deviceIdentifier: "M320SAMPLE" }],
      [
        ["Unique device identifier", "+M320SAMPLE1/7"],
        ["Device identifier", "M320SAMPLE"],
      ],
    ],
    ...[
      ["GS1", `(17)281130(01)${deviceIdentifier}(21)1001`, deviceIdentifier],
      [
        "GS1, with no brackets",
        `01${deviceIdentifier}211001`,
        deviceIdentifier,
      ],
      ["HIBCC", "+M320SAMPLE1/$$7LOT42", "M320SAMPLE1"],
      ["ICCBBA", "=/A9999XYZ100T0474=,000025", "A9999XYZ100T0474"],
    ].map(
      ([agency, carrierHRF, modelPart]): [
        string,
        Device["udiCarrier"],
        [string, string][],
      ] => [
        `the full identifier alone when it holds another carrier's model part, as ${agency} writes it`,
        [{ carrierHRF }, { deviceIdentifier: modelPart }],
        [["Unique device identifier", carrierHRF]],
      ],
    ),
    [
      "the full identifier alone when its own model part is written in a form of its own",
      [{ carrierHRF: "SAMPLE-7-1001", deviceIdentifier: "SAMPLE-7" }],
      [["Unique device identifier", "SAMPLE-7-1001"]],
    ],
  ])("shows as identifiers %s", (_case, udiCarrier, identifiers) => {
    expect(
      summarize({ udiCarrier }).device?.rowDetails.map(({ label, value }) => [
        label,
        value,
      ]),
    ).toEqual(identifiers);
    expect(listShownDetails({ udiCarrier })).toEqual(identifiers);
  });

  it.each<[string, Partial<Device>, string]>([
    [
      "its serial number",
      { modelNumber: "SDR7", serialNumber: "1001" },
      "Serial number 1001",
    ],
    [
      "its model number when it has no serial number",
      { modelNumber: "SDR7" },
      "Model number SDR7",
    ],
    ["nothing when it has neither", {}, ""],
  ])(
    "tells a device from another of the same name by %s, and only then",
    (_case, overrides, distinction) => {
      const repeatedNames = listRepeatedDeviceNames([
        { resourceType: RESOURCE_TYPE.DEVICE, type: pacemaker },
        { resourceType: RESOURCE_TYPE.DEVICE, type: pacemaker },
      ]);
      const { device } = summarize(overrides, undefined, repeatedNames);

      expect(device?.distinction).toBe(distinction);
      expect(
        device?.rowDetails.map(({ label, value }) => `${label} ${value}`),
      ).toEqual(distinction ? [distinction] : []);
      expect(summarize(overrides).device).toMatchObject({
        distinction: "",
        rowDetails: [],
      });
    },
  );

  it("shows what the clinic recorded about safety, the maker and the device's numbers, and leaves out dates, the parent device and the owner", () => {
    expect(
      listShownDetails({
        safety: [
          { text: "MR Conditional" },
          { text: "Contains latex" },
          { text: "MR Conditional" },
        ],
        manufacturer: "Sample Cardiac Devices",
        modelNumber: "SDR7",
        lotNumber: "SAMPLE42",
        serialNumber: "1001",
        distinctIdentifier: "W0000 26 000001",
        expirationDate: "2028-11-30",
        manufactureDate: "2025-11-30",
        parent: { display: "Sample Pacing System" },
        owner: { display: "Oak Synthetic Dermatology" },
      }),
    ).toEqual([
      ["Safety", "MR Conditional · Contains latex"],
      ["Manufacturer", "Sample Cardiac Devices"],
      ["Model number", "SDR7"],
      ["Lot number", "SAMPLE42"],
      ["Serial number", "1001"],
      ["Distinct identifier", "W0000 26 000001"],
    ]);
  });

  it.each([
    [DEVICE_STATUS.ACTIVE, "Active"],
    [DEVICE_STATUS.INACTIVE, "Inactive"],
    [DEVICE_STATUS.UNKNOWN, "Unknown"],
    [undefined, ""],
  ])("words the status %s as %j", (status, words) => {
    expect(summarize({ status }).status).toBe(words);
  });

  it("gives each reason for the status once, and none that is only a code", () => {
    expect(
      summarize({
        status: DEVICE_STATUS.INACTIVE,
        statusReason: [
          { text: "Battery replaced" },
          {
            coding: [
              {
                ...DEVICE_STATUS_REASON.HARDWARE_DISCONNECTED,
                display: undefined,
              },
            ],
          },
          {
            coding: [DEVICE_STATUS_REASON.OFF],
          },
          { text: "Battery replaced" },
        ],
      }).statusReasons,
    ).toEqual(["Battery replaced", "Off"]);
    expect(summarize().statusReasons).toEqual([]);
  });

  it("keeps the clinic's notes in order, with who wrote each", () => {
    expect(
      summarize({
        note: [
          { text: "Left side of the chest." },
          { text: "Check yearly.", authorString: "Dr. Mira Synthetic" },
        ],
      }).notes.map(({ author, text }) => [text, author]),
    ).toEqual([
      ["Left side of the chest.", ""],
      ["Check yearly.", "Dr. Mira Synthetic"],
    ]);
  });

  it("names the source, gives the device no date of its own, and says when it was received in the patient's own time zone", () => {
    showDatesInTimeZone("Asia/Kolkata");
    const recordSourceNames = new RecordSourceNames([
      [oakDermatology.address, oakDermatology.name],
    ]);

    const { date, dateTime, identifier, received, source } = summarize(
      {
        meta: { source: oakDermatology.address, lastUpdated: RECEIVED_AT },
        manufactureDate: "2025-11-30",
      },
      recordSourceNames,
    );

    expect({ date, dateTime, identifier, source }).toEqual({
      date: "",
      dateTime: undefined,
      identifier: `${RESOURCE_TYPE.DEVICE}/pacemaker`,
      source: oakDermatology.name,
    });
    expect(received).toContain("October 29, 2026 · 2:40 AM");
  });
});
