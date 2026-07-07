import { useEffect, useRef, useState } from "react";

// 개발 중에는 mock 서버(localhost:3001), 실제 발표 때는 ESP32 AP 주소(192.168.4.1)로 바꾼다.
// .env 파일 없이 가장 단순하게 상수로 관리 (발표 직전에 이 한 줄만 바꾸면 됨)
export const DATA_SOURCE_URL = "http://localhost:3001/data";
// 실제 ESP32 연결 시: export const DATA_SOURCE_URL = "http://192.168.4.1/data";

const POLL_INTERVAL_MS = 200; // 0.1초 데이터를 200ms마다 가져오면 체감상 충분히 실시간

export function useInsoleData(url = DATA_SOURCE_URL) {
  const [data, setData] = useState(null);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState(null);
  const timerRef = useRef(null);

  useEffect(() => {
    let cancelled = false;

    async function fetchOnce() {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!cancelled) {
          setData(json);
          setIsConnected(true);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setIsConnected(false);
          setError(err.message);
        }
      }
    }

    fetchOnce();
    timerRef.current = setInterval(fetchOnce, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(timerRef.current);
    };
  }, [url]);

  return { data, isConnected, error };
}
