import React from 'react';
import { Composition } from 'remotion';
import type { Timeline } from '../contracts/timeline';
import { Explainer } from './Explainer';

const placeholder: Timeline = {
  schemaVersion: 1,
  title: 'Placeholder',
  fps: 30,
  width: 1080,
  height: 1920,
  totalFrames: 90,
  scenes: [
    {
      id: 'placeholder',
      kicker: 'Reelwise',
      startFrame: 0,
      durationFrames: 90,
      audioSrc: null,
      visual: { component: 'title', heading: 'Render a run to see a real video', subheading: 'npm run pipeline -- fixture' },
      events: [],
      captions: [],
    },
  ],
  provenance: { planHash: 'none', speechProvider: 'none', estimatedTiming: true, compilerVersion: '1' },
};

export const Root: React.FC = () => (
  <Composition
    id="Explainer"
    component={Explainer}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={90}
    defaultProps={{ timeline: placeholder }}
    calculateMetadata={({ props }) => ({
      durationInFrames: props.timeline.totalFrames,
      fps: props.timeline.fps,
      width: props.timeline.width,
      height: props.timeline.height,
    })}
  />
);
