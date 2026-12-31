'use client';

import { ArrowUpRight, Calendar, Check, CircleAlert, CircleCheck, Clock, Download, Link2, LoaderCircle } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { CreateVideo } from '@/components/app/create-video';
import { smallButton } from '@/components/app/save-status';
import { AccountRow } from '@/components/instagram/account';
import { useConnect } from '@/components/instagram/connect';
import { dateLabel, localTime, placeName, timeLabel, type ConnectionView, type PostView } from '@/src/contracts/publish';
import { useZone } from './publish-form';

export const CARD = 'flex min-w-0 flex-col gap-5 rounded-xl border border-outline bg-surface-card p-5 text-on-surface-card shadow-[0_12px_32px_-8px_rgba(11,11,11,0.08)] sm:p-6';
export const primary = 'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-primary px-6 text-[15px] text-on-primary transition-opacity duration-state-change hover:opacity-90 focus-visible:outline-primary disabled:opacity-50 max-sm:w-full';
export const outlined = `${smallButton} inline-flex items-center justify-center gap-2 px-5 text-[15px] font-normal max-sm:w-full`;
const quiet = 'inline-flex min-h-[44px] items-center text-[15px] underline underline-offset-4 transition-colors duration-state-change focus-visible:outline-primary disabled:opacity-50';
const row = 'flex flex-wrap items-center gap-3';
const foot = 'flex flex-wrap items-center gap-3 border-t border-outline pt-4';

const DownloadLink = ({ href }: { href: string }) => (
  <a href={href} download className={outlined}>
    <Download size={18} aria-hidden="true" />
    Download video
  </a>
);
const CaptionBox = ({ text }: { text: string }) => (
  <div className="flex flex-1 flex-col gap-2 rounded-xl border border-outline bg-surface p-5">
    <span className="text-[14px] text-text-secondary">Caption</span>
    <p className="whitespace-pre-wrap break-words text-[16px] leading-relaxed">{text.trim() || <span className="text-text-secondary">No caption</span>}</p>
  </div>
);

export type Actions = {
  busy: boolean;
  cancel: () => void;
  edit: () => void;
  resolve: (answer: 'check' | 'posted' | 'not_posted' | 'dismiss') => void;
};
type Props = { post: PostView; connection: ConnectionView; projectId: string; download: string; actions: Actions };

const never = () => () => {};
const useInBrowser = () => useSyncExternalStore(never, () => true, () => false);

/** The words above the video for each state of a post. */
export function PostHeading({ post }: { post: PostView }) {
  const zone = useZone();
  const inBrowser = useInBrowser();
  const [title, text, badge] = ((): [string, string, ReactNode?] => {
    switch (post.state) {
      case 'scheduled':
        return ['Your video is scheduled', 'We will post it for you. You can close this page.', <><Clock size={18} aria-hidden="true" /> Scheduled</>];
      case 'published': {
        // Only the browser knows what "today" is for this person.
        const at = post.publishedAt && inBrowser ? localTime(Date.parse(post.publishedAt), zone) : null;
        const today = at && at.slice(0, 10) === localTime(Date.now(), zone).slice(0, 10);
        return ['Your video is live', `Posted to @${post.username}${at ? ` ${today ? 'today' : `on ${dateLabel(at)}`} at ${timeLabel(at)}` : ''}.`, <><CircleCheck size={18} aria-hidden="true" /> Posted</>];
      }
      case 'failed':
        return ['Your video was not posted', 'Your video and caption are safe.'];
      case 'unknown':
        return ['Was your video posted?', 'Instagram did not confirm it, so please take a look. This keeps it from appearing twice.'];
      default:
        return ['Posting your video', 'You can close this page. We will keep going.'];
    }
  })();
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col-reverse items-start gap-3 sm:flex-row sm:items-center">
        <h1 className="text-balance font-display text-display-lg-mobile lg:text-display-lg">{title}</h1>
        {badge && <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-800/25 bg-teal-800/10 px-3.5 py-1.5 text-[14px] text-teal-800">{badge}</span>}
      </div>
      <p className="text-[15px] text-text-secondary">{text}</p>
    </div>
  );
}

export function PostStatus(props: Props) {
  const { state } = props.post;
  if (state === 'scheduled') return <Scheduled {...props} />;
  if (state === 'published') return <Posted {...props} />;
  if (state === 'failed') return <Problem {...props} />;
  if (state === 'unknown') return <Unknown {...props} />;
  return <Posting {...props} />;
}

/** From the Stitch screen "Publish scheduled". */
function Scheduled({ post, connection, download, actions, projectId }: Props) {
  const [asking, setAsking] = useState(false);
  const meta = useConnect(projectId);
  const { local, timeZone } = post.schedule!;
  return (
    <section aria-label="Scheduled post" className={CARD}>
      <AccountRow username={post.username} />
      {connection.state !== 'connected' && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-700 px-4 py-3 text-[15px] sm:flex-row sm:items-center sm:justify-between">
          <p>{meta.error ?? 'Instagram needs you to sign in again, or this video cannot be posted.'}</p>
          <button type="button" onClick={() => void meta.connect()} disabled={meta.busy} className={smallButton}>
            Connect again
          </button>
        </div>
      )}
      <div className="flex items-start gap-3.5 px-1">
        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-outline bg-surface">
          <Calendar size={20} aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 className="font-headline text-[22px] font-bold leading-snug">{dateLabel(local, true)}</h2>
          <p className="text-[15px] text-text-secondary">
            {timeLabel(local)}, {placeName(timeZone)} time. Reelwise must be running on this computer then.
          </p>
        </div>
      </div>
      <CaptionBox text={post.caption} />
      <div className={row}>
        <button type="button" onClick={actions.edit} disabled={actions.busy} className={outlined}>
          Change time
        </button>
        <button type="button" onClick={actions.edit} disabled={actions.busy} className={outlined}>
          Edit caption
        </button>
        <DownloadLink href={download} />
      </div>
      <div className={foot}>
        {asking ? (
          <>
            <p className="text-[15px]">Cancel this schedule? Your video and caption stay here.</p>
            <button type="button" autoFocus onClick={() => setAsking(false)} className={outlined}>
              Keep it
            </button>
            <button type="button" onClick={actions.cancel} disabled={actions.busy} className={`${outlined} border-red-700 text-red-700`}>
              Yes, cancel it
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setAsking(true)} className={`${quiet} text-text-secondary hover:text-on-surface`}>
            Cancel schedule
          </button>
        )}
      </div>
    </section>
  );
}

const STAGES = [
  { state: 'sending', label: 'Sending the video', detail: 'This takes a moment' },
  { state: 'preparing', label: 'Instagram is preparing it', detail: 'This can take a few minutes' },
  { state: 'posting', label: 'Posting', detail: 'Almost there' },
] as const;

/** From the Stitch screen "Publish posting". */
function Posting({ post }: Props) {
  const now = STAGES.findIndex(({ state }) => state === post.state);
  return (
    <section aria-label="Posting progress" className={CARD}>
      <AccountRow username={post.username} />
      <p role="status" className="sr-only">
        {STAGES[now]!.label}
      </p>
      <ol className="relative my-4 flex flex-1 flex-col justify-between gap-8 before:absolute before:bottom-6 before:left-4 before:top-6 before:w-px before:bg-outline-strong lg:my-6 lg:max-h-[320px]">
        {STAGES.map(({ state, label, detail }, i) => (
          <li key={state} aria-current={i === now ? 'step' : undefined} className={`relative flex min-h-[44px] gap-4 text-[17px] ${i === now ? 'items-start' : 'items-center'}`}>
            <span className={`relative z-10 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${i === now ? 'bg-primary text-on-primary' : `border border-outline-strong ${i < now ? 'bg-surface-muted' : 'bg-surface'}`}`}>
              {i < now ? <Check size={18} aria-hidden="true" /> : i === now ? <LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin" /> : <span className="h-2.5 w-2.5 rounded-full bg-outline-strong" />}
            </span>
            {i === now ? (
              <div className="flex flex-col gap-0.5 pt-0.5">
                <span className="font-semibold">{label}</span>
                <span className="text-[14px] text-text-secondary">{detail}</span>
              </div>
            ) : (
              <span className={i > now ? 'text-text-secondary' : ''}>
                {label}
                {i < now && <span className="sr-only">, done</span>}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

const profile = (username: string) => `https://www.instagram.com/${encodeURIComponent(username)}/`;

/** From the Stitch screen "Publish posted". */
function Posted({ post, download }: Props) {
  const [copied, setCopied] = useState<'yes' | 'no'>();
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 3000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <section aria-label="Post on Instagram" className={CARD}>
      <h2 className="flex items-center gap-3 font-headline text-headline-md">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-800/10 text-teal-800">
          <CircleCheck size={20} aria-hidden="true" />
        </span>
        Shared on Instagram
      </h2>
      <CaptionBox text={post.caption} />
      <div className={row}>
        <a href={post.permalink ?? profile(post.username)} target="_blank" rel="noreferrer" className={primary}>
          View on Instagram
          <ArrowUpRight size={18} aria-hidden="true" />
        </a>
        {post.permalink && (
          <button type="button" onClick={() => void navigator.clipboard.writeText(post.permalink!).then(() => setCopied('yes'), () => setCopied('no'))} className={outlined}>
            {copied === 'yes' ? <Check size={18} aria-hidden="true" /> : <Link2 size={18} aria-hidden="true" />}
            <span role="status">{copied === 'yes' ? 'Copied' : copied === 'no' ? 'Could not copy' : 'Copy link'}</span>
          </button>
        )}
        <DownloadLink href={download} />
      </div>
      <div className={foot}>
        <CreateVideo className={quiet}>Create another video</CreateVideo>
      </div>
    </section>
  );
}

const Notice = ({ title, children }: { title: string; children: ReactNode }) => (
  <div className="flex items-start gap-4 rounded-xl border border-outline bg-surface p-5">
    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-red-800/25 bg-red-800/10 text-red-800">
      <CircleAlert size={20} aria-hidden="true" />
    </span>
    <div className="flex min-w-0 flex-col gap-1.5">
      <h2 className="font-headline text-[18px] font-semibold">{title}</h2>
      <p className="text-[15px] leading-relaxed text-text-secondary">{children}</p>
    </div>
  </div>
);

/** From the Stitch screen "Publish problem". */
function Problem({ post, connection, projectId, download, actions }: Props) {
  const meta = useConnect(projectId);
  const { title, message } = post.problem!;
  const signIn = connection.state !== 'connected' && connection.state !== 'off';
  return (
    <section aria-label="What went wrong" className={`${CARD} justify-between`}>
      <div className="flex flex-col gap-5">
        <AccountRow username={post.username} />
        <Notice title={title}>{message}</Notice>
        <p role="alert" className="text-body-md text-red-700 empty:hidden">
          {meta.error}
        </p>
      </div>
      <div className={foot}>
        {signIn ? (
          <button type="button" onClick={() => void meta.connect()} disabled={meta.busy} className={primary}>
            {meta.busy ? 'Opening Meta…' : 'Connect again'}
          </button>
        ) : (
          <button type="button" onClick={() => actions.resolve('dismiss')} disabled={actions.busy} className={primary}>
            Back to your post
          </button>
        )}
        <DownloadLink href={download} />
      </div>
    </section>
  );
}

/** Not in Stitch: Instagram did not say whether the post worked. Only the person can see that now. */
function Unknown({ post, connection, projectId, download, actions }: Props) {
  const meta = useConnect(projectId);
  // Without a login Reelwise cannot look for itself.
  const signedOut = connection.state !== 'connected';
  return (
    <section aria-label="Check your post" className={`${CARD} justify-between`}>
      <div className="flex flex-col gap-5">
        <AccountRow username={post.username}>
          <a href={profile(post.username)} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-2 text-[14px] underline underline-offset-4 focus-visible:outline-primary">
            Open Instagram
            <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </AccountRow>
        <Notice title="We lost contact with Instagram">The video was sent, but no answer came back. Open your profile and look for it, then tell us here.{signedOut && ' Your Instagram login has ended, so Reelwise can only check for you after you connect again.'}</Notice>
        <p role="alert" className="text-body-md text-red-700 empty:hidden">
          {meta.error}
        </p>
      </div>
      <div className={foot}>
        <button type="button" onClick={() => actions.resolve('posted')} disabled={actions.busy} className={outlined}>
          Yes, it is there
        </button>
        <button type="button" onClick={() => actions.resolve('not_posted')} disabled={actions.busy} className={outlined}>
          No, it is not there
        </button>
        {connection.state === 'off' ? null : signedOut ? (
          <button type="button" onClick={() => void meta.connect()} disabled={meta.busy || actions.busy} className={outlined}>
            {meta.busy ? 'Opening Meta…' : 'Connect again'}
          </button>
        ) : (
          <button type="button" onClick={() => actions.resolve('check')} disabled={actions.busy} className={outlined}>
            Check again for me
          </button>
        )}
        <DownloadLink href={download} />
      </div>
    </section>
  );
}
