import { useState } from 'react';
import { messageBox, smallButton } from '@/components/app/save-status';
import type { PostView } from '@/src/contracts/publish';

/** Not in Stitch: the scheduled post moved on before the person saved their changes. Their words must not disappear. */
export function UnsavedEdit({ caption, post, onClose }: { caption: string; post: PostView | null; onClose: () => void }) {
  const [copied, setCopied] = useState<'yes' | 'no'>();
  const lost = caption.trim() !== '' && caption !== post?.caption;
  const what =
    post && ['sending', 'preparing', 'posting', 'published'].includes(post.state)
      ? 'Your post went out before you saved your changes. It has the caption and time from before.'
      : 'This post changed before you saved, so your changes were not used. Here is how it stands now.';
  return (
    <div role="alert" className={`${messageBox} border-red-700`}>
      <p>{what}</p>
      {lost && (
        <div className="flex flex-col gap-1">
          <span className="text-[14px] text-text-secondary">The caption you were writing</span>
          <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words rounded-lg border border-outline bg-surface px-3 py-2">{caption}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {lost && (
          <button type="button" onClick={() => void navigator.clipboard.writeText(caption).then(() => setCopied('yes'), () => setCopied('no'))} className={smallButton}>
            {copied === 'yes' ? 'Copied' : copied === 'no' ? 'Could not copy' : 'Copy my caption'}
          </button>
        )}
        <button type="button" onClick={onClose} className={smallButton}>
          Close
        </button>
      </div>
    </div>
  );
}
