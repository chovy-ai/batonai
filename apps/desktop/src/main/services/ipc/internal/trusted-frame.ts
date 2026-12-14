export function isTrustedFrame(address: string, origin: string): boolean {
  try {
    const url = new URL(address);
    const expected = new URL(origin);
    return (
      url.protocol === expected.protocol &&
      url.host === expected.host &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
