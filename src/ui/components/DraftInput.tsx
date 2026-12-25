import { useState } from 'react';
import type { InputHTMLAttributes } from 'react';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
  readonly value: string;
  readonly maxLength: number;
  readonly onCommit: (value: string) => void;
}

/** A text input that commits its trimmed text on blur or Enter. */
export function DraftInput({ value, maxLength, onCommit, ...rest }: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = (): void => {
    if (draft === null) return;
    const next = draft.trim().slice(0, maxLength);
    setDraft(null);
    if (next !== value) onCommit(next);
  };
  return (
    <input
      {...rest}
      type="text"
      maxLength={maxLength}
      value={draft ?? value}
      onFocus={() => setDraft(value)}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === 'Escape') {
          // Reverts but keeps focus, so Tab still moves to the next control.
          e.preventDefault();
          e.stopPropagation();
          setDraft(value);
        }
      }}
    />
  );
}
