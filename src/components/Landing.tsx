import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError } from "../lib/api";
import { ensureDeviceKey, getDeviceKey } from "../lib/device";
import { copy } from "../copy";
import { Ring } from "./Ring";

export function Landing() {
  const navigate = useNavigate();
  const [hasList, setHasList] = useState<boolean | null>(getDeviceKey() ? null : false);
  const [invite, setInvite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!getDeviceKey()) return;
    api.myList().then(() => setHasList(true), () => setHasList(false));
  }, []);

  async function start(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!ensureDeviceKey()) return setError(copy.noStorage);
    setBusy(true);
    try {
      await api.createList(invite.trim());
      navigate("/me");
    } catch (err) {
      setError(err instanceof ApiError && err.status === 403 ? copy.inviteWrong : copy.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="landing">
      <Ring />
      <h1 className="title">{copy.appName}</h1>
      <p className="note lead">{copy.landingLine}</p>
      {hasList === true && (
        <Link className="button primary" to="/me">
          {copy.openMine}
        </Link>
      )}
      {hasList === false && (
        <form className="invite" onSubmit={start}>
          <label htmlFor="invite">{copy.inviteLabel}</label>
          <div className="row">
            <input id="invite" value={invite} onChange={(e) => setInvite(e.target.value)} autoComplete="off" required />
            <button className="primary" type="submit" disabled={busy}>
              {copy.startMine}
            </button>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
        </form>
      )}
    </main>
  );
}
