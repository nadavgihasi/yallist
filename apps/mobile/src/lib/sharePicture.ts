import type { TripPicture } from '@/features/trip/tripPicture';

/**
 * Whether this build can make a picture and share it. Only the web can so far
 * (`sharePicture.web.ts`): a phone build needs a module that shares files, `expo-sharing`.
 */
export const canSharePicture: boolean = false;

/** `scene`: the view that holds the cover's drawing. */
export type DrawPicture = (picture: TripPicture, scene: unknown) => Promise<Blob>;

export const drawPicture: DrawPicture = () => Promise.reject(new Error('Not on this build'));

/** Whether it was handed to the system's share sheet, saved as a file, or the person closed it. */
export const sharePicture: (blob: Blob) => Promise<'shared' | 'saved' | 'closed'> = () =>
  Promise.reject(new Error('Not on this build'));
