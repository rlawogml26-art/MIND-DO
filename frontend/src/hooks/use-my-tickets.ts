import type { MyTicket } from "@mind-do/shared";
import { useEffect, useState } from "react";
import { ApiError, getMyTickets } from "../lib/api";

export function useMyTickets(enabled = true) {
  const [tickets, setTickets] = useState<MyTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setLoading(true);
    setFailed(false);
    void getMyTickets()
      .then((result) => {
        if (active) setTickets(result.tickets);
      })
      .catch((error: unknown) => {
        if (active) {
          if (error instanceof ApiError && error.status === 401) setTickets([]);
          setFailed(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt, enabled]);

  return {
    tickets,
    loading,
    failed,
    reload: () => {
      setLoading(true);
      setFailed(false);
      setAttempt((value) => value + 1);
    },
  };
}
