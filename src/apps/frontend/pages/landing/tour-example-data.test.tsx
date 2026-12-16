import { formatDate, isResource } from "@medplum/core";
import type {
  AllergyIntolerance,
  Appointment,
  Bundle,
  CarePlan,
  Condition,
  DiagnosticReport,
  Immunization,
  MedicationRequest,
  Observation,
  Patient,
  Procedure,
  Resource,
} from "@medplum/fhirtypes";
import { MockClient } from "@medplum/mock";
import { render, screen } from "@testing-library/react";
import type { FC } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";

import theoWalsh from "../../../../../data/example/dependents/theo-walsh.json";
import eleanorWalsh from "../../../../../data/example/eleanor-walsh.json";
import constant from "../../constants";
import { DATE_FORMAT } from "../../constants/date-format";
import {
  APPOINTMENT_STATUS,
  CARE_PLAN_STATUS,
  OBSERVATION_CATEGORY,
  RESOURCE_TYPE,
} from "../../constants/fhir";
import { TestProviders } from "../../test-providers";
import { humanizeCode } from "../../utilities";
import type { TourDrawingProperties } from "./drawing-parts";
import { CarePlansDrawing, PeopleAndAccessDrawing } from "./tour-care-pages";
import { AppointmentsDrawing, HomeDrawing } from "./tour-first-pages";
import {
  HealthRecordsDrawing,
  MedicationsDrawing,
  TestResultsDrawing,
} from "./tour-later-pages";

const eleanorBundle = eleanorWalsh as Bundle;

const listResources = <Type extends Resource>(
  bundle: Bundle,
  resourceType: Type["resourceType"],
) =>
  (bundle.entry ?? [])
    .map(({ resource }) => resource)
    .filter((resource) => isResource<Type>(resource, resourceType));

const readDay = (date: string | undefined) => (date ?? "").slice(0, 10);

const formatDay = (date: string | undefined) =>
  formatDate(readDay(date), constant.LOCALE, DATE_FORMAT.SHORT_DAY);

const readExampleDataDay = () => {
  const [year, month, day] = readDay(eleanorBundle.timestamp)
    .split("-")
    .map(Number);
  return new Date(year, month - 1, day);
};

const renderOnExampleDataDay = (PageDrawing: FC<TourDrawingProperties>) =>
  render(
    <MemoryRouter>
      <TestProviders medplum={new MockClient()}>
        <PageDrawing today={readExampleDataDay()} />
      </TestProviders>
    </MemoryRouter>,
  ).container;

const readRows = () =>
  screen.getAllByTestId("tour-row").map((row) => row.textContent ?? "");

const listHealthRecords = () => [
  ...listResources<Condition>(eleanorBundle, RESOURCE_TYPE.CONDITION).map(
    ({ code, recordedDate }) => ({
      name: code?.text,
      detail: `Condition · ${formatDay(recordedDate)}`,
    }),
  ),
  ...listResources<AllergyIntolerance>(
    eleanorBundle,
    RESOURCE_TYPE.ALLERGY_INTOLERANCE,
  ).map(({ code, recordedDate }) => ({
    name: code?.text,
    detail: `Allergy · ${formatDay(recordedDate)}`,
  })),
  ...listResources<Procedure>(eleanorBundle, RESOURCE_TYPE.PROCEDURE).map(
    ({ code, performedDateTime }) => ({
      name: code?.text,
      detail: `Procedure · ${formatDay(performedDateTime)}`,
    }),
  ),
  ...listResources<Immunization>(eleanorBundle, RESOURCE_TYPE.IMMUNIZATION).map(
    ({ occurrenceDateTime, vaccineCode }) => ({
      name: vaccineCode.text,
      detail: `Immunization · ${formatDay(occurrenceDateTime)}`,
    }),
  ),
  ...listResources<Observation>(eleanorBundle, RESOURCE_TYPE.OBSERVATION)
    .filter(({ category }) =>
      category?.some(({ coding }) =>
        coding?.some(({ code }) => code === OBSERVATION_CATEGORY.VITAL_SIGNS),
      ),
    )
    .map(({ code, effectiveDateTime }) => ({
      name: code.text,
      detail: `Measurement · ${formatDay(effectiveDateTime)}`,
    })),
];

describe("The tour, opened on the example data's own day", () => {
  it("gives that day as Home's Last received", () => {
    renderOnExampleDataDay(HomeDrawing);

    expect(screen.getByTestId("tour-home-last-received")).toHaveTextContent(
      `Last received${formatDay(eleanorBundle.timestamp)}`,
    );
  });

  it("dates each past visit as Eleanor's appointment is dated", () => {
    renderOnExampleDataDay(AppointmentsDrawing);

    const visits = listResources<Appointment>(
      eleanorBundle,
      RESOURCE_TYPE.APPOINTMENT,
    ).filter(({ status }) => status === APPOINTMENT_STATUS.FULFILLED);
    const rows = readRows();
    expect(rows).toHaveLength(visits.length);
    visits.forEach(({ description, start }) =>
      expect(rows).toContainEqual(
        expect.stringContaining(`${description}${formatDay(start)}`),
      ),
    );
  });

  it("dates each prescription as Eleanor's is dated", () => {
    const drawing = renderOnExampleDataDay(MedicationsDrawing);

    listResources<MedicationRequest>(
      eleanorBundle,
      RESOURCE_TYPE.MEDICATION_REQUEST,
    ).forEach(({ authoredOn, dosageInstruction, requester }) =>
      expect(drawing).toHaveTextContent(
        `${dosageInstruction?.[0].text}${requester?.display} · prescribed ${formatDay(authoredOn)}`,
      ),
    );
  });

  it("dates each test result as Eleanor's report is dated", () => {
    const drawing = renderOnExampleDataDay(TestResultsDrawing);

    listResources<DiagnosticReport>(
      eleanorBundle,
      RESOURCE_TYPE.DIAGNOSTIC_REPORT,
    ).forEach(({ effectiveDateTime, performer }) =>
      expect(drawing).toHaveTextContent(
        `${formatDay(effectiveDateTime)}${performer?.[0].display}`,
      ),
    );
  });

  it("dates each health record as Eleanor's is dated", () => {
    renderOnExampleDataDay(HealthRecordsDrawing);

    const records = listHealthRecords();
    const rows = readRows();
    expect(rows).toHaveLength(records.length);
    records.forEach(({ detail, name }) =>
      expect(rows.find((row) => row.startsWith(`${name}`))).toContain(detail),
    );
  });

  it("dates each care plan as Eleanor's is dated", () => {
    const drawing = renderOnExampleDataDay(CarePlansDrawing);

    listResources<CarePlan>(eleanorBundle, RESOURCE_TYPE.CARE_PLAN).forEach(
      ({ period, status, title }) => {
        const since = status === CARE_PLAN_STATUS.ACTIVE ? "Since " : "";
        expect(drawing).toHaveTextContent(
          `${title}${humanizeCode(status)}${since}${formatDay(period?.start)}`,
        );
      },
    );
  });

  it("ends Theo's access on the eighteenth birthday his record gives him", () => {
    const drawing = renderOnExampleDataDay(PeopleAndAccessDrawing);

    const [theo] = listResources<Patient>(
      theoWalsh as Bundle,
      RESOURCE_TYPE.PATIENT,
    );
    const [birthYear, ...birthMonthAndDay] = readDay(theo.birthDate).split("-");
    const eighteenthBirthday = [Number(birthYear) + 18, ...birthMonthAndDay];
    expect(drawing).toHaveTextContent(
      `ends ${formatDay(eighteenthBirthday.join("-"))}`,
    );
  });
});
