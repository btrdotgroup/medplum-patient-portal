import type { FC } from "react";

import type { DemoPatient } from "../../types";
import DemoPatientPicker from "./demo-patient-picker";
import { Section, SectionHead } from "./landing-parts";
import PageTour from "./page-tour";

export const PageTourSection: FC = () => (
  <Section identifier="inside">
    <SectionHead
      identifier="inside"
      heading="What you find inside"
      subheading="Eight pages, one record. Pick one, or watch the tour."
    />
    <PageTour />
  </Section>
);

export const DemoPatientSection: FC<{ demoPatients: DemoPatient[] }> = ({
  demoPatients,
}) => (
  <Section identifier="demo" isGray data-testid="demo-patients">
    <SectionHead
      identifier="demo"
      heading="Try a demo patient"
      subheading="Pick a journey. Every record is synthetic."
    />
    <DemoPatientPicker demoPatients={demoPatients} />
  </Section>
);
