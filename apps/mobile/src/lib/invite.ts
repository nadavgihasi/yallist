import type { ShareContent } from 'react-native';

import { andMore, he, joinNames } from '@/i18n/he';

/**
 * The invite link people share: an https page on the stage's site on every platform, so friends
 * without the app can open it and chat apps linkify it. The app handles the same /j/<token> path.
 */
export function inviteUrl(webOrigin: string, token: string): string {
  return `${webOrigin.replace(/\/+$/, '')}/j/${encodeURIComponent(token)}`;
}

/**
 * The site invite links point to: on web, the page's own, under its base path on a PR preview
 * (/pr-<n>); on native, the stage's site (`EXPO_PUBLIC_WEB_URL`, android.yml) or the local Expo
 * web server. Never the app's own scheme: chat apps don't linkify `yallist://` links (#210).
 */
export function inviteOrigin(
  os: string,
  site: { pageOrigin?: string; basePath?: string; webUrl?: string },
): string {
  if (os === 'web') return `${site.pageOrigin ?? ''}${site.basePath ?? ''}`;
  return site.webUrl ?? 'http://localhost:8081';
}

/**
 * The token of an opened invite link, without the bidi marks around the link in the invite
 * message (`ltr`): a linkifier that takes the closing U+2069 into the URL, as Android's does,
 * would otherwise open a link that isn't valid.
 */
export function inviteToken(param: string): string {
  return param.replace(/[‎‏‪-‮⁦-⁩]/g, '');
}

/**
 * What the share sheet gets for an invite: the message alone, its link inside it, on every
 * platform. iOS and the web (navigator.share) append a separate `url` to the message, which
 * doubled the link and made what's sent differ from the invite sheet's preview.
 */
export function invitePayload(message: string): ShareContent {
  return { message };
}

/**
 * The member already in under the typed name, as they wrote it. Someone who joined before and
 * opens the link signed out would otherwise join again as a second person.
 */
export function takenName(names: string[], name: string): string | undefined {
  const plain = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
  const typed = plain(name);
  return typed ? names.find((n) => plain(n) === typed) : undefined;
}

/**
 * Who's in, on the join page: `דנה כבר בטיול` / `דנה, רון ושירה כבר בטיול` / `דנה, רון ועוד 5 כבר
 * בטיול`. `names` are the preview's (the first to join), `total` counts everyone.
 */
export function whoIsIn(names: string[], total: number): string {
  if (names.length === 0) return '';
  const shown = total <= 3 && names.length === total ? names : names.slice(0, 2);
  const rest = total - shown.length;
  return he.join.whoIsIn(rest > 0 ? `${shown.join(', ')} ${andMore(rest)}` : joinNames(shown));
}
