import type { MedplumClient } from "@medplum/core";
import { MedplumProvider } from "@medplum/react-hooks";
import { BaseProvider, LightTheme } from "baseui";
import type { FC, PropsWithChildren } from "react";
import { Client as Styletron } from "styletron-engine-monolithic";
import { Provider as StyletronProvider } from "styletron-react";

interface TestProvidersProperties {
  medplum: MedplumClient;
}

const styletronEngine = new Styletron();

export const TestProviders: FC<PropsWithChildren<TestProvidersProperties>> = ({
  children,
  medplum,
}) => {
  return (
    <StyletronProvider value={styletronEngine}>
      <BaseProvider theme={LightTheme}>
        <MedplumProvider medplum={medplum}>{children}</MedplumProvider>
      </BaseProvider>
    </StyletronProvider>
  );
};
