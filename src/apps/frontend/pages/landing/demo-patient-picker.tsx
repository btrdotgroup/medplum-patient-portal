import { styled } from "baseui";
import { useState, type FC } from "react";

import type { DemoPatient } from "../../types";
import DemoPatientPanel from "./demo-patient-panel";
import DemoPatientTab from "./demo-patient-tab";
import { media, size } from "./landing-theme";
import useTabListKeyboard from "./tab-list-keyboard.hook";

const Picker = styled("div", {
  display: "grid",
  gridTemplateColumns: `minmax(0, ${size.pickerListWidth}) minmax(0, 1fr)`,
  gap: "24px",
  alignItems: "stretch",
  [media.wide]: { gridTemplateColumns: "minmax(0, 1fr)" },
});

const PatientTabs = styled("div", {
  display: "grid",
  gap: "4px",
  alignContent: "start",
  [media.wide]: {
    display: "flex",
    overflowX: "auto",
    paddingTop: "2px",
    paddingRight: "2px",
    paddingBottom: "8px",
    paddingLeft: "2px",
    scrollbarWidth: "thin",
  },
});

const DemoPatientPicker: FC<{ demoPatients: DemoPatient[] }> = ({
  demoPatients,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const { moveByKey, referTab } = useTabListKeyboard(
    demoPatients.length,
    activeIndex,
    setActiveIndex,
  );
  const isPasswordShared =
    demoPatients.length > 1 &&
    new Set(demoPatients.map((patient) => patient.password)).size === 1;
  return (
    <Picker>
      <PatientTabs
        role="tablist"
        aria-label="Demo patients"
        aria-orientation="vertical"
        onKeyDown={moveByKey}
      >
        {demoPatients.map((patient, index) => (
          <DemoPatientTab
            key={patient.email}
            patient={patient}
            index={index}
            isActive={index === activeIndex}
            onChoose={() => setActiveIndex(index)}
            referTab={referTab(index)}
          />
        ))}
      </PatientTabs>
      <DemoPatientPanel
        key={demoPatients[activeIndex].email}
        patient={demoPatients[activeIndex]}
        index={activeIndex}
        isPasswordShared={isPasswordShared}
      />
    </Picker>
  );
};

export default DemoPatientPicker;
