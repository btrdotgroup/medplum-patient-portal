import type { FC } from "react";

import type { DemoPatient } from "../../types";
import DemoPatientPicker from "./demo-patient-picker";
import {
  PageWidth,
  Section,
  SectionHead,
  SectionHeading,
  SectionSubheading,
} from "./landing-styles";
import PageTour from "./page-tour";
import Reveal from "./reveal";

export const PageTourSection: FC = () => (
  <Section id="inside" aria-labelledby="inside-heading">
    <PageWidth>
      <Reveal>
        <SectionHead>
          <SectionHeading id="inside-heading">
            What you find inside
          </SectionHeading>
          <SectionSubheading>
            Eight pages, one record. Pick one, or watch the tour.
          </SectionSubheading>
        </SectionHead>
      </Reveal>
      <Reveal>
        <PageTour />
      </Reveal>
    </PageWidth>
  </Section>
);

export const DemoPatientSection: FC<{ demoPatients: DemoPatient[] }> = ({
  demoPatients,
}) => (
  <Section
    id="demo"
    $isGray
    aria-labelledby="demo-heading"
    data-testid="demo-patients"
  >
    <PageWidth>
      <Reveal>
        <SectionHead>
          <SectionHeading id="demo-heading">Try a demo patient</SectionHeading>
          <SectionSubheading>
            Pick a journey. Every record is synthetic.
          </SectionSubheading>
        </SectionHead>
      </Reveal>
      <Reveal>
        <DemoPatientPicker demoPatients={demoPatients} />
      </Reveal>
    </PageWidth>
  </Section>
);
