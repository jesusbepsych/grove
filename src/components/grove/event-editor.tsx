import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Field } from "@/components/grove/ui";
import { cn } from "@/lib/cn";
import { deleteCalendarEvent, saveCalendarEvent } from "@/lib/grove/calendar.functions";
import {
  GOOGLE_EVENT_COLOR_IDS,
  GOOGLE_EVENT_COLOR_NAMES,
  GOOGLE_EVENT_COLORS,
  addCalendarDays,
} from "@/lib/grove/google-calendar";
import { useGrove } from "@/lib/grove/store";
import type { GEvent } from "@/lib/grove/types";

export type EditorState =
  | { mode: "create"; date: string; title?: string; description?: string }
  | { mode: "edit"; event: GEvent };

export function EventEditor({ state, onClose }: { state: EditorState; onClose: () => void }) {
  const calendars = useGrove((store) => store.remoteCalendars);
  const client = useQueryClient();
  const event = state.mode === "edit" ? state.event : null;
  const [title, setTitle] = useState(event?.title ?? (state.mode === "create" ? state.title ?? "" : ""));
  const [calendarId, setCalendarId] = useState(event?.calendarId ?? calendars[0]?.id ?? "primary");
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [start, setStart] = useState(initialStart(state));
  const [end, setEnd] = useState(initialEnd(state));
  const [location, setLocation] = useState(event?.location ?? "");
  const [description, setDescription] = useState(event?.description ?? (state.mode === "create" ? state.description ?? "" : ""));
  const [colorId, setColorId] = useState(event?.colorId ?? "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!calendarId && calendars[0]?.id) setCalendarId(calendars[0].id);
  }, [calendarId, calendars]);

  async function save() {
    setSaving(true);
    setError("");
    try {
      await saveCalendarEvent({
        data: {
          id: event?.id,
          title,
          calendarId,
          allDay,
          start: allDay ? start.slice(0, 10) : new Date(start).toISOString(),
          end: allDay ? exclusiveEnd(start.slice(0, 10), end.slice(0, 10)) : new Date(end).toISOString(),
          location,
          description,
          colorId: colorId || null,
        },
      });
      await client.invalidateQueries({ queryKey: ["gcal"] });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save that event.");
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    if (!event) return;
    setSaving(true);
    setError("");
    try {
      await deleteCalendarEvent({
        data: {
          id: event.id,
          calendarId: event.calendarId ?? calendarId,
          title: event.title,
          allDay: event.allDay,
          start: event.start,
          end: event.end,
        },
      });
      await client.invalidateQueries({ queryKey: ["gcal"] });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't delete that event.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/20 p-3 sm:items-center" role="presentation">
      <form
        className="max-h-[min(90vh,42rem)] w-full max-w-md overflow-y-auto rounded-3xl bg-paper p-5 shadow-card"
        data-event-editor="true"
        onSubmit={(submit) => {
          submit.preventDefault();
          void save();
        }}
      >
        <h2 className="font-display text-2xl">{event ? "Edit event" : "New event"}</h2>
        <div className="mt-4 space-y-3">
          <Field label="Title">
            <input className="h-11 w-full rounded-2xl bg-cream px-3 text-ink" value={title} onChange={(change) => setTitle(change.target.value)} required />
          </Field>
          <Field label="Calendar">
            <select className="h-11 w-full rounded-2xl bg-cream px-3 text-ink" value={calendarId} onChange={(change) => setCalendarId(change.target.value)}>
              {(calendars.length ? calendars : [{ id: "primary", summary: "Primary" }]).map((calendar) => (
                <option key={calendar.id} value={calendar.id}>{calendar.summary}</option>
              ))}
            </select>
          </Field>
          <fieldset className="block text-sm text-mute" data-event-color-picker="true">
            <legend className="mb-1">Color</legend>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Event color">
              <button
                type="button"
                aria-label="Default"
                aria-pressed={colorId === ""}
                onClick={() => setColorId("")}
                className={cn(
                  "relative size-8 rounded-full border border-line bg-cream",
                  colorId === "" && "ring-2 ring-ink ring-offset-2 ring-offset-paper",
                )}
              >
                <span className="absolute inset-[9px] rounded-full border border-dashed border-mute" aria-hidden="true" />
              </button>
              {GOOGLE_EVENT_COLOR_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-label={GOOGLE_EVENT_COLOR_NAMES[id]}
                  aria-pressed={colorId === id}
                  onClick={() => setColorId(id)}
                  className={cn(
                    "size-8 rounded-full border border-ink/15",
                    colorId === id && "ring-2 ring-ink ring-offset-2 ring-offset-paper",
                  )}
                  style={{ backgroundColor: GOOGLE_EVENT_COLORS[id] }}
                />
              ))}
            </div>
            <p className="mt-1.5 text-xs text-mute">Applies to all events with this title</p>
          </fieldset>
          <label className="flex items-center gap-2 text-sm text-ink">
            <input type="checkbox" checked={allDay} onChange={(change) => setAllDay(change.target.checked)} />
            All day
          </label>
          <Field label={allDay ? "Start date" : "Starts"}>
            <input
              className="h-11 w-full rounded-2xl bg-cream px-3 text-ink"
              type={allDay ? "date" : "datetime-local"}
              value={allDay ? start.slice(0, 10) : start}
              onChange={(change) => setStart(change.target.value)}
              required
            />
          </Field>
          <Field label={allDay ? "End date" : "Ends"}>
            <input
              className="h-11 w-full rounded-2xl bg-cream px-3 text-ink"
              type={allDay ? "date" : "datetime-local"}
              value={allDay ? end.slice(0, 10) : end}
              onChange={(change) => setEnd(change.target.value)}
              required
            />
          </Field>
          <Field label="Location">
            <input className="h-11 w-full rounded-2xl bg-cream px-3 text-ink" value={location} onChange={(change) => setLocation(change.target.value)} />
          </Field>
          <Field label="Notes">
            <textarea className="min-h-20 w-full rounded-2xl bg-cream px-3 py-2 text-ink" value={description} onChange={(change) => setDescription(change.target.value)} />
          </Field>
        </div>
        {error ? <p className="mt-3 text-sm text-clay">{error}</p> : null}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {event ? (
            <Button variant="danger" disabled={saving} onClick={() => void remove()}>
              Delete
            </Button>
          ) : null}
          <Button variant="quiet" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={saving || !title.trim()}>{saving ? "Saving" : "Save"}</Button>
        </div>
      </form>
    </div>
  );
}

function initialStart(state: EditorState): string {
  if (state.mode === "edit") return state.event.allDay ? state.event.start.slice(0, 10) : toLocalInput(state.event.start);
  return `${state.date}T09:00`;
}

function initialEnd(state: EditorState): string {
  if (state.mode === "edit") {
    if (state.event.allDay) return inclusiveEnd(state.event.start, state.event.end);
    return toLocalInput(state.event.end);
  }
  return `${state.date}T10:00`;
}

function inclusiveEnd(start: string, end: string): string {
  const startDay = start.slice(0, 10);
  const endDay = end.slice(0, 10);
  if (endDay > startDay) return addCalendarDays(endDay, -1);
  return startDay;
}

function exclusiveEnd(startDay: string, inclusive: string): string {
  const last = inclusive >= startDay ? inclusive : startDay;
  return addCalendarDays(last, 1);
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso.slice(0, 16);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
