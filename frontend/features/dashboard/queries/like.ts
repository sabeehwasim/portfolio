/**
 * A LIKE pattern for text that contains `text` anywhere. %, _ and \ in it match themselves: Postgres's default
 * escape character is the backslash.
 */
export function containsPattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (character) => `\\${character}`)}%`;
}
