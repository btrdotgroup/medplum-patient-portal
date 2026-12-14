import type { FC } from "react";

import type { DemoPatient } from "../../types";
import { readInitials } from "./landing-content";
import { landingTheme } from "./landing-theme";
import useMotionAllowed from "./motion-allowed.hook";
import findSourceShade from "./source-shade";

const { colors, typography } = landingTheme;
const FONT_FAMILY = typography.landingBody.fontFamily;
const LINK_LENGTH = 80;
const VIEW_BOX_WITH_SOURCE_NAMES = "-40 -12 280 172";
const VIEW_BOX_WITHOUT_SOURCE_NAMES = "0 0 200 140";

interface Place {
  x: number;
  y: number;
}

const placeSource = (index: number, sourceCount: number): Place => {
  if (sourceCount === 1) {
    return { x: 100, y: 26 };
  }
  const angle = (-90 + (360 / sourceCount) * index) * (Math.PI / 180);
  return { x: 100 + Math.cos(angle) * 74, y: 70 + Math.sin(angle) * 50 };
};

interface DemoPatientNetworkProperties {
  patient: DemoPatient;
  hasSourceNames: boolean;
}

const DemoPatientNetwork: FC<DemoPatientNetworkProperties> = ({
  hasSourceNames,
  patient,
}) => {
  const isMotionAllowed = useMotionAllowed();
  const places = patient.sources.map((_, index) =>
    placeSource(index, patient.sources.length),
  );
  return (
    <svg
      width="100%"
      viewBox={
        hasSourceNames
          ? VIEW_BOX_WITH_SOURCE_NAMES
          : VIEW_BOX_WITHOUT_SOURCE_NAMES
      }
      aria-hidden="true"
    >
      {places.map((place, index) => (
        <line
          key={patient.sources[index]}
          x1="100"
          y1="70"
          x2={place.x}
          y2={place.y}
          strokeWidth="2.5"
          opacity="0.6"
          stroke={findSourceShade(patient.sources[index])}
          strokeDasharray={isMotionAllowed ? LINK_LENGTH : undefined}
          strokeDashoffset={isMotionAllowed ? LINK_LENGTH : undefined}
        >
          {isMotionAllowed && (
            <animate
              attributeName="stroke-dashoffset"
              from={LINK_LENGTH}
              to="0"
              dur="0.7s"
              begin={`${index * 0.12}s`}
              fill="freeze"
            />
          )}
        </line>
      ))}
      {places.map((place, index) => (
        <g
          key={`node-${patient.sources[index]}`}
          opacity={isMotionAllowed ? 0 : 1}
        >
          {isMotionAllowed && (
            <animate
              attributeName="opacity"
              from="0"
              to="1"
              dur="0.4s"
              begin={`${0.2 + index * 0.12}s`}
              fill="freeze"
            />
          )}
          <circle
            cx={place.x}
            cy={place.y}
            r="9"
            fill={findSourceShade(patient.sources[index])}
            stroke={colors.contentPrimary}
            strokeWidth="1.5"
          />
          {hasSourceNames && (
            <text
              x={place.x}
              y={place.y < 60 ? place.y - 15 : place.y + 23}
              textAnchor="middle"
              fontFamily={FONT_FAMILY}
              fontSize="10.5"
              fontWeight="600"
              fill={colors.contentPrimary}
              data-testid="demo-patient-network-source"
            >
              {patient.sources[index]}
            </text>
          )}
        </g>
      ))}
      <circle
        cx="100"
        cy="70"
        r="22"
        fill={colors.backgroundPrimary}
        stroke={colors.contentPrimary}
        strokeWidth="2"
      />
      <text
        x="100"
        y="75"
        textAnchor="middle"
        fontFamily={FONT_FAMILY}
        fontSize="14"
        fontWeight="700"
        fill={colors.contentPrimary}
        data-testid="demo-patient-initials"
      >
        {readInitials(patient.name)}
      </text>
    </svg>
  );
};

export default DemoPatientNetwork;
