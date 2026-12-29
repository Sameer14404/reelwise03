'use client';

import { Player } from '@remotion/player';
import { useMemo } from 'react';
import type { Scene } from '@/src/contracts/plan';
import { previewTimeline } from '@/src/contracts/scene-preview';
import { Explainer } from '@/src/video/Explainer';

/** Plays one scene with the code that makes the video. There is no voice yet, so the timing is estimated. */
export default function ScenePlayer({ scene }: { scene: Scene }) {
  const timeline = useMemo(() => previewTimeline(scene), [scene]);
  const inputProps = useMemo(() => ({ timeline }), [timeline]);
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <Player
      component={Explainer}
      inputProps={inputProps}
      durationInFrames={timeline.totalFrames}
      compositionWidth={timeline.width}
      compositionHeight={timeline.height}
      fps={timeline.fps}
      controls
      showVolumeControls={false}
      allowFullscreen={false}
      autoPlay={!still}
      loop
      initiallyMuted
      style={{ width: '100%', height: '100%' }}
    />
  );
}
