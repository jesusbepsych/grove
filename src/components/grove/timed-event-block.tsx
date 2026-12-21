import { cn } from "@/lib/cn";
import {
  BLOCK_PAD_Y_PX,
  eventShowsLocation,
  eventShowsTime,
  eventTitleLineClamp,
} from "@/lib/grove/hours";
import { formatMinutesRange } from "@/lib/grove/model";
import { eventBlockPaint, type TimedEventSpan } from "@/lib/grove/week-layout";

export function TimedEventBlock({
  event,
  top,
  height,
  left,
  width,
  titleInset = 0,
  onOpen,
}: {
  event: TimedEventSpan;
  top: number;
  height: number;
  left: string;
  width: string;
  titleInset?: number;
  onOpen: () => void;
}) {
  const paint = eventBlockPaint(event.color);
  const clamp = eventTitleLineClamp(height);
  const showTime = eventShowsTime(height);
  const showLocation = Boolean(event.location) && eventShowsLocation(height);
  const timeLabel = formatMinutesRange(event.start, event.end);

  return (
    <button
      type="button"
      className="week-event timed-event-block absolute z-20 overflow-hidden rounded-md border text-left shadow-sm"
      data-timed-event="true"
      data-event-id={event.id}
      data-event-start={String(event.start)}
      data-event-end={String(event.end)}
      data-event-height={String(Math.round(height))}
      title={`${event.title} · ${timeLabel}${event.location ? ` · ${event.location}` : ""}`}
      style={{
        top,
        height,
        left,
        width,
        backgroundColor: paint.background,
        borderColor: paint.border,
        paddingTop: BLOCK_PAD_Y_PX,
        paddingBottom: BLOCK_PAD_Y_PX,
      }}
      onClick={(click) => {
        click.stopPropagation();
        onOpen();
      }}
    >
      <span
        className="absolute inset-y-0 left-0 w-[3px]"
        data-spine="true"
        style={{ backgroundColor: paint.spine }}
        aria-hidden="true"
      />
      <span
        className="flex h-full min-w-0 flex-col justify-start pl-2"
        style={{ paddingRight: Math.max(6, titleInset) }}
      >
        <span
          className={cn(
            "min-w-0 font-medium text-ink",
            clamp === 1 ? "week-title-line" : clamp === 2 ? "week-title-wrap" : "week-title-wrap-3",
          )}
        >
          {event.title}
        </span>
        {showTime ? (
          <span className="mt-0.5 truncate text-[11px] leading-4 text-mute" data-event-time="true">
            {timeLabel}
          </span>
        ) : null}
        {showLocation ? (
          <span className="truncate text-[11px] leading-4 text-mute" data-event-location="true">
            {event.location}
          </span>
        ) : null}
      </span>
    </button>
  );
}
