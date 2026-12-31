import { Block } from "baseui/block";
import { ParagraphSmall } from "baseui/typography";
import type { FC } from "react";

import { RecordFilterControls, RecordListTabs } from "../../components";
import { useHeadingFocus, useRecordOwner } from "../../hooks";
import AppointmentDialog from "./appointment-dialog";
import AppointmentList from "./appointment-list";
import AppointmentsTitle from "./appointments-title";
import useAppointments from "./appointments.hook";

const Appointments: FC = () => {
  const headingReference = useHeadingFocus();
  const { fullName, recordOwner } = useRecordOwner();
  const {
    activeTabKey,
    closeVisit,
    openTab,
    openVisit,
    openedVisit,
    recordFilterChoices,
    recordSourceRequest,
    tabs,
  } = useAppointments();

  return (
    <Block data-testid="appointments">
      <ParagraphSmall
        marginTop="0"
        marginBottom="scale800"
        color="contentSecondary"
        data-testid="appointments-record-owner"
      >
        {recordOwner}
      </ParagraphSmall>
      <AppointmentsTitle headingReference={headingReference} />
      <RecordListTabs
        activeTabKey={activeTabKey}
        errorLabel="Appointments error"
        errorTestIdentifier="appointments-error"
        filterControls={<RecordFilterControls {...recordFilterChoices} />}
        headingReference={headingReference}
        onTabChange={openTab}
        otherRequests={[recordSourceRequest]}
        tabs={tabs}
      >
        {(tab) => <AppointmentList tab={tab} onViewVisit={openVisit} />}
      </RecordListTabs>
      <AppointmentDialog
        appointment={openedVisit}
        patientName={fullName}
        onClose={closeVisit}
      />
    </Block>
  );
};

export default Appointments;
