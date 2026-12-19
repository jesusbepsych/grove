import { useState } from "react";
import { useGrove } from "@/lib/grove/store";
import { Button, Field, fieldClass, useEscape } from "./ui";

export function ConnectDialog({ onClose }: { onClose: () => void }) {
  const connectBot = useGrove((state) => state.connectBot);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  useEscape(true, onClose);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 px-4 py-6 sm:items-center" onClick={onClose}>
      <form
        className="w-full max-w-md rounded-3xl bg-paper p-5 shadow-card"
        role="dialog"
        aria-label="Connect a bot"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          const result = connectBot(query);
          if (!result.ok) {
            setError(
              result.reason === "duplicate"
                ? "That bot is already on the roster."
                : "Enter a name or id.",
            );
            return;
          }
          onClose();
        }}
      >
        <h2 className="font-display text-3xl">Connect a bot</h2>
        <p className="mt-1 text-sm text-mute">
          Enter a name or id. A known companion brings their schedule and the day they started. There is no live Grok Bot bridge yet — an unknown name gets a placeholder schedule on this device, and the same id cannot be added twice.
        </p>
        <div className="mt-4">
          <Field label="Name or bot id">
            <input
              className={fieldClass}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setError("");
              }}
              required
              placeholder="Pip or pip"
              autoFocus
            />
          </Field>
          {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
        </div>
        <div className="mt-5 flex gap-2">
          <Button type="submit" disabled={!query.trim()}>
            Connect
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </div>
  );
}
