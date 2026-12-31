'use client';

import { Check, Sparkles } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccountRow } from '@/components/instagram/account';
import { send } from '@/components/app/request';
import { smallButton } from '@/components/app/save-status';
import { CAPTION, captionProblem, dateLabel, localTime, momentsOf, placeName, sameTime, scheduleProblem, timeLabel, type Schedule } from '@/src/contracts/publish';

/** Always in view, except on screens as low as a phone held sideways, where it would cover the form. */
const STICKY = 'max-sm:sticky max-sm:bottom-0 max-sm:z-10 sm:[@media(min-height:560px)]:sticky sm:[@media(min-height:560px)]:bottom-4 sm:[@media(min-height:560px)]:z-10';
const card = 'max-lg:rounded-xl max-lg:border max-lg:border-outline max-lg:bg-surface-card max-lg:p-4';
export const COLUMNS = 'grid grid-cols-[minmax(0,1fr)] items-stretch gap-4 lg:grid-cols-[314px_minmax(0,1fr)] lg:gap-6';
/** On phones the parts of the form are cards of their own. */
const CARD = 'flex min-w-0 flex-col gap-4 lg:gap-5 lg:rounded-xl lg:border lg:border-outline lg:bg-surface-card lg:p-6 lg:shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)]';
const field = 'min-h-[44px] w-full min-w-0 rounded-xl border border-[#8A857B] bg-surface px-3.5 py-2 text-base focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary lg:text-[15px]';
const name = 'text-[15px] font-semibold';

const never = () => () => {};
/** The time zone of this computer or phone. The server does not know it. */
export const useZone = () => useSyncExternalStore(never, () => Intl.DateTimeFormat().resolvedOptions().timeZone, () => 'Asia/Kolkata');

function Zones({ value, onChange }: { value: string; onChange: (zone: string) => void }) {
  const groups = useMemo(() => {
    const zones = Intl.supportedValuesOf('timeZone');
    const all = zones.includes(value) ? zones : [value, ...zones];
    const regions = new Map<string, string[]>();
    for (const zone of all) {
      const region = zone.split('/')[0]!;
      regions.set(region, [...(regions.get(region) ?? []), zone]);
    }
    return [...regions];
  }, [value]);
  return (
    <label className="flex min-w-0 flex-col gap-1 text-[14px] text-text-secondary">
      Time zone
      <select value={value} onChange={(event) => onChange(event.target.value)} className={`${field} text-on-surface`}>
        {groups.map(([region, zones]) => (
          <optgroup key={region} label={region}>
            {zones.map((zone) => (
              <option key={zone} value={zone}>
                {placeName(zone) === 'India' ? 'India (IST)' : placeName(zone)}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

type Props = {
  /** The video, left of the form. */
  left: ReactNode;
  username: string;
  caption: string;
  onCaption: (text: string) => void;
  /** Where the AI writes a caption. */
  aiUrl: string;
  /** Set while changing a scheduled post. */
  scheduled?: Schedule;
  busy: boolean;
  problem?: string;
  download: string;
  onAccount?: () => void;
  onSend: (schedule: Schedule | null) => void;
  onBack?: () => void;
};

/** From the Stitch screens "Publish", "Publish schedule" and "Publish (Mobile)". The caption and the time, and the bar below them. */
export function PublishForm({ left, username, caption, onCaption, aiUrl, scheduled, busy, problem, download, onAccount, onSend, onBack }: Props) {
  const id = useId();
  const here = useZone();
  const [later, setLater] = useState(scheduled !== undefined);
  const [local, setLocal] = useState(scheduled?.local ?? '');
  const [chosenZone, setZone] = useState(scheduled?.timeZone);
  const [second, setSecond] = useState(() => scheduled !== undefined && momentsOf(scheduled.local, scheduled.timeZone)[1] === Date.parse(scheduled.at));
  const [writing, setWriting] = useState(false);
  const [aiProblem, setAiProblem] = useState<string>();
  const [before, setBefore] = useState<string>();
  const [wrongTime, setWrongTime] = useState<string>();
  const zone = chosenZone ?? here;
  const moments = later && local ? momentsOf(local, zone) : [];
  const tooMuch = captionProblem(caption);

  const shown = useRef(false);
  useEffect(() => {
    shown.current = true;
    return () => void (shown.current = false);
  }, []);

  async function write() {
    setWriting(true);
    setAiProblem(undefined);
    const result = await send<{ caption: string }>('POST', aiUrl, {});
    // The person closed the form meanwhile, so they do not want this caption anymore.
    if (!shown.current) return;
    setWriting(false);
    if ('error' in result) return setAiProblem(result.error);
    setBefore(caption.trim() ? caption : undefined);
    onCaption(result.data.caption);
  }
  function openSchedule() {
    setLater(true);
    // Tomorrow evening is a start that is never in the past.
    if (!local) setLocal(`${localTime(Date.now() + 24 * 60 * 60_000, zone).slice(0, 10)}T18:30`);
  }
  function setWhen(date: string, time: string) {
    setWrongTime(undefined);
    setSecond(false);
    setLocal(`${date}T${time}`);
  }
  function submit() {
    if (!later) return onSend(null);
    const at = moments[second ? 1 : 0] ?? moments[0];
    const schedule = { at: at === undefined ? '' : new Date(at).toISOString(), local, timeZone: zone };
    const wrong = scheduled && sameTime(schedule, scheduled) ? null : scheduleProblem(schedule, Date.now());
    setWrongTime(wrong ?? undefined);
    if (!wrong) onSend(schedule);
  }

  const choice = (on: boolean) => `inline-flex min-h-[44px] items-center gap-2 rounded-full px-5 text-[15px] focus-visible:outline-primary ${on ? 'border-2 border-primary bg-surface-muted' : 'border border-outline-strong bg-surface-card transition-colors duration-state-change hover:bg-surface-muted'}`;
  const [date = '', time = ''] = local.split('T');
  const whole = date !== '' && time !== '';

  const fields = (
    <section aria-label="Post" className={CARD}>
      <AccountRow username={username}>
        {onAccount && (
          <button type="button" onClick={onAccount} className="min-h-[44px] shrink-0 px-3 text-[14px] underline underline-offset-4 hover:opacity-75 focus-visible:outline-primary">
            Change<span className="sr-only"> Instagram account</span>
          </button>
        )}
      </AccountRow>

      <div className={`flex flex-1 flex-col gap-2 ${card}`}>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={`${id}-caption`} className={name}>
            Caption
          </label>
          <div className="flex items-center gap-1">
            {before !== undefined && !writing && (
              <button
                type="button"
                onClick={() => {
                  onCaption(before);
                  setBefore(undefined);
                }}
                className="min-h-[44px] px-3 text-[14px] underline underline-offset-4 focus-visible:outline-primary"
              >
                Undo
              </button>
            )}
            <button type="button" onClick={() => void write()} disabled={writing || busy} className={`${smallButton} inline-flex items-center gap-1.5 px-3.5 text-[14px] font-normal`}>
              <Sparkles size={16} aria-hidden="true" className={writing ? 'motion-safe:animate-pulse' : ''} />
              {writing ? 'Writing…' : 'Write with AI'}
            </button>
          </div>
        </div>
        <textarea
          id={`${id}-caption`}
          rows={4}
          value={caption}
          readOnly={writing}
          onChange={(event) => {
            setBefore(undefined);
            onCaption(event.target.value);
          }}
          placeholder="Say in one or two sentences what people will learn. Add a few hashtags."
          aria-invalid={tooMuch !== null}
          aria-describedby={`${id}-count`}
          className={`${field} min-h-[120px] flex-1 resize-none py-3 leading-relaxed placeholder:text-text-secondary aria-[invalid=true]:border-red-700`}
        />
        <div id={`${id}-count`} className="flex items-start justify-between gap-3 text-[14px] text-text-secondary">
          <span role="alert" className="text-red-700">
            {tooMuch ?? aiProblem}
          </span>
          <span className={`shrink-0 font-mono tabular-nums ${caption.length > CAPTION.characters ? 'text-red-700' : ''}`}>
            {caption.length.toLocaleString('en')} / {CAPTION.characters.toLocaleString('en')}
          </span>
        </div>
      </div>

      <fieldset className={`flex flex-col gap-3 ${card}`}>
        <legend className={`${name} float-left mb-3 lg:mb-0`}>When</legend>
        <div className="clear-both flex flex-wrap items-center gap-3">
          {[false, true].map((value) => (
            <button key={String(value)} type="button" aria-pressed={later === value} onClick={() => (value ? openSchedule() : setLater(false))} className={choice(later === value)}>
              {later === value && <Check size={18} aria-hidden="true" />}
              {value ? 'Schedule' : 'Now'}
            </button>
          ))}
        </div>
        {later && (
          <>
            <div className="grid grid-cols-2 gap-2.5 pt-1 sm:max-lg:grid-cols-3 xl:grid-cols-3">
              <label className="flex min-w-0 flex-col gap-1 text-[14px] text-text-secondary">
                Date
                <input type="date" value={date} onChange={(event) => setWhen(event.target.value, time)} className={`${field} text-on-surface`} />
              </label>
              <label className="flex min-w-0 flex-col gap-1 text-[14px] text-text-secondary">
                Time
                <input type="time" value={time} onChange={(event) => setWhen(date, event.target.value)} className={`${field} text-on-surface`} />
              </label>
              <div className="max-sm:col-span-2 lg:max-xl:col-span-2">
                <Zones value={zone} onChange={(next) => (setZone(next), setWrongTime(undefined), setSecond(false))} />
              </div>
            </div>
            {moments.length > 1 && (
              <label className="flex flex-col gap-1 text-[14px] text-text-secondary">
                The clocks go back that day, so this time comes twice. Which one?
                <select value={second ? '2' : '1'} onChange={(event) => setSecond(event.target.value === '2')} className={`${field} text-on-surface sm:max-w-[240px]`}>
                  <option value="1">The first one</option>
                  <option value="2">The second one</option>
                </select>
              </label>
            )}
            <p role="alert" className="text-[14px] text-red-700 empty:hidden">
              {wrongTime}
            </p>
            <p className="text-[14px] text-text-secondary">It may appear a few minutes after this time. Reelwise must be running on this computer then.</p>
          </>
        )}
      </fieldset>
    </section>
  );

  const [title, text] = later
    ? [whole ? `${dateLabel(local)} at ${timeLabel(local)}, ${placeName(zone)} time` : 'Choose a date and a time', 'You can change or cancel it until then.']
    : [`Posting to @${username}`, `This posts your approved video as a reel${caption.trim() ? '' : ', without a caption'}.`];
  const label = busy ? 'One moment…' : !later ? 'Post now' : scheduled ? 'Save changes' : 'Schedule post';
  const bar = (
    <div className={`${STICKY} flex flex-col gap-3 max-sm:-mx-4 max-sm:border-t max-sm:border-outline max-sm:bg-surface max-sm:px-4 max-sm:pb-[max(12px,env(safe-area-inset-bottom))] max-sm:pt-3 sm:rounded-xl sm:border sm:border-outline sm:bg-surface-card/95 sm:px-5 sm:py-3.5 sm:shadow-[0_12px_32px_-8px_rgba(11,11,11,0.14)] sm:backdrop-blur-sm`}>
      <p role="alert" className="text-body-md text-red-700 empty:hidden">
        {problem}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="break-words text-label-lg">{title}</p>
          <p className="text-[14px] text-text-secondary max-sm:hidden">{text}</p>
        </div>
        <div className="flex items-center gap-2 max-sm:w-full">
          {onBack ? (
            <button type="button" onClick={onBack} disabled={busy} className={`${smallButton} font-normal`}>
              Keep as it was
            </button>
          ) : (
            <a href={download} download className="inline-flex min-h-[44px] items-center rounded-full px-4 text-[15px] transition-colors duration-state-change hover:bg-surface-muted focus-visible:outline-primary max-sm:hidden">
              Download
            </a>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={busy || writing || tooMuch !== null}
            className="min-h-[48px] rounded-full bg-primary px-6 text-[15px] text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-50 max-sm:flex-1"
          >
            {label}
          </button>
        </div>
      </div>
    </div>
  );
  return (
    <>
      <div className={COLUMNS}>
        {left}
        {fields}
      </div>
      {bar}
    </>
  );
}
