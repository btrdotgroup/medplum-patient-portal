import {
  createReference,
  getReferenceString,
  Operator,
  type WithId,
} from "@medplum/core";
import type { Device, Patient } from "@medplum/fhirtypes";
import { HomerSimpson, MockClient } from "@medplum/mock";
import { describe, expect, it } from "vitest";

import {
  RESOURCE_TYPE,
  SEARCH_FILTER_PARAMETER,
  SEARCH_PARAMETER,
} from "../../constants/fhir";
import { readSearchRequest } from "../../test-medplum";
import { answerAsServer } from "../../test-record-filter";
import DeviceService from "./device.service";

const eleanor: WithId<Patient> = {
  resourceType: RESOURCE_TYPE.PATIENT,
  id: "eleanor",
};

const listNamesFoundBy = async (text: string, names: string[]) => {
  const medplum = new MockClient({ profile: HomerSimpson });
  for (const name of names) {
    await medplum.createResource<Device>({
      resourceType: RESOURCE_TYPE.DEVICE,
      patient: createReference(eleanor),
      type: { text: name },
    });
  }
  const search = answerAsServer(medplum);
  const { data } = await new DeviceService(medplum).listDevices({
    patientReference: getReferenceString(eleanor),
    recordFilter: { sourceAddresses: [], text },
  });
  return {
    filters: search.mock.calls.flatMap(
      ([resourceType, query]) =>
        readSearchRequest(medplum, resourceType, query).filters ?? [],
    ),
    found: data?.resources.map(({ type }) => type?.text),
    nextPosition: data?.nextPosition,
  };
};

describe("DeviceService", () => {
  it("asks in one filter for the text in a device's names or type, or in its identifier", async () => {
    const { filters } = await listNamesFoundBy("pacemaker", []);

    expect(
      filters.filter(({ code }) => code === SEARCH_FILTER_PARAMETER),
    ).toEqual([
      {
        code: SEARCH_FILTER_PARAMETER,
        operator: Operator.EQUALS,
        value: `${SEARCH_PARAMETER.DEVICE_NAME} co "pacemaker" or ${SEARCH_PARAMETER.UDI_CARRIER} co "pacemaker" or ${SEARCH_PARAMETER.UDI_DEVICE_IDENTIFIER} co "pacemaker"`,
      },
    ]);
  });

  it("sends no text filter when nothing is searched for, and leaves no page unread", async () => {
    const { filters, found, nextPosition } = await listNamesFoundBy("", [
      "Walking frame",
      "Hearing aid",
    ]);

    expect(filters.map(({ code }) => code)).not.toContain(
      SEARCH_FILTER_PARAMETER,
    );
    expect(found).toEqual(["Hearing aid", "Walking frame"]);
    expect(nextPosition).toBeNull();
  });

  it("orders names as people do, ignoring case and with a smaller number first", async () => {
    const { found } = await listNamesFoundBy("", [
      "Sensor 10",
      "Hearing aid",
      "aortic valve",
      "Sensor 2",
    ]);

    expect(found).toEqual([
      "aortic valve",
      "Hearing aid",
      "Sensor 2",
      "Sensor 10",
    ]);
  });

  it.each([
    ["a comma", "implant, left", "Knee implant, left"],
    ["a dollar sign and a vertical bar", "a$b|c", "Pump A$B|C"],
    ["quotation marks", 'the "good"', 'Pump, the "good" one'],
    ["a backslash", "back\\slash", "Back\\slash"],
  ])(
    "finds a name with %s in it as it is written, and no other",
    async (_case, text, name) => {
      const { found } = await listNamesFoundBy(text, [
        name,
        "Implant",
        "Left hearing aid",
        "Pump",
      ]);

      expect(found).toEqual([name]);
    },
  );
});
