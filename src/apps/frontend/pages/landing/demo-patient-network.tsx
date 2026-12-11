import { styled } from "baseui";
import type { FC } from "react";

import type { DemoPatient } from "../../types";
import { readInitials } from "./landing-content";
import { DRAW_SMALL, POP } from "./landing-motion";
import { color, media, motion, shade, size, text } from "./landing-theme";
import findShadeIndex from "./source-shade";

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

const Network = styled("svg", {
  display: "block",
  width: "100%",
  maxWidth: size.networkWidth,
  height: "auto",
  marginTop: 0,
  marginBottom: 0,
  marginLeft: "auto",
  marginRight: "auto",
  overflow: "visible",
  [media.wide]: { maxWidth: size.networkWidthTablet },
});

const Link = styled<"line", { $index: number; $shadeIndex: number }>(
  "line",
  ({ $index, $shadeIndex }) => ({
    strokeWidth: 2.5,
    opacity: 0.6,
    stroke: shade[$shadeIndex],
    [media.motion]: {
      strokeDasharray: 80,
      animationName: DRAW_SMALL,
      animationDuration: motion.drawSmall,
      animationTimingFunction: "ease",
      animationFillMode: "both",
      animationDelay: `${$index * 0.12}s`,
    },
  }),
);

const Node = styled<"g", { $index: number; $place: Place }>(
  "g",
  ({ $index, $place }) => ({
    transformOrigin: `${$place.x}px ${$place.y}px`,
    [media.motion]: {
      animationName: POP,
      animationDuration: motion.pop,
      animationTimingFunction: motion.springOut,
      animationFillMode: "both",
      animationDelay: `${0.2 + $index * 0.12}s`,
    },
  }),
);

const SourceName = styled("text", {
  ...text.drawingNetwork,
  letterSpacing: 0,
  fill: color.ink,
});

const PatientInitials = styled("text", {
  ...text.drawingInitials,
  fill: color.ink,
});

const DemoPatientNetwork: FC<{ patient: DemoPatient }> = ({ patient }) => {
  const places = patient.sources.map((_, index) =>
    placeSource(index, patient.sources.length),
  );
  return (
    <Network viewBox="0 -12 200 172" aria-hidden="true">
      {places.map((place, index) => (
        <Link
          key={patient.sources[index]}
          x1="100"
          y1="70"
          x2={place.x}
          y2={place.y}
          $index={index}
          $shadeIndex={findShadeIndex(patient.sources[index])}
        />
      ))}
      {places.map((place, index) => (
        <Node
          key={`node-${patient.sources[index]}`}
          $index={index}
          $place={place}
        >
          <circle
            cx={place.x}
            cy={place.y}
            r="9"
            fill={shade[findShadeIndex(patient.sources[index])]}
            stroke={color.ink}
            strokeWidth="1.5"
          />
          <SourceName
            x={place.x}
            y={place.y < 60 ? place.y - 15 : place.y + 23}
            textAnchor="middle"
          >
            {patient.sources[index]}
          </SourceName>
        </Node>
      ))}
      <circle
        cx="100"
        cy="70"
        r="22"
        fill={color.white}
        stroke={color.ink}
        strokeWidth="2"
      />
      <PatientInitials
        x="100"
        y="75"
        textAnchor="middle"
        data-testid="demo-patient-initials"
      >
        {readInitials(patient.name)}
      </PatientInitials>
    </Network>
  );
};

export default DemoPatientNetwork;
