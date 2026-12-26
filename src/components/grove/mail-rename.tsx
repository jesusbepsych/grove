import { useEffect, useRef, useState } from "react";
import {
  MAIL_CHARACTER_NAME_MAX,
  defaultMailCharacterName,
  parseMailCharacterName,
} from "@/lib/grove/mail-character-name";
import type { MailPersona } from "@/lib/grove/mail";
import { useEscape } from "./ui";

export function MailRenameEditor({
  persona,
  currentName,
  align,
  onSave,
  onReset,
  onCancel,
}: {
  persona: MailPersona;
  currentName: string;
  align: "start" | "center" | "end";
  onSave: (name: string) => void;
  onReset: () => void;
  onCancel: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(currentName);
  const [hint, setHint] = useState("");
  const closed = useRef(false);

  useEscape(true, () => {
    closed.current = true;
    onCancel();
  });

  useEffect(() => {
    const node = inputRef.current;
    if (!node) return;
    node.focus();
    node.select();
  }, []);

  function commit(next: string) {
    if (closed.current) return;
    const parsed = parseMailCharacterName(next);
    if (!parsed.ok) {
      setHint(parsed.error);
      inputRef.current?.focus();
      return;
    }
    closed.current = true;
    onSave(parsed.name);
  }

  return (
    <form
      className="mail-rename"
      data-mail-rename={persona}
      data-align={align}
      onSubmit={(event) => {
        event.preventDefault();
        commit(value);
      }}
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <label className="mail-rename-label" htmlFor={`mail-rename-${persona}`}>
        Rename courier
      </label>
      <input
        ref={inputRef}
        id={`mail-rename-${persona}`}
        className="mail-rename-input"
        value={value}
        maxLength={MAIL_CHARACTER_NAME_MAX}
        autoComplete="off"
        spellCheck={false}
        aria-label={`Rename ${defaultMailCharacterName(persona)}`}
        data-mail-rename-input={persona}
        onChange={(event) => {
          setValue(event.target.value);
          if (hint) setHint("");
        }}
        onBlur={() => {
          window.setTimeout(() => {
            if (closed.current) return;
            if (document.activeElement?.closest(`[data-mail-rename="${persona}"]`)) return;
            commit(value);
          }, 0);
        }}
      />
      {hint ? (
        <p className="mail-rename-hint" data-mail-rename-hint="true">
          {hint}
        </p>
      ) : null}
      <button
        type="button"
        className="mail-rename-reset"
        data-mail-rename-reset={persona}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          closed.current = true;
          onReset();
        }}
      >
        Reset to default
      </button>
    </form>
  );
}
