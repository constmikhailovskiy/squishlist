import { useState } from "react";
import { Route, Routes } from "react-router-dom";
import { Landing } from "./components/Landing";
import { Recover } from "./components/Recover";
import { OwnerPage } from "./components/OwnerPage";
import { SharePage } from "./components/SharePage";

const KEY_IN_HASH = /^#k=([A-Za-z0-9_-]{43})$/;

export function App() {
  const [hashKey, setHashKey] = useState(() => KEY_IN_HASH.exec(location.hash)?.[1] ?? null);
  if (hashKey) return <Recover hashKey={hashKey} onDone={() => setHashKey(null)} />;
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/me" element={<OwnerPage />} />
      <Route path="/l/:shareId" element={<SharePage />} />
      <Route path="*" element={<Landing />} />
    </Routes>
  );
}
