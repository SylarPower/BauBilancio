import { useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import { CalendarDays } from "lucide-react";
import { displayDate } from "./presentation";
export function parseDisplayDate(value: string) {
  if (!value) return "";
  let iso = value;
  const match = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/.exec(value);
  if (match) {
    const year =
      match[3].length === 4
        ? match[3]
        : (Number(match[3]) >= 70 ? "19" : "20") + match[3];
    iso = `${year}-${match[2]}-${match[1]}`;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = new Date(iso + "T12:00:00Z");
  return Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === iso
    ? iso
    : null;
}
export default function DateInput({
  value,
  defaultValue,
  onChange,
  name,
  min,
  max,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  const initial = String(value ?? defaultValue ?? "");
  const [text, setText] = useState(displayDate(initial)),
    [iso, setIso] = useState(initial);
  const visible = useRef<HTMLInputElement>(null),
    picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (value !== undefined) {
      setText(displayDate(String(value)));
      setIso(String(value));
      visible.current?.setCustomValidity("");
    }
  }, [value]);
  function update(raw: string) {
    const parsed = parseDisplayDate(raw);
    setText(raw);
    const valid =
      parsed !== null &&
      (!parsed ||
        ((!min || parsed >= String(min)) && (!max || parsed <= String(max))));
    visible.current?.setCustomValidity(
      valid ? "" : "Inserisci una data valida nel formato gg/mm/aa.",
    );
    if (valid) {
      setIso(parsed!);
      onChange?.({
        target: { value: parsed },
        currentTarget: { value: parsed },
      } as React.ChangeEvent<HTMLInputElement>);
      if (parsed) setText(displayDate(parsed));
    }
  }
  return (
    <span className="date-input">
      <input
        {...props}
        ref={visible}
        type="text"
        inputMode="numeric"
        placeholder="gg/mm/aa"
        value={text}
        onChange={(e) => update(e.target.value)}
      />
      {name && <input type="hidden" name={name} value={iso} />}
      <span className="date-picker-button">
        <CalendarDays size={17} aria-hidden="true" />
        <input
          ref={picker}
          type="date"
          aria-label={`Calendario ${props["aria-label"] || name || "data"}`}
          value={iso}
          min={min}
          max={max}
          onChange={(e) => update(e.target.value)}
        />
      </span>
    </span>
  );
}
