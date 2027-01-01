# Templates that know the season

A new trip's template offers the same things all year: a cabin in January starts with coal, a beach day with a watermelon. The list should fit the trip's month, so nobody deletes silly things from it first.

Part of the milestone "Sorted in one go".

## Rules

- Cold months are November to March, by the trip's first day. The rest of the year stays as it was.
- In cold months a thing for the heat gives its place to a thing for the cold, one for one. So a template has the same number of items all year, and the tiles, which don't know the dates, count right.
- Flights and ski trips don't change: the first can go anywhere, the second is always cold. A trek already takes a raincoat.
- On the new trip page, "what goes into the lists" follows the dates while they are changed.
- The API decides by the dates it is sent, so an older app gets the right list too. Only its preview is the old one.
- A cabin keeps its swimsuit: many have a hot tub or a heated pool.
- An existing trip never changes when its dates do, and a trip started from an old one copies that trip's lists.

## Swaps

| Template | In place of          | In cold months                |
| -------- | -------------------- | ----------------------------- |
| camp     | צילייה               | בגדים חמים (each)             |
| grill    | צילייה, קרח          | בגדים חמים (each), תה         |
| zimmer   | פחמים                | שוקו                          |
| beach    | קרם הגנה, אבטיח, קרח | בגדים חמים (each), אגוזים, תה |
| hike     | קרם הגנה, קרח        | מעיל גשם (each), תה           |

## Out

Holidays, weather forecasts, the southern hemisphere, and quantities by season.
