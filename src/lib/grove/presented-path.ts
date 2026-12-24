/** Path of the route currently painted on screen, not the URL the router is heading toward. */
export function presentedPathname(
  matches: ReadonlyArray<{ pathname: string }>,
  fallback = "/",
): string {
  for (let index = matches.length - 1; index >= 0; index -= 1) {
    const pathname = matches[index]?.pathname;
    if (pathname) return pathname;
  }
  return fallback;
}

export function navItemActive(path: string, to: string): boolean {
  if (to === "/") return path === "/";
  return path === to || path.startsWith(`${to}/`);
}
