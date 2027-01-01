import { newId } from './newId';

/**
 * The id to create a form's `fields` with: the same while they are, so trying again after a lost
 * answer adds nothing, and a new one once any changed, or the API would answer with the old ones.
 */
export function keptId() {
  let last: { fields: string; id: string } | undefined;
  return (fields: object): string => {
    const key = JSON.stringify(fields);
    if (last?.fields !== key) last = { fields: key, id: newId() };
    return last.id;
  };
}
