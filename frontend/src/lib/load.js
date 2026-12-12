import { useCallback, useEffect, useRef, useState } from "react";
import { useAccount } from "./account";

/** Loads private data. Returns `data` (null until ready), `error` and `reload`. */
export function useLoad(load) {
  const { forget } = useAccount();
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const latest = useRef(0);

  const reload = useCallback(() => {
    const current = ++latest.current; // a slow, older answer must not replace a newer one
    setError(false);
    return load().then(
      (result) => current === latest.current && setData(result),
      (problem) => {
        if (problem.status === 401) forget();
        else if (current === latest.current) setError(true);
      }
    );
  }, [load, forget]);

  useEffect(() => {
    setData(null);
    reload();
    return () => {
      latest.current += 1;
    };
  }, [reload]);

  return { data, error, reload };
}
