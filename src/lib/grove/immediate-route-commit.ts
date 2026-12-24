type RouteCommitAck = Array<unknown> & {
  0?: unknown;
  1?: (rendered: boolean) => void;
};

export type ImmediateCommitRouter = {
  startTransition: (fn: () => void, expected?: unknown) => Promise<unknown>;
  _rendered?: RouteCommitAck;
};

const INSTALLED = Symbol.for("grove.immediateRouteCommit");

type LockedRouter = ImmediateCommitRouter & {
  [INSTALLED]?: boolean;
};

/**
 * TanStack Router publishes the next URL immediately, then paints the next
 * route inside React.startTransition. The previous screen stays mounted while
 * chrome that reads `location` already shows the destination. Committing the
 * route in the same turn as the URL keeps the selected tab and the screen together.
 *
 * Transitioner reassigns `startTransition` on every render, so the installer
 * locks the property and ignores later replacements.
 */
export function installImmediateRouteCommit(router: ImmediateCommitRouter): void {
  const locked = router as LockedRouter;
  if (locked[INSTALLED]) return;

  const commit = ((fn: () => void, expected?: unknown) => {
    const acknowledgement = (router._rendered ??= []);
    const settle = acknowledgement[1];
    acknowledgement.length = 0;
    settle?.(false);
    return new Promise<boolean>((resolve) => {
      acknowledgement.push(expected, resolve);
      fn();
    });
  }) as ImmediateCommitRouter["startTransition"];

  Object.defineProperty(router, "startTransition", {
    configurable: true,
    enumerable: true,
    get: () => commit,
    set: () => {
      // Transitioner tries to restore React.startTransition after each render.
    },
  });
  locked[INSTALLED] = true;
}
