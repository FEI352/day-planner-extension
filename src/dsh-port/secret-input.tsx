/**
 * Controlled secret input with a transient reveal toggle.
 *
 * The reveal state lives in component state only: it is never written to
 * chrome.storage and resets whenever the field unmounts (modal close / panel
 * reopen / reload). Toggling never submits a form, never blurs the input and
 * never touches the value.
 */
import { useId, useState, type ChangeEvent, type CSSProperties } from "react";

const EYE = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EYE_OFF = (
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2 2l20 20" />
    <path d="M6.7 6.7A10.9 10.9 0 0 0 2.5 12S6 18.5 12 18.5a10.7 10.7 0 0 0 4.3-.9" />
    <path d="M9.9 5.8A10.6 10.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a18 18 0 0 1-3 4" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
  </svg>
);

export interface SecretInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  id?: string;
  autoComplete?: string;
  style?: CSSProperties;
  /** Optional aria-label for the input itself. */
  label?: string;
}

export function SecretInput({
  value,
  onChange,
  placeholder,
  className,
  id,
  autoComplete = "off",
  style,
  label,
}: SecretInputProps) {
  const [revealed, setRevealed] = useState(false);
  const generatedId = useId();
  const inputId = id ?? `secret-${generatedId}`;

  return (
    <span className="dp-secret">
      <input
        id={inputId}
        className={className}
        style={style}
        type={revealed ? "text" : "password"}
        value={value}
        onChange={(event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        spellCheck={false}
        aria-label={label}
      />
      <button
        type="button"
        className="dp-secret-toggle"
        aria-label={revealed ? "隐藏密码" : "显示密码"}
        aria-pressed={revealed}
        title={revealed ? "隐藏密码" : "显示密码"}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setRevealed((previous) => !previous);
        }}
      >
        {revealed ? EYE_OFF : EYE}
      </button>
    </span>
  );
}

/** Options-page flavour: keeps the existing label + field layout. */
export function SecretField({
  id,
  label,
  value,
  placeholder,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="op-field">
      <label htmlFor={id}>{label}</label>
      <SecretInput id={id} className="op-input" value={value} placeholder={placeholder} onChange={onChange} label={label} />
    </div>
  );
}
