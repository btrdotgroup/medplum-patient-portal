import { createReference } from "@medplum/core";
import type {
  FamilyMemberHistory,
  FamilyMemberHistoryCondition,
  Quantity,
} from "@medplum/fhirtypes";
import { HomerSimpson } from "@medplum/mock";
import { beforeAll, describe, expect, it } from "vitest";

import {
  CODE_SYSTEM,
  FAMILY_MEMBER_HISTORY_ABSENT_REASON,
  FAMILY_MEMBER_HISTORY_STATUS,
  QUANTITY_COMPARATOR,
  RELATIVE,
  RESOURCE_TYPE,
  TIMING_PERIOD_UNIT,
} from "../../constants/fhir";
import {
  assertValidResource,
  codeFrom,
  oakDermatology,
  RECEIVED_AT,
} from "../../test-medplum";
import { showDatesInChicago, showDatesInTimeZone } from "../../test-time-zone";
import { DEFINITIONS_TIME_LIMIT } from "../../test-timeouts";
import { RecordSourceNames } from "../../types";
import summarizeFamilyMemberHistory from "./family-history-summary";

const diabetes = { text: "Type 2 diabetes" };

const summarize = (overrides: Partial<FamilyMemberHistory> = {}) =>
  summarizeFamilyMemberHistory(
    assertValidResource({
      resourceType: RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
      id: "mother",
      status: FAMILY_MEMBER_HISTORY_STATUS.COMPLETED,
      patient: createReference(HomerSimpson),
      relationship: { text: "Mother" },
      ...overrides,
    }),
    new RecordSourceNames(),
  );

const summarizeCondition = (overrides: Partial<FamilyMemberHistoryCondition>) =>
  summarize({ condition: [{ code: diabetes, ...overrides }] }).relative
    ?.conditions[0];

const describeOnset = (onset: Partial<FamilyMemberHistoryCondition>) =>
  summarizeCondition(onset)?.onset;

const inUnit = (value: number, code: string, unit?: string): Quantity => ({
  value,
  unit,
  system: CODE_SYSTEM.UNIFIED_CODE_FOR_UNITS_OF_MEASURE,
  code,
});

const inYears = (value: number): Quantity =>
  inUnit(value, TIMING_PERIOD_UNIT.YEAR, "years");

describe("summarizeFamilyMemberHistory", () => {
  beforeAll(() => {
    summarize();
  }, DEFINITIONS_TIME_LIMIT);

  it("reads the relative, the day, when the portal received the record and its source, and no author, since FHIR has none", () => {
    showDatesInChicago();
    const sourceNames = new RecordSourceNames();
    const summary = summarizeFamilyMemberHistory(
      {
        resourceType: RESOURCE_TYPE.FAMILY_MEMBER_HISTORY,
        id: "mother",
        meta: { lastUpdated: RECEIVED_AT, source: oakDermatology.address },
        status: FAMILY_MEMBER_HISTORY_STATUS.COMPLETED,
        patient: createReference(HomerSimpson),
        date: "2026-09-14",
        relationship: { text: "Mother" },
        name: "Robin",
        note: [{ text: "Told by the patient.", time: "2026-09-14" }],
      },
      sourceNames,
    );

    expect(summary).toEqual({
      author: "",
      date: "September 14, 2026",
      dateTime: "2026-09-14",
      device: null,
      identifier: `${RESOURCE_TYPE.FAMILY_MEMBER_HISTORY}/mother`,
      notes: [
        {
          author: "",
          date: "September 14, 2026",
          text: "Told by the patient.",
        },
      ],
      reactions: [],
      received: "October 28, 2026 · 4:10 PM Central Time",
      relative: { conditions: [], deceased: "", name: "Robin" },
      source: "",
      status: "Recorded",
      statusReasons: [],
      title: "Mother",
      value: "",
      verification: "",
    });
  });

  it.each<[string, FamilyMemberHistory["relationship"], string]>([
    [
      "its text before a coding's display",
      { text: "Mom", coding: [RELATIVE.MOTHER] },
      "Mom",
    ],
    [
      "the first display among several codings, starting with a capital letter",
      {
        coding: [
          { system: "http://example.org/relatives", code: "12" },
          RELATIVE.MATERNAL_GRANDMOTHER,
          RELATIVE.GRANDMOTHER,
        ],
      },
      "Maternal grandmother",
    ],
    [
      "a word for any relative when only a code is recorded",
      codeFrom(RELATIVE.MOTHER.system, RELATIVE.MOTHER.code),
      "Relative",
    ],
  ])("names the relative by %s", (_case, relationship, title) => {
    expect(summarize({ relationship }).title).toBe(title);
  });

  it.each([
    [FAMILY_MEMBER_HISTORY_STATUS.COMPLETED, "Recorded"],
    [FAMILY_MEMBER_HISTORY_STATUS.PARTIAL, "Partly recorded"],
    [FAMILY_MEMBER_HISTORY_STATUS.HEALTH_UNKNOWN, "Health unknown"],
    ["sent-by-another-system", "Sent by another system"],
  ])("words the status %s as %s", (status, words) => {
    expect(
      summarize({ status: status as FamilyMemberHistory["status"] }).status,
    ).toBe(words);
  });

  it.each([
    [
      FAMILY_MEMBER_HISTORY_ABSENT_REASON.DEFERRED,
      "The information can be given later",
    ],
    [
      FAMILY_MEMBER_HISTORY_ABSENT_REASON.SUBJECT_UNKNOWN,
      "The relative is not known",
    ],
    [
      FAMILY_MEMBER_HISTORY_ABSENT_REASON.UNABLE_TO_OBTAIN,
      "The information could not be obtained",
    ],
    [
      FAMILY_MEMBER_HISTORY_ABSENT_REASON.WITHHELD,
      "The information was not shared",
    ],
  ])(
    "words FHIR's reason %o for a missing history, with or without a display, with FHIR's name for it as the text, and beside another system's code",
    ({ code, display }, words) => {
      const { coding = [] } = codeFrom(CODE_SYSTEM.HISTORY_ABSENT_REASON, code);

      expect(summarize({ dataAbsentReason: { coding } }).statusReasons).toEqual(
        [words],
      );
      for (const text of [display, display.toUpperCase()]) {
        expect(
          summarize({ dataAbsentReason: { coding, text } }).statusReasons,
        ).toEqual([words]);
      }
      expect(
        summarize({
          dataAbsentReason: {
            coding: [
              {
                system: "http://example.org/reasons",
                code: "9",
                display: "Reason nine",
              },
              { ...coding[0], display: "A display in jargon" },
            ],
          },
        }).statusReasons,
      ).toEqual([words]);
    },
  );

  it.each<[string, FamilyMemberHistory["dataAbsentReason"], string[]]>([
    [
      "the clinic's own text before FHIR's code",
      {
        ...codeFrom(
          CODE_SYSTEM.HISTORY_ABSENT_REASON,
          FAMILY_MEMBER_HISTORY_ABSENT_REASON.WITHHELD.code,
        ),
        text: "Not asked",
      },
      ["Not asked"],
    ],
    [
      "the display of a code from another system",
      {
        coding: [
          {
            system: "http://example.org/reasons",
            code: FAMILY_MEMBER_HISTORY_ABSENT_REASON.WITHHELD.code,
            display: "Not on file",
          },
        ],
      },
      ["Not on file"],
    ],
    [
      "nothing for a code from another system with no display",
      codeFrom("http://example.org/reasons", "9"),
      [],
    ],
    [
      "text that is FHIR's name for a reason, with no code to say so",
      { text: FAMILY_MEMBER_HISTORY_ABSENT_REASON.SUBJECT_UNKNOWN.display },
      [FAMILY_MEMBER_HISTORY_ABSENT_REASON.SUBJECT_UNKNOWN.display],
    ],
    ["nothing when no reason is recorded", undefined, []],
  ])(
    "says why a relative's history is missing by %s",
    (_case, dataAbsentReason, statusReasons) => {
      expect(summarize({ dataAbsentReason }).statusReasons).toEqual(
        statusReasons,
      );
    },
  );

  it("keeps every condition in the clinic's order, the same one recorded twice included, each named by its text, else a display, else a word for any condition", () => {
    const conditions = summarize({
      condition: [
        { code: { text: "Breast cancer" }, onsetAge: inYears(45) },
        { code: { text: "Breast cancer" }, onsetAge: inYears(60) },
        {
          code: {
            coding: [
              { system: "http://example.org/conditions", code: "7" },
              {
                system: CODE_SYSTEM.SNOMED_CLINICAL_TERMS,
                code: "44054006",
                display: "Diabetes mellitus type 2",
              },
            ],
          },
        },
        { code: codeFrom(CODE_SYSTEM.SNOMED_CLINICAL_TERMS, "195967001") },
      ],
    }).relative?.conditions;

    expect(conditions?.map(({ name, onset }) => [name, onset])).toEqual([
      ["Breast cancer", "Started at age 45"],
      ["Breast cancer", "Started at age 60"],
      ["Diabetes mellitus type 2", ""],
      ["Condition", ""],
    ]);
  });

  it.each<[string, Quantity, string]>([
    ["years", inYears(52), "Started at age 52"],
    [
      "years by their code alone",
      inUnit(52, TIMING_PERIOD_UNIT.YEAR),
      "Started at age 52",
    ],
    ["months", inUnit(8, TIMING_PERIOD_UNIT.MONTH), "Started at 8 months old"],
    ["one day", inUnit(1, TIMING_PERIOD_UNIT.DAY), "Started at 1 day old"],
    [
      "months by the code beside a unit that says years",
      inUnit(8, TIMING_PERIOD_UNIT.MONTH, "years"),
      "Started at 8 months old",
    ],
    [
      "years by the code beside a unit that says months",
      inUnit(8, TIMING_PERIOD_UNIT.YEAR, "months"),
      "Started at age 8",
    ],
    [
      "months in a short unit",
      inUnit(8, TIMING_PERIOD_UNIT.MONTH, "mo"),
      "Started at 8 months old",
    ],
    [
      "one month in a plural unit",
      inUnit(1, TIMING_PERIOD_UNIT.MONTH, "months"),
      "Started at 1 month old",
    ],
    [
      "less than an age",
      { ...inYears(50), comparator: QUANTITY_COMPARATOR.LESS_THAN },
      "Started before age 50",
    ],
    [
      "an age or less",
      { ...inYears(50), comparator: QUANTITY_COMPARATOR.LESS_OR_EQUAL },
      "Started at age 50 or earlier",
    ],
    [
      "an age or more",
      { ...inYears(50), comparator: QUANTITY_COMPARATOR.GREATER_OR_EQUAL },
      "Started at age 50 or later",
    ],
    [
      "more than an age",
      { ...inYears(50), comparator: QUANTITY_COMPARATOR.GREATER_THAN },
      "Started after age 50",
    ],
    ["a unit with no value", { unit: "years" }, ""],
  ])("says when a condition started by an age in %s", (_case, age, onset) => {
    expect(describeOnset({ onsetAge: age })).toBe(onset);
  });

  it.each<[string, FamilyMemberHistoryCondition["onsetRange"], string]>([
    [
      "both ends",
      { low: inYears(40), high: inYears(50) },
      "Started between age 40 and age 50",
    ],
    [
      "ends in different units",
      { low: inUnit(6, TIMING_PERIOD_UNIT.MONTH), high: inYears(2) },
      "Started between 6 months old and age 2",
    ],
    [
      "both ends the same",
      { low: inYears(40), high: inYears(40) },
      "Started at age 40",
    ],
    [
      "a start of zero",
      { low: inYears(0), high: inYears(5) },
      "Started between age 0 and age 5",
    ],
    [
      "years in a short unit and no code",
      { low: { value: 40, unit: "yr" }, high: { value: 50, unit: "Y" } },
      "Started between age 40 and age 50",
    ],
    [
      "no unit, read as years",
      { low: { value: 40 }, high: { value: 50 } },
      "Started between age 40 and age 50",
    ],
    [
      "months and no code",
      { low: { value: 6, unit: "months" }, high: { value: 9, unit: "months" } },
      "Started between 6 months old and 9 months old",
    ],
    [
      "years in words that end in old, and no code",
      {
        low: { value: 40, unit: "years old" },
        high: { value: 50, unit: "yrs. of age" },
      },
      "Started between age 40 and age 50",
    ],
    [
      "months in words that end in old, and no code",
      { high: { value: 9, unit: "months old" } },
      "Started at 9 months old or earlier",
    ],
    [
      "a short unit that is a code itself",
      { low: { value: 1, unit: "mo" }, high: { value: 3, unit: "wk" } },
      "Started between 1 month old and 3 weeks old",
    ],
    [
      "a code FHIR does not name and no unit",
      { low: { value: 6, code: "MO" }, high: { value: 9, code: "MO" } },
      "Started between 6 months old and 9 months old",
    ],
    [
      "a code in braces and no unit",
      { low: { value: 40, code: "{yrs}" }, high: { value: 50, code: "{yo}" } },
      "Started between age 40 and age 50",
    ],
    [
      "one month and one week in plural words",
      { low: { value: 1, unit: "Weeks" }, high: { value: 1, unit: "mos." } },
      "Started between 1 week old and 1 month old",
    ],
    [
      "short words for years",
      {
        low: { value: 40, unit: "y.o." },
        high: { value: 50, unit: "year-old" },
      },
      "Started between age 40 and age 50",
    ],
    [
      "days in a short unit, and a unit the portal does not know",
      { low: { value: 1, unit: "d" }, high: { value: 2, unit: "fortnights" } },
      "Started between 1 day old and 2 fortnights old",
    ],
    [
      "a unit on its end only",
      { low: { value: 6 }, high: { value: 9, unit: "months" } },
      "Started between 6 months old and 9 months old",
    ],
    [
      "a unit on its start only",
      { low: inUnit(6, TIMING_PERIOD_UNIT.MONTH), high: { value: 9 } },
      "Started between 6 months old and 9 months old",
    ],
    ["a start only", { low: inYears(40) }, "Started at age 40 or later"],
    ["an end only", { high: inYears(50) }, "Started at age 50 or earlier"],
    ["no value on either end", { low: { unit: "years" } }, ""],
  ])(
    "says when a condition started by a range of ages with %s",
    (_case, onsetRange, onset) => {
      expect(describeOnset({ onsetRange })).toBe(onset);
    },
  );

  it.each<[string, FamilyMemberHistoryCondition["onsetPeriod"], string]>([
    [
      "both ends",
      { start: "2011-03", end: "2012-06-05" },
      "Started between March 2011 and June 5, 2012",
    ],
    ["both ends the same", { start: "2011", end: "2011" }, "Started 2011"],
    ["a start only", { start: "2011-03" }, "Started March 2011"],
    ["an end only", { end: "2012" }, "Started by 2012"],
  ])(
    "says when a condition started by a period with %s",
    (_case, onsetPeriod, onset) => {
      expect(describeOnset({ onsetPeriod })).toBe(onset);
    },
  );

  it.each([
    ["America/Chicago", "September 14, 2026"],
    ["Asia/Kolkata", "September 15, 2026"],
    ["Pacific/Auckland", "September 15, 2026"],
    ["Pacific/Kiritimati", "September 15, 2026"],
    ["Pacific/Pago_Pago", "September 14, 2026"],
  ])(
    "shows a moment on the patient's own calendar in %s, and a date with no time as written",
    (timeZone, day) => {
      showDatesInTimeZone(timeZone);
      const moment = "2026-09-15T03:30:00Z";

      expect(summarize({ date: moment }).date).toBe(day);
      expect(describeOnset({ onsetPeriod: { start: moment } })).toBe(
        `Started ${day}`,
      );
      expect(summarize({ date: "2026-09-14" }).date).toBe("September 14, 2026");
      expect(summarize({ deceasedDate: "2019-05-01" }).relative?.deceased).toBe(
        "May 1, 2019",
      );
    },
  );

  it.each(["as a teenager", "45", "2011-03"])(
    "keeps the clinic's own words for when a condition started: %s",
    (onsetString) => {
      expect(describeOnset({ onsetString })).toBe(`Started: ${onsetString}`);
    },
  );

  it("gives each condition its outcome, whether it contributed to the relative's death, and its notes", () => {
    showDatesInChicago();

    expect(
      summarizeCondition({
        onsetAge: inYears(52),
        outcome: { text: "Kidney failure" },
        contributedToDeath: true,
        note: [{ text: "Treated with insulin.", authorString: "Nurse Ana" }],
      }),
    ).toEqual({
      description: "",
      details:
        "Started at age 52 · Outcome: Kidney failure · Contributed to their death",
      name: "Type 2 diabetes",
      notes: [{ author: "Nurse Ana", date: "", text: "Treated with insulin." }],
      onset: "Started at age 52",
    });
  });

  it("says nothing about a death that a condition did not contribute to, or about an outcome with no name", () => {
    expect(
      summarizeCondition({
        contributedToDeath: false,
        outcome: codeFrom(CODE_SYSTEM.SNOMED_CLINICAL_TERMS, "419099009"),
      })?.details,
    ).toBe("");
  });

  it.each<[string, Partial<FamilyMemberHistory>, string]>([
    ["an age", { deceasedAge: inYears(71) }, "At age 71"],
    [
      "an age that is a limit",
      {
        deceasedAge: {
          ...inYears(50),
          comparator: QUANTITY_COMPARATOR.LESS_THAN,
        },
      },
      "Before age 50",
    ],
    [
      "a range of ages",
      { deceasedRange: { low: inYears(70), high: inYears(75) } },
      "Between age 70 and age 75",
    ],
    ["a year", { deceasedDate: "2019" }, "2019"],
    ["text", { deceasedString: "In her seventies" }, "In her seventies"],
    ["yes", { deceasedBoolean: true }, "Yes"],
    ["no", { deceasedBoolean: false }, ""],
    ["nothing", {}, ""],
  ])("reads a relative's death recorded as %s", (_case, death, deceased) => {
    expect(summarize(death).relative?.deceased).toBe(deceased);
  });

  it("shows none of the relative's age, birth or sex", () => {
    const shown = JSON.stringify(
      summarize({
        sex: { text: "Female" },
        ageAge: inYears(83),
        estimatedAge: true,
      }),
    );

    expect(shown).not.toContain("83");
    expect(shown).not.toContain("Female");
    expect(JSON.stringify(summarize({ bornDate: "1943-02-01" }))).not.toContain(
      "1943",
    );
  });
});
