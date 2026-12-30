import { getReferenceString, type WithId } from "@medplum/core";
import type { CodeableConcept, Device } from "@medplum/fhirtypes";

import type { RecordSourceNames } from "../../types";
import {
  formatRecordDateTime,
  humanizeCode,
  joinDetails,
  listDeviceNames,
  nameCodeableConcept,
  nameDevice,
  omitRepeatedDetail,
  summarizeNote,
} from "../../utilities";
import type {
  DeviceDetail,
  HealthRecordDevice,
  HealthRecordSummary,
} from "./health-record-summary";

const MODEL_PART_PATTERNS = [
  /\(01\)(\d{14})/,
  /^01(\d{14})/,
  /^\+([^/]+)/,
  /^=\/([^=]+)/,
];

const listDistinct = (values: string[]): string[] => [
  ...new Set(values.filter(Boolean)),
];

const listConceptNames = (concepts: CodeableConcept[] = []): string[] =>
  listDistinct(concepts.map(nameCodeableConcept));

const findModelPart = (uniqueIdentifier: string): string | undefined =>
  MODEL_PART_PATTERNS.map(
    (pattern) => pattern.exec(uniqueIdentifier)?.[1],
  ).find(Boolean);

const listIdentifiers = ({ udiCarrier = [] }: Device): DeviceDetail[] => {
  const uniqueIdentifiers = listDistinct(
    udiCarrier.map(({ carrierHRF }) => carrierHRF ?? ""),
  );
  const modelIdentifiers = listDistinct(
    udiCarrier.map(({ carrierHRF = "", deviceIdentifier = "" }) =>
      carrierHRF.includes(deviceIdentifier) ? "" : deviceIdentifier,
    ),
  ).filter(
    (modelIdentifier) =>
      !uniqueIdentifiers.some(
        (uniqueIdentifier) =>
          findModelPart(uniqueIdentifier) === modelIdentifier,
      ),
  );
  return [
    {
      label: "Unique device identifier",
      value: joinDetails(...uniqueIdentifiers),
    },
    { label: "Device identifier", value: joinDetails(...modelIdentifiers) },
  ];
};

const listOtherNames = (device: Device): string[] =>
  listDeviceNames(device).filter(
    (name) =>
      name !== nameDevice(device) && name !== nameCodeableConcept(device.type),
  );

const listNumbers = ({
  distinctIdentifier = "",
  lotNumber = "",
  modelNumber = "",
  serialNumber = "",
}: Device): Record<"distinct" | "lot" | "model" | "serial", DeviceDetail> => ({
  distinct: { label: "Distinct identifier", value: distinctIdentifier },
  lot: { label: "Lot number", value: lotNumber },
  model: { label: "Model number", value: modelNumber },
  serial: { label: "Serial number", value: serialNumber },
});

const hasValue = ({ value }: DeviceDetail): boolean => Boolean(value);

const summarizeDetails = (
  device: Device,
  isNameRepeated: boolean,
): HealthRecordDevice => {
  const identifiers = listIdentifiers(device);
  const { distinct, lot, model, serial } = listNumbers(device);
  const distinctions = isNameRepeated
    ? [serial, model].filter(hasValue).slice(0, 1)
    : [];
  return {
    details: [
      ...identifiers,
      {
        label: "Type",
        value: omitRepeatedDetail(
          nameCodeableConcept(device.type),
          nameDevice(device),
        ),
      },
      { label: "Other names", value: joinDetails(...listOtherNames(device)) },
      {
        label: "Safety",
        value: joinDetails(...listConceptNames(device.safety)),
      },
      { label: "Manufacturer", value: device.manufacturer ?? "" },
      model,
      lot,
      serial,
      distinct,
    ],
    distinction: joinDetails(
      ...distinctions.map(({ label, value }) => `${label} ${value}`),
    ),
    rowDetails: [...identifiers.filter(hasValue), ...distinctions],
  };
};

export const listRepeatedDeviceNames = (devices: Device[]): Set<string> => {
  const names = devices.map(nameDevice);
  return new Set(
    names.filter((name, position) => names.indexOf(name) !== position),
  );
};

export const summarizeDevice = (
  device: WithId<Device>,
  recordSourceNames: RecordSourceNames,
  repeatedNames: Set<string>,
): HealthRecordSummary => ({
  author: "",
  date: "",
  dateTime: undefined,
  device: summarizeDetails(device, repeatedNames.has(nameDevice(device))),
  identifier: getReferenceString(device),
  notes: device.note?.map(summarizeNote) ?? [],
  reactions: [],
  received: formatRecordDateTime(device.meta?.lastUpdated),
  relative: null,
  source: recordSourceNames.findName(device.meta?.source),
  status: humanizeCode(device.status),
  statusReasons: listConceptNames(device.statusReason),
  title: nameDevice(device),
  value: "",
  verification: "",
});
