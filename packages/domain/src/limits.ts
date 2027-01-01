/** The longest trip name the API accepts. */
export const TRIP_NAME_MAX = 80;
/** Seats a driver may offer, without their own. */
export const CAR_SEATS_MAX = 8;
/** Where a car leaves from. */
export const CAR_PLACE_MAX = 40;
/** People without the app who come with a member, at most. */
export const COMPANIONS_MAX = 7;
/** The most people one unit of a quantity that follows who's coming can be for. */
export const PER_PEOPLE_MAX = 20;

/** The longest display name of a person: a profile's, a guest's or a joining member's. */
export const PERSON_NAME_MAX = 50;

/** A meal's name, like `פויקה`. */
export const MEAL_NAME_MAX = 60;

/** Lines in one split of what's left: well under DSQL's 3,000 rows per transaction. */
export const SPLIT_MAX_LINES = 200;
