import { describe, expect, it } from "vitest";

import { landingTheme, SOURCE_SHADES } from "./landing-theme";
import findSourceShade from "./source-shade";

const { colors } = landingTheme;

describe("findSourceShade", () => {
  it.each([
    ["Oak Dermatology", 0],
    ["Harbor Laboratory", 1],
    ["Maple Dental", 2],
    ["Pine Family Clinic", 3],
    ["Westside Primary Care", 4],
    ["Cedar Urgent Care", 5],
  ])("gives %s its own shade on the first page", (source, index) => {
    expect(findSourceShade(source)).toBe(colors[SOURCE_SHADES[index]]);
  });

  it("gives a source the first page does not name the same one of the six shades every time", () => {
    const shade = findSourceShade("Birch Eye Center");

    expect(shade).toBe(findSourceShade("Birch Eye Center"));
    expect(SOURCE_SHADES.map((name) => colors[name])).toContain(shade);
  });
});
