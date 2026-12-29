'use client';

import { CircleCheck, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { VOICES, type VoicePreset } from '@/src/contracts/draft';

const BARS = [6, 12, 16, 10, 14, 6];

export function Narrator({ value, onChange }: { value: VoicePreset; onChange: (voice: VoicePreset) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState<VoicePreset | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => () => audio.current?.pause(), []);

  function toggle(preset: VoicePreset, sample: string) {
    audio.current?.pause();
    setFailed(false);
    if (playing === preset) return setPlaying(null);
    const next = (audio.current = new Audio(sample));
    // A sample that was stopped for another one must not change what is shown now.
    const current = () => audio.current === next;
    next.onended = () => current() && setPlaying(null);
    setPlaying(preset);
    next.play().catch((e: Error) => {
      if (!current() || e.name === 'AbortError') return;
      setPlaying(null);
      setFailed(true);
    });
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-2.5">
      <legend className="sr-only">Narrator</legend>
      {VOICES.map(({ preset, label, sample }) => (
        <div
          key={preset}
          className="group flex min-h-[62px] items-center gap-3 rounded-lg border border-[#8A857B] bg-surface p-2.5 transition-colors duration-state-change hover:bg-surface-muted/60 has-[:checked]:border-primary has-[:checked]:bg-surface-muted has-[:checked]:ring-1 has-[:checked]:ring-primary has-[input:focus-visible]:outline has-[input:focus-visible]:outline-[3px] has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-primary"
        >
          <button
            type="button"
            onClick={() => toggle(preset, sample)}
            aria-label={`${playing === preset ? 'Stop' : 'Play'} sample: ${label}`}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-outline-strong bg-surface-card focus-visible:outline-primary group-has-[:checked]:border-primary group-has-[:checked]:bg-primary group-has-[:checked]:text-on-primary"
          >
            {playing === preset ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
          </button>
          <label className="relative flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center justify-between gap-2.5 text-[15px] group-has-[:checked]:font-semibold">
            <input type="radio" name="voice" value={preset} checked={value === preset} onChange={() => onChange(preset)} className="sr-only" />
            <span className="truncate">{label}</span>
            <span className="flex shrink-0 items-center gap-2.5">
              <span aria-hidden="true" className="flex h-5 items-center gap-[3px] text-text-secondary group-has-[:checked]:text-on-surface max-sm:group-has-[:checked]:hidden">
                {BARS.map((height, i) => (
                  <span
                    key={i}
                    style={{ height, animationDelay: `${i * 90}ms` }}
                    className={`w-[3px] rounded-full bg-current ${playing === preset ? 'motion-safe:animate-pulse' : ''}`}
                  />
                ))}
              </span>
              <CircleCheck size={20} aria-hidden="true" className="hidden group-has-[:checked]:block" />
            </span>
          </label>
        </div>
      ))}
      <p role="alert" className="text-[14px] text-red-700 empty:hidden">
        {failed && 'The sample could not be played. Please try again.'}
      </p>
    </fieldset>
  );
}
