import { uuid } from 'expo';

/** As `newId.ts`: Android has no `crypto`, and Expo makes the UUID natively. */
export const newId = (): string => uuid.v4();
