import {
  cutTo,
  FACE_NAME_W,
  nameLines,
  PICTURE_H,
  PICTURE_W,
  type Face,
} from '@/features/trip/tripPicture';
import { startsLtr } from '@/lib/bidi';
import { colors, fonts } from '@/theme';

import type { DrawPicture, sharePicture as Share } from './sharePicture';

export const canSharePicture = true;

const ART_H = 1100;
const MIDDLE = PICTURE_W / 2;

function load(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Image failed to load'));
    image.src = src;
  });
}

/** The cover as an image. It has no text: one made from an SVG doesn't get the page's fonts. */
function sceneImage(scene: unknown) {
  const svg = (scene as HTMLElement | null)?.querySelector('svg');
  if (!svg) throw new Error('No cover to draw');
  const copy = svg.cloneNode(true) as SVGElement;
  // Safari and Firefox draw nothing without a size of its own.
  copy.setAttribute('width', String(PICTURE_W));
  copy.setAttribute('height', String(ART_H));
  copy.removeAttribute('style');
  const text = new XMLSerializer().serializeToString(copy);
  return load(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`);
}

/** Draws the picture as docs/specs/trip-picture.md lays it out. */
export const drawPicture: DrawPicture = async (picture, scene) => {
  const logo = require('../../assets/images/lockup.png') as string | { uri: string };
  const [art, lockup] = await Promise.all([
    sceneImage(scene),
    load(typeof logo === 'string' ? logo : logo.uri),
    // A canvas doesn't wait for a font, and draws in another one.
    ...[fonts.extraBold, fonts.bold, fonts.regular].map((f) =>
      document.fonts.load(`40px ${f}`, 'א'),
    ),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = PICTURE_W;
  canvas.height = PICTURE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('No canvas');

  const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    // By hand: Safari before 16 has no roundRect.
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.fill();
  };
  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    font: string,
    fill: string,
    baseline: CanvasTextBaseline = 'alphabetic',
    ltr = startsLtr(text),
  ) => {
    ctx.font = `${size}px ${font}`;
    ctx.fillStyle = fill;
    ctx.textAlign = 'center';
    ctx.textBaseline = baseline;
    ctx.direction = ltr ? 'ltr' : 'rtl';
    ctx.fillText(text, x, y);
  };
  const circle = (at: Pick<Face, 'x' | 'y' | 'size'>, text: string, fill: string, ink: string) => {
    box(at.x - at.size / 2, at.y - at.size / 2, at.size, at.size, at.size / 2, fill);
    // A little below the middle, where letters without a tail look centered.
    write(text, at.x, at.y + at.size * 0.03, at.size * 0.45, fonts.extraBold, ink, 'middle');
  };

  ctx.fillStyle = colors.ground;
  ctx.fillRect(0, 0, PICTURE_W, PICTURE_H);
  ctx.drawImage(art, 0, 0, PICTURE_W, ART_H);
  box(0, 940, PICTURE_W, PICTURE_H, 64, colors.ground);

  box(340, 270, 400, 96, 48, picture.ended ? colors.illustration.sun : colors.card);
  write(picture.kicker, MIDDLE, 334, 44, fonts.extraBold, colors.ink);

  const widthOf = (text: string, px: number, font: string) => {
    ctx.font = `${px}px ${font}`;
    return ctx.measureText(text).width;
  };
  const { size, lines } = nameLines(picture.name, (t, px) => widthOf(t, px, fonts.extraBold));
  const tops = lines.length > 1 ? [1056, 1150] : [1124];
  // The whole name's direction: a second line can start with an English word of a Hebrew name.
  const ltr = startsLtr(picture.name);
  lines.forEach((line, i) =>
    write(line, MIDDLE, tops[i]!, size, fonts.extraBold, colors.ink, 'alphabetic', ltr),
  );
  write(picture.dates, MIDDLE, 1230, 44, fonts.regular, colors.inkMuted);

  for (const face of picture.faces) {
    circle(
      face,
      face.initial,
      face.color ?? colors.primary,
      face.color ? colors.ink : colors.onPrimary,
    );
    if (face.name) {
      const name = cutTo(face.name, FACE_NAME_W, (t) => widthOf(t, 32, fonts.bold));
      write(name, face.x, 1474, 32, fonts.bold, colors.ink, 'alphabetic', startsLtr(face.name));
    }
  }
  if (picture.more)
    circle(picture.more, picture.more.text, colors.primaryTint, colors.primaryStrong);
  write(picture.count, MIDDLE, 1566, 48, fonts.bold, colors.ink);

  const width = (56 * lockup.naturalWidth) / lockup.naturalHeight;
  ctx.drawImage(lockup, MIDDLE - width / 2, 1610, width, 56);

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No picture'))), 'image/png'),
  );
};

/** The system's share sheet where the browser can share files, else a download. */
export const sharePicture: typeof Share = async (blob) => {
  const file = new File([blob], 'trip.png', { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (e) {
      // Closing the share sheet isn't a failure. Any other refusal still leaves the download.
      if (e instanceof Error && e.name === 'AbortError') return 'closed';
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
};
