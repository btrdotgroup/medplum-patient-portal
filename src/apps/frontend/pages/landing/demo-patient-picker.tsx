import { ORIENTATION, Tab, Tabs } from "baseui/tabs-motion";
import { useState, type FC } from "react";

import type { DemoPatient } from "../../types";
import DemoPatientPanel from "./demo-patient-panel";
import DemoPatientTab from "./demo-patient-tab";
import useTabListEnds from "./tab-list-keyboard.hook";
import useWideLayout from "./wide-layout.hook";

const PICKER_IDENTIFIER = "demo-patient";

const DemoPatientPicker: FC<{ demoPatients: DemoPatient[] }> = ({
  demoPatients,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const isWideLayout = useWideLayout("large");
  const { jumpToEnd } = useTabListEnds(
    PICKER_IDENTIFIER,
    demoPatients.length,
    setActiveIndex,
  );
  const isPasswordShared =
    demoPatients.length > 1 &&
    new Set(demoPatients.map((patient) => patient.password)).size === 1;
  return (
    <Tabs
      uid={PICKER_IDENTIFIER}
      activeKey={String(activeIndex)}
      onChange={({ activeKey }) => setActiveIndex(Number(activeKey))}
      orientation={isWideLayout ? ORIENTATION.vertical : ORIENTATION.horizontal}
      activateOnFocus
      overrides={{
        TabList: {
          props: { "aria-label": "Demo patients", onKeyDown: jumpToEnd },
        },
      }}
    >
      {demoPatients.map((patient, index) => (
        <Tab
          key={String(index)}
          title={
            <DemoPatientTab patient={patient} isWideLayout={isWideLayout} />
          }
        >
          <DemoPatientPanel
            key={patient.email}
            patient={patient}
            isPasswordShared={isPasswordShared}
          />
        </Tab>
      ))}
    </Tabs>
  );
};

export default DemoPatientPicker;
