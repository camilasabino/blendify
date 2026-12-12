export function readExplicit(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}
