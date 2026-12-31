import React from 'react';
import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion';
import type { Timeline, TimelineScene } from '../contracts/timeline';
import { VisualView } from './components';
import { rise, useReveal } from './motion';
import { layout, theme } from './theme';

const Captions: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const caption = scene.captions.find((c) => frame >= c.startFrame && frame < c.endFrame);
  if (!caption) return null;
  return (
    <div
      style={{
        position: 'absolute',
        left: layout.sidePadding,
        right: layout.sidePadding,
        bottom: layout.captionBottom,
        display: 'flex',
        justifyContent: 'center',
      }}
    >
      <div
        style={{
          maxWidth: 900,
          padding: '18px 34px',
          borderRadius: 22,
          background: theme.captionBg,
          color: theme.captionInk,
          fontSize: 54,
          fontWeight: 700,
          lineHeight: 1.25,
          textAlign: 'center',
        }}
      >
        {caption.text}
      </div>
    </div>
  );
};

const SceneView: React.FC<{ scene: TimelineScene }> = ({ scene }) => {
  const frame = useCurrentFrame();
  const kicker = useReveal(scene, '__kicker__');
  const fadeIn = interpolate(frame, [0, 6], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ opacity: fadeIn }}>
      <div
        style={{
          position: 'absolute',
          top: layout.kickerTop,
          width: '100%',
          textAlign: 'center',
          fontSize: 38,
          fontWeight: 700,
          letterSpacing: 6,
          textTransform: 'uppercase',
          color: theme.teal,
          ...rise(kicker, 20),
        }}
      >
        {scene.kicker}
      </div>
      <div
        style={{
          position: 'absolute',
          top: layout.contentTop,
          bottom: 1920 - layout.contentBottom,
          left: layout.sidePadding,
          right: layout.sidePadding,
        }}
      >
        <VisualView scene={scene} />
      </div>
      <Captions scene={scene} />
    </AbsoluteFill>
  );
};

const ProgressBar: React.FC<{ total: number }> = ({ total }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ position: 'absolute', top: 0, left: 0, height: 10, width: `${(frame / total) * 100}%`, background: theme.teal }} />
  );
};

/** One scene without motion, sound or captions: how it looks once everything has appeared. */
export const SceneStill: React.FC<{ scene: TimelineScene }> = ({ scene }) => (
  <AbsoluteFill style={{ background: theme.bg, fontFamily: theme.fontFamily }}>
    <SceneView scene={scene} />
  </AbsoluteFill>
);

export const Explainer: React.FC<{ timeline: Timeline }> = ({ timeline }) => (
  <AbsoluteFill style={{ background: theme.bg, fontFamily: theme.fontFamily }}>
    {timeline.scenes.map((scene) => (
      <Sequence key={scene.id} from={scene.startFrame} durationInFrames={scene.durationFrames} name={scene.id}>
        {scene.audioSrc ? <Audio src={staticFile(scene.audioSrc)} /> : null}
        <SceneView scene={scene} />
      </Sequence>
    ))}
    <ProgressBar total={timeline.totalFrames} />
  </AbsoluteFill>
);
