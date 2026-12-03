import { useState } from 'react';
import type { Copy } from './i18n';

type StarState = 'idle' | 'busy' | 'starred' | 'opened' | 'error';

/**
 * The GitHub star button of the About dialog.
 *
 * The labels come from the app catalog (`githubStar`, `starBusy`, ...) instead
 * of a local `{ es, en }` table, so a new language reaches this button with the
 * rest of the UI. The request resolves to `starred` when the repository was
 * starred here, and to `opened` when GitHub was opened for the user to finish.
 */
export function useGitHubStar(
  request: () => Promise<string>,
  copy: Pick<Copy, 'githubStar' | 'starBusy' | 'starStarred' | 'starOpened' | 'starError'>,
) {
  const [state, setState] = useState<StarState>('idle');
  const giveStar = async () => {
    if (state === 'busy') return;
    setState('busy');
    try {
      setState(await request() === 'starred' ? 'starred' : 'opened');
    } catch (error) {
      console.error(error);
      setState('error');
    }
  };
  const labels: Record<StarState, string> = {
    idle: copy.githubStar,
    busy: copy.starBusy,
    starred: copy.starStarred,
    opened: copy.starOpened,
    error: copy.starError,
  };
  return { giveStar, starState: state, starLabel: labels[state] };
}
