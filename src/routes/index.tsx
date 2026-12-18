import { createFileRoute } from "@tanstack/react-router";
import { CalendarBoard } from "@/components/grove/calendar-board";
import { useNow } from "@/components/grove/clock";
import { Shell } from "@/components/grove/shell";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  const now = useNow();
  return (
    <Shell showViewToggle>
      {now ? <CalendarBoard now={now} /> : <BoardSkeleton />}
    </Shell>
  );
}

function BoardSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-24 rounded-3xl bg-paper shadow-card" />
      <div className="h-16 rounded-3xl bg-paper shadow-card" />
      <div className="h-96 rounded-3xl bg-paper shadow-card" />
    </div>
  );
}
