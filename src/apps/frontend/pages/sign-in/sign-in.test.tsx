import { HomerSimpson, MockClient } from "@medplum/mock";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import constant from "../../constants";
import { RESOURCE_TYPE } from "../../constants/fhir";
import routes from "../../constants/routes";
import { AuthenticationProvider } from "../../providers";
import { ApplicationRoutes } from "../../routes";
import { routeObjects } from "../../routes/route-objects";
import { TestProviders } from "../../test-providers";
import { answerSignIn, GOALS_PATH, readAddress } from "../../test-sign-in";
import type { DemoPatient } from "../../types";
import findSourceShade from "../landing/source-shade";

const SHARED_PASSWORD = "synthetic-password";

const DEMO_PATIENTS: DemoPatient[] = [
  {
    name: "Eleanor Walsh",
    journey: "Three clinics · one active plan",
    record: "Eczema care, a care review to come, records of every kind.",
    sources: ["Oak Dermatology", "Harbor Laboratory"],
    email: "eleanor.walsh@example.com",
    password: SHARED_PASSWORD,
  },
  {
    name: "Liam Carter",
    journey: "Seen once",
    record: "One urgent care visit, for strep throat.",
    sources: ["Cedar Urgent Care"],
    email: "liam.carter@example.com",
    password: SHARED_PASSWORD,
  },
];

const mockedConfiguration = vi.hoisted(() => ({
  medplumServerAddress: "http://localhost:8103/",
  medplumProjectIdentifier: "test-project",
  isSignUpEnabled: true,
  demoPatients: [] as DemoPatient[],
}));

vi.mock("../../configuration", () => ({ configuration: mockedConfiguration }));

const renderSignIn = async (
  medplum = new MockClient({ profile: null }),
  path: string = routes.SIGN_IN,
) => {
  const router = createMemoryRouter(routeObjects, { initialEntries: [path] });
  render(
    <TestProviders medplum={medplum}>
      <AuthenticationProvider>
        <ApplicationRoutes router={router} />
      </AuthenticationProvider>
    </TestProviders>,
  );
  await screen.findByTestId("sign-in");
  return router;
};

const holdSignIn = (medplum: MockClient) =>
  vi.spyOn(medplum, "startLogin").mockReturnValue(new Promise(() => {}));

const readDemoPatientRows = () => screen.getAllByTestId("demo-patient-sign-in");

describe("Sign in", () => {
  beforeEach(() => {
    mockedConfiguration.demoPatients = DEMO_PATIENTS;
  });

  it("goes back to the first page from the Back link", async () => {
    const user = userEvent.setup();
    const router = await renderSignIn();
    const backLink = screen.getByTestId("sign-in-back");

    expect(backLink).toHaveAccessibleName("Back to the first page");
    await user.click(backLink);

    expect(router.state.location.pathname).toBe(routes.HOME);
  });

  it("names the portal as the other pages do, inside the page's main landmark", async () => {
    await renderSignIn();

    const main = screen.getByTestId("sign-in-main");
    const heading = screen.getByTestId("sign-in-heading");
    expect(main.tagName).toBe("MAIN");
    expect(heading.tagName).toBe("H1");
    expect(heading).toHaveTextContent("Sign in to Patient portal");
    expect(main).toContainElement(heading);
    expect(screen.getByTestId("sign-in-brand")).toHaveTextContent(
      "Patient portal",
    );
  });

  it("labels the panel beside the form and keeps its drawing from screen readers", async () => {
    await renderSignIn();

    const panel = screen.getByTestId("sign-in-clinics-panel");
    const panelHeading = screen.getByTestId("sign-in-clinics-heading");
    expect(panel.tagName).toBe("ASIDE");
    expect(panelHeading.tagName).toBe("H2");
    expect(panel).toHaveAttribute("aria-labelledby", panelHeading.id);
    expect(panelHeading).toHaveTextContent(
      "Every clinic you have visited, in one account",
    );
    expect(panel).toHaveTextContent(
      "The patients and records in this demo are synthetic.",
    );
    expect(screen.getByTestId("sign-in-illustration")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("shades the drawing's clinics in the first page's order, darkest first", async () => {
    await renderSignIn();
    const clinics = [
      { initials: "OD", name: "Oak Dermatology" },
      { initials: "HL", name: "Harbor Laboratory" },
      { initials: "PF", name: "Pine Family Clinic" },
      { initials: "MD", name: "Maple Dental" },
    ];
    const readLightness = (color: string) =>
      [1, 3, 5].reduce(
        (sum, start) => sum + parseInt(color.slice(start, start + 2), 16),
        0,
      );
    const readDrawingFill = (initials: string) =>
      screen
        .getAllByTestId(`illustration-source-badge-${initials}`)[0]
        .getAttribute("fill") ?? "";
    const isDarkestFirst = (colors: string[]) =>
      colors.every(
        (color, index) =>
          index === 0 ||
          readLightness(colors[index - 1]) < readLightness(color),
      );

    expect(
      isDarkestFirst(clinics.map(({ name }) => findSourceShade(name))),
    ).toBe(true);
    expect(
      isDarkestFirst(clinics.map(({ initials }) => readDrawingFill(initials))),
    ).toBe(true);
  });

  it("hides the panel on narrow screens", async () => {
    await renderSignIn();

    expect(
      getComputedStyle(screen.getByTestId("sign-in-clinics-panel")).display,
    ).toBe("none");
  });

  it("calls the page no prototype while the demo setting is on", async () => {
    await renderSignIn();

    expect(screen.queryByRole("banner")).not.toBeInTheDocument();
    expect(screen.getByTestId("sign-in-main")).not.toHaveTextContent(
      /prototype/i,
    );
  });

  it("shows no demo patients without demo patients, and calls the drawing's names examples", async () => {
    mockedConfiguration.demoPatients = [];
    await renderSignIn();

    expect(
      screen.queryByTestId("sign-in-demo-patients"),
    ).not.toBeInTheDocument();
    const panel = screen.getByTestId("sign-in-clinics-panel");
    expect(panel).not.toHaveTextContent("synthetic");
    expect(panel).toHaveTextContent(
      "The people and clinics shown are examples.",
    );
  });

  it("lists every demo patient with their email under a labeled heading", async () => {
    await renderSignIn();

    const section = screen.getByTestId("sign-in-demo-patients");
    const heading = screen.getByTestId("sign-in-demo-patients-heading");
    expect(section.tagName).toBe("SECTION");
    expect(heading.tagName).toBe("H2");
    expect(section).toHaveAttribute("aria-labelledby", heading.id);
    expect(heading).toHaveTextContent("Or sign in as a demo patient");
    const rows = readDemoPatientRows();
    expect(rows).toHaveLength(DEMO_PATIENTS.length);
    DEMO_PATIENTS.forEach((patient, index) => {
      expect(rows[index]).toHaveAccessibleName(
        `Sign in as ${patient.name} ${patient.email}`,
      );
    });
  });

  it("signs in as the demo patient the visitor chooses, and opens their Home", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = vi
      .spyOn(medplum, "startLogin")
      .mockResolvedValue({ login: "synthetic-login", code: "synthetic-code" });
    vi.spyOn(medplum, "processCode").mockImplementation(async () => {
      medplum.mock.setProfile(HomerSimpson);
      return HomerSimpson;
    });
    const router = await renderSignIn(medplum);

    await user.click(readDemoPatientRows()[1]);

    await waitFor(() =>
      expect(startLogin).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "liam.carter@example.com",
          password: SHARED_PASSWORD,
          projectId: "test-project",
          resourceType: RESOURCE_TYPE.PATIENT,
        }),
      ),
    );
    expect(await screen.findByTestId("home-greeting")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(routes.HOME);
  });

  it("opens the page the visitor had opened, not Home, once they choose a demo patient", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    answerSignIn(medplum);
    const router = await renderSignIn(medplum, GOALS_PATH);
    expect(router.state.location.pathname).toBe(routes.SIGN_IN);

    await user.click(readDemoPatientRows()[1]);

    expect(await screen.findByTestId("care-plans")).toBeInTheDocument();
    expect(readAddress(router)).toBe(GOALS_PATH);
  });

  it("marks only the chosen demo patient busy, holds every row, and keeps focus on the chosen one", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    holdSignIn(medplum);
    await renderSignIn(medplum);
    const [eleanorRow, liamRow] = readDemoPatientRows();

    await user.click(eleanorRow);

    await waitFor(() =>
      expect(eleanorRow).toHaveAttribute("aria-busy", "true"),
    );
    expect(liamRow).toHaveAttribute("aria-busy", "false");
    readDemoPatientRows().forEach((row) => {
      expect(row).toHaveAttribute("aria-disabled", "true");
      expect(row).toBeEnabled();
    });
    expect(
      within(eleanorRow).getByTestId("demo-patient-sign-in-spinner"),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("demo-patient-sign-in-spinner")).toHaveLength(
      1,
    );
    expect(eleanorRow).toHaveFocus();
  });

  it("starts no second sign-in from another demo patient or from the form while one runs", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    const startLogin = holdSignIn(medplum);
    await renderSignIn(medplum);
    await user.type(screen.getByTestId("email"), "patient@example.com");
    await user.type(screen.getByTestId("password"), "password");
    const [eleanorRow, liamRow] = readDemoPatientRows();

    await user.click(eleanorRow);
    await waitFor(() =>
      expect(eleanorRow).toHaveAttribute("aria-busy", "true"),
    );
    await user.click(liamRow);
    await user.click(screen.getByTestId("sign-in"));

    expect(startLogin).toHaveBeenCalledTimes(1);
    expect(startLogin).toHaveBeenCalledWith(
      expect.objectContaining({ email: "eleanor.walsh@example.com" }),
    );
    expect(eleanorRow).toHaveAttribute("aria-busy", "true");
    expect(liamRow).toHaveAttribute("aria-busy", "false");
  });

  it("shows the form busy and its fields disabled while a demo patient signs in", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    holdSignIn(medplum);
    await renderSignIn(medplum);

    await user.click(readDemoPatientRows()[0]);

    await waitFor(() =>
      expect(screen.getByTestId("sign-in")).toHaveAttribute(
        "aria-busy",
        "true",
      ),
    );
    expect(screen.getByTestId("email")).toBeDisabled();
    expect(screen.getByTestId("password")).toBeDisabled();
  });

  it("shows the form's button loading and holds the demo patients while the form signs in", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    holdSignIn(medplum);
    await renderSignIn(medplum);

    await user.type(screen.getByTestId("email"), "patient@example.com");
    await user.type(screen.getByTestId("password"), "password");
    await user.click(screen.getByTestId("sign-in"));

    await waitFor(() =>
      expect(screen.getByTestId("sign-in")).toHaveAttribute(
        "aria-busy",
        "true",
      ),
    );
    readDemoPatientRows().forEach((row) => {
      expect(row).toHaveAttribute("aria-disabled", "true");
      expect(row).toHaveAttribute("aria-busy", "false");
    });
  });

  it("names the patient and Medplum's reason when a demo sign-in fails, and keeps focus on the row", async () => {
    const user = userEvent.setup();
    mockedConfiguration.demoPatients = [
      { ...DEMO_PATIENTS[0], password: "wrong-password" },
    ];
    await renderSignIn();
    const [eleanorRow] = readDemoPatientRows();

    await user.click(eleanorRow);

    const signInError = await screen.findByTestId("demo-patient-sign-in-error");
    expect(signInError).toHaveAttribute("role", "alert");
    expect(signInError).toHaveTextContent(
      "Could not sign in as Eleanor Walsh. Invalid password",
    );
    expect(eleanorRow).toHaveFocus();
    expect(eleanorRow).toHaveAttribute("aria-disabled", "false");
    expect(eleanorRow).toHaveAttribute("aria-busy", "false");
  });

  it("shows one sign-in error at a time: the form's checks clear a failed demo sign-in", async () => {
    const user = userEvent.setup();
    mockedConfiguration.demoPatients = [
      { ...DEMO_PATIENTS[0], password: "wrong-password" },
    ];
    await renderSignIn();

    await user.click(readDemoPatientRows()[0]);
    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeInTheDocument();
    await user.click(screen.getByTestId("sign-in"));

    expect(await screen.findByTestId("email-error")).toHaveTextContent(
      constant.EMAIL_VALIDATION_ERROR,
    );
    expect(
      screen.queryByTestId("demo-patient-sign-in-error"),
    ).not.toBeInTheDocument();
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it("shows one sign-in error at a time: choosing a demo patient clears the form's errors", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    holdSignIn(medplum);
    await renderSignIn(medplum);

    await user.click(screen.getByTestId("sign-in"));
    expect(await screen.findByTestId("email-error")).toBeInTheDocument();
    await user.click(readDemoPatientRows()[0]);

    await waitFor(() =>
      expect(screen.queryByTestId("email-error")).not.toBeInTheDocument(),
    );
    expect(screen.queryByTestId("password-error")).not.toBeInTheDocument();
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });

  it("shows one sign-in error at a time: a failed form sign-in gives way to a failed demo sign-in", async () => {
    const user = userEvent.setup();
    mockedConfiguration.demoPatients = [
      { ...DEMO_PATIENTS[0], password: "wrong-password" },
    ];
    await renderSignIn();

    await user.type(screen.getByTestId("email"), "patient@example.com");
    await user.type(screen.getByTestId("password"), "wrong-password");
    await user.click(screen.getByTestId("sign-in"));
    expect(await screen.findByTestId("sign-in-error")).toBeInTheDocument();
    await user.click(readDemoPatientRows()[0]);

    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("sign-in-error")).not.toBeInTheDocument();
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("keeps a failed demo patient's row idle while the form signs in", async () => {
    const user = userEvent.setup();
    const medplum = new MockClient({ profile: null });
    mockedConfiguration.demoPatients = [
      { ...DEMO_PATIENTS[0], password: "wrong-password" },
      DEMO_PATIENTS[1],
    ];
    await renderSignIn(medplum);
    await user.click(readDemoPatientRows()[0]);
    expect(
      await screen.findByTestId("demo-patient-sign-in-error"),
    ).toBeInTheDocument();
    holdSignIn(medplum);

    await user.type(screen.getByTestId("email"), "patient@example.com");
    await user.type(screen.getByTestId("password"), "password");
    await user.click(screen.getByTestId("sign-in"));

    await waitFor(() =>
      expect(screen.getByTestId("sign-in")).toHaveAttribute(
        "aria-busy",
        "true",
      ),
    );
    readDemoPatientRows().forEach((row) => {
      expect(row).toHaveAttribute("aria-busy", "false");
    });
    expect(
      screen.queryByTestId("demo-patient-sign-in-spinner"),
    ).not.toBeInTheDocument();
  });
});
