import { useEffect, useState } from "react";

const clearAfterMs = 5000;

interface Props {
  id: number;
  text: string;
}

export default function Announcer({ id, text }: Props) {
  const [clearedId, setClearedId] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => setClearedId(id), clearAfterMs);
    return () => clearTimeout(timer);
  }, [id]);

  return (
    <div role="status" className="visually-hidden">
      {id !== clearedId && <p key={id}>{text}</p>}
    </div>
  );
}
