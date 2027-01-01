import type { Car, Rides } from './types';

/** `companions` as the app may have it: an API from before them sends none. */
type Companions = Rides['companions'] | undefined;

/** The seats a member takes: their own, and one for each who comes with them. */
export const seatsNeeded = (companions: Companions, userId: string): number =>
  1 + (companions?.[userId] ?? 0);

/** The seats of `car` that its riders take, without `except`'s. */
export const seatsTaken = (car: Car, companions: Companions, except?: string): number =>
  car.riders
    .filter((id) => id !== except)
    .reduce((sum, id) => sum + seatsNeeded(companions, id), 0);
