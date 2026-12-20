import { useState } from "react";
import { copy } from "../copy";

export function CopyField({ id, label, help, value }: { id: string; label: string; help: string; value: string }) {
  const [done, setDone] = useState(false);
  async function doCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch {
      (document.getElementById(id) as HTMLInputElement | null)?.select();
    }
  }
  return (
    <section className="panel">
      <label htmlFor={id}>{label}</label>
      <p className="help">{help}</p>
      <div className="row">
        <input id={id} readOnly value={value} onFocus={(e) => e.currentTarget.select()} />
        <button onClick={doCopy}>{done ? copy.copied : copy.copyLink}</button>
      </div>
    </section>
  );
}
