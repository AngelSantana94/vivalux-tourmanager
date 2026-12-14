import { useEffect, useState } from "react";
import {
  fetchOpenTicketsCount,
  subscribeTickets,
} from "./services/support.adapter";

// Nº de tickets pendientes de coordinación, en tiempo real. Lo usa la
// insignia de la entrada "Tickets" del Sidebar.
export function useOpenTicketsCount(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => fetchOpenTicketsCount().then((v) => alive && setN(v));
    load();
    const off = subscribeTickets(load);
    return () => {
      alive = false;
      off();
    };
  }, []);
  return n;
}
