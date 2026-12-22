import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getDeviceKey, setDeviceKey } from "../lib/device";
import { copy } from "../copy";
import { Ring } from "./Ring";

/** Ключ з #k= у адресі: прибираємо його з адреси, зберігаємо (питаємо, якщо тут уже інший), ведемо до свого списку. */
export function Recover({ hashKey, onDone }: { hashKey: string; onDone?: () => void }) {
  const navigate = useNavigate();
  const current = getDeviceKey();
  const [ask, setAsk] = useState(current !== null && current !== hashKey);

  const finish = (go: boolean) => {
    try {
      history.replaceState(null, "", location.pathname + location.search);
    } catch {
      /* адреса лишиться з ключем — не страшно, він і так у цьому браузері */
    }
    onDone?.();
    if (go) navigate("/me");
  };

  useEffect(() => {
    if (ask) return;
    try {
      setDeviceKey(hashKey);
    } catch {
      /* немає сховища: просто відкриваємо, сервер скаже 401 */
    }
    finish(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);

  if (!ask) return null;
  return (
    <main className="landing">
      <Ring />
      <p className="note lead">{copy.replaceKeyWarning}</p>
      <div className="row">
        <button className="primary" onClick={() => setAsk(false)}>
          {copy.replaceKey}
        </button>
        <button onClick={() => finish(false)}>{copy.cancel}</button>
      </div>
    </main>
  );
}
