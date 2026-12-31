'use client';

import { Thumbnail } from '@remotion/player';
import { useMemo } from 'react';
import type { Scene } from '@/src/contracts/plan';
import { everythingShown } from '@/src/contracts/storyboard';
import type { TimelineScene } from '@/src/contracts/timeline';
import { SceneStill } from '@/src/video/Explainer';

/** Drawn by the same code that makes the video, so it cannot promise something else. */
export default function ScenePreview({ scene: { id, kicker, visual, largeText } }: { scene: Scene }) {
  const inputProps = useMemo(() => {
    const scene: TimelineScene = { id, kicker, visual, largeText, startFrame: 0, durationFrames: 90, audioSrc: null, events: everythingShown(visual), captions: [] };
    return { scene };
  }, [id, kicker, visual, largeText]);
  return (
    <Thumbnail
      component={SceneStill}
      inputProps={inputProps}
      compositionWidth={1080}
      compositionHeight={1920}
      frameToDisplay={89}
      durationInFrames={90}
      fps={30}
      style={{ width: '100%', height: '100%' }}
    />
  );
}
