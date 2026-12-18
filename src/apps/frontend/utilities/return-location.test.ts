import type { Location } from "react-router";
import { describe, expect, it } from "vitest";

import routes from "../constants/routes";
import {
  keepReturnLocation,
  readReturnLocation,
  removeReturnLocation,
} from "./return-location";

const EARLIER_PATIENT = "synthetic-eleanor";
const FAMILY_MEMBER = "synthetic-theo";

const locationOf = (pathname: string, state: unknown = null): Location => ({
  hash: "",
  key: "synthetic-key",
  pathname,
  search: "",
  state,
});

const keptPath = { hash: "", pathname: routes.TEST_RESULTS, search: "" };

describe("keepReturnLocation", () => {
  it("keeps no page when the record on screen was a family member's, though the page's history state names no record yet", () => {
    expect(
      keepReturnLocation(locationOf(routes.TEST_RESULTS), {
        lastPatientIdentifier: EARLIER_PATIENT,
        lastRecordIdentifier: FAMILY_MEMBER,
      }),
    ).toBeNull();
  });

  it.each([
    ["the patient's own", EARLIER_PATIENT],
    ["not yet known, in a tab that has shown no record", undefined],
  ])(
    "keeps the page, noting the patient's own record, when the record on screen was %s",
    (_, lastRecordIdentifier) => {
      expect(
        keepReturnLocation(locationOf(routes.TEST_RESULTS), {
          lastPatientIdentifier: EARLIER_PATIENT,
          lastRecordIdentifier,
        }),
      ).toEqual({
        returnLocation: {
          path: keptPath,
          state: { recordIdentifier: EARLIER_PATIENT },
        },
      });
    },
  );

  it("keeps the page with the record its history state names, whose choices the next sign-in drops if they belong to another record", () => {
    const state = { recordIdentifier: FAMILY_MEMBER };

    expect(
      keepReturnLocation(locationOf(routes.TEST_RESULTS, state), {
        lastPatientIdentifier: EARLIER_PATIENT,
        lastRecordIdentifier: EARLIER_PATIENT,
      }),
    ).toEqual({ returnLocation: { path: keptPath, state } });
  });
});

describe("readReturnLocation", () => {
  it("reads a page of the portal kept by an earlier sign-in page", () => {
    const returnLocation = { path: keptPath, state: null };

    expect(readReturnLocation({ returnLocation })).toEqual(returnLocation);
  });

  it.each([
    ["an address written as text", "https://example.com/"],
    [
      "an address of another site",
      { hash: "", pathname: "//example.com/", search: "" },
    ],
    [
      "an address that is no page of the portal",
      { hash: "", pathname: "/login", search: "" },
    ],
    ["an address with no search", { hash: "", pathname: routes.TEST_RESULTS }],
    ["no address", undefined],
  ])("reads nothing from %s", (_, path) => {
    expect(readReturnLocation({ returnLocation: { path } })).toBeNull();
  });
});

describe("removeReturnLocation", () => {
  it("keeps the rest of the page's history state", () => {
    expect(
      removeReturnLocation({
        isHeadingFocusDue: true,
        returnLocation: { path: keptPath, state: null },
      }),
    ).toEqual({ isHeadingFocusDue: true });
  });
});
