import { useState } from "react";
import { useGrove } from "@/lib/grove/store";
import type { BotRole } from "@/lib/grove/types";
import { Button, Field, fieldClass } from "./ui";

const ROLES: { id: BotRole; label: string }[] = [
  { id: "research", label: "Research" },
  { id: "writing", label: "Writing" },
  { id: "ops", label: "Ops" },
  { id: "wellness", label: "Wellness" },
  { id: "creative", label: "Creative" },
];

export function ConnectDialog({ onClose }: { onClose: () => void }) {
  const connectBot = useGrove((state) => state.connectBot);
  const [name, setName] = useState("");
  const [grokId, setGrokId] = useState("");
  const [role, setRole] = useState<BotRole>("research");
  const [since, setSince] = useState(() => {
    const date = new Date();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/30 px-4 py-6 sm:items-center" onClick={onClose}>
      <form
        className="w-full max-w-md rounded-3xl bg-paper p-5 shadow-card"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          const created = new Date(`${since}T08:00:00`);
          connectBot({
            name,
            grokId,
            role,
            createdAt: Number.isNaN(created.getTime()) ? new Date().toISOString() : created.toISOString(),
          });
          onClose();
        }}
      >
        <h2 className="font-display text-3xl">Connect a bot</h2>
        <p className="mt-1 text-sm text-mute">
          Link one you already run. Grove pulls a starter schedule for the role — you confirm any later changes. Prompts stay put.
        </p>
        <div className="mt-4 space-y-3">
          <Field label="Name">
            <input className={fieldClass} value={name} onChange={(event) => setName(event.target.value)} required placeholder="Pip" />
          </Field>
          <Field label="Grok bot id, if you have one">
            <input className={fieldClass} value={grokId} onChange={(event) => setGrokId(event.target.value)} placeholder="optional" />
          </Field>
          <Field label="With you since">
            <input className={fieldClass} type="date" value={since} onChange={(event) => setSince(event.target.value)} required />
          </Field>
          <div>
            <p className="mb-2 text-sm text-mute">Role</p>
            <div className="flex flex-wrap gap-2">
              {ROLES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={role === item.id}
                  onClick={() => setRole(item.id)}
                  className={
                    role === item.id
                      ? "h-10 rounded-full bg-teal px-3 text-sm text-paper"
                      : "h-10 rounded-full bg-cream px-3 text-sm text-ink"
                  }
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="mt-5 flex gap-2">
          <Button type="submit" disabled={!name.trim()}>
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
