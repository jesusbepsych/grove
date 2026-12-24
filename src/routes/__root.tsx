import { createRootRoute, HeadContent, Link, Outlet, Scripts, useRouter } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useLayoutEffect, useState } from "react";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { ClockProvider } from "@/components/grove/clock";
import { LiveStatusProvider } from "@/lib/grove/use-bot-live-status";
import { GroveMotionProvider } from "@/components/grove/bot-motion-ui";
import { Shell } from "@/components/grove/shell";
import { installImmediateRouteCommit, type ImmediateCommitRouter } from "@/lib/grove/immediate-route-commit";
import appCss from "../styles.css?url";

const asset = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\//, "")}`;

const APP_NAME = "Grove";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      { name: "description", content: "A calm calendar for your bots, your days, and how full they feel." },
      { name: "theme-color", content: "#F3EEE4" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: asset("/favicon.svg") },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,560;9..144,650&family=Outfit:wght@400;500;600&display=swap",
      },
      { rel: "manifest", href: asset("/__grok/manifest.webmanifest") },
      { rel: "apple-touch-icon", href: asset("/__grok/icon-180.png") },
    ],
  }),
  component: RootComponent,
  notFoundComponent: NotFound,
});

function ImmediateRouteCommit() {
  const router = useRouter();
  // Transitioner reassigns startTransition while rendering, so reinstall after each paint.
  useLayoutEffect(() => {
    installImmediateRouteCommit(router as ImmediateCommitRouter);
  });
  return null;
}

function RootComponent() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
      }),
  );
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <ImmediateRouteCommit />
        <AuthProvider>
          <QueryClientProvider client={client}>
            <ClockProvider>
              <LiveStatusProvider>
                <GroveMotionProvider>
                  <Outlet />
                </GroveMotionProvider>
              </LiveStatusProvider>
            </ClockProvider>
          </QueryClientProvider>
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  );
}

function NotFound() {
  return (
    <Shell>
      <div className="mx-auto max-w-md rounded-3xl bg-paper p-6 shadow-card">
        <h1 className="font-display text-4xl">Not found</h1>
        <p className="mt-2 text-sm text-mute">That page isn't in Grove. The calendar is still here.</p>
        <Link to="/" className="mt-4 inline-flex h-11 items-center rounded-full bg-teal px-4 text-sm font-medium text-paper">
          Back to the calendar
        </Link>
      </div>
    </Shell>
  );
}
