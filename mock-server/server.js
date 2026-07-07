// mock-server/server.js
//
// ESP32 하드웨어가 준비되기 전, 프론트엔드를 먼저 개발/테스트하기 위한 가짜 서버.
// ESP32가 나중에 실제로 내려줄 JSON과 "완전히 동일한 형태"로 응답한다.
// 즉, 이 서버로 프론트를 다 만들어두면 ESP32만 꽂아도 그대로 동작해야 한다.
//
// 실행: node mock-server/server.js
// 접속: http://localhost:3001/data

import http from "node:http";

const PORT = 3001;

// ---- 상태값 (서버가 켜져있는 동안 누적됨) ----
const startTime = Date.now();
let detectionCount = 0;
let toeWalkingSampleCount = 0; // R>2 연속 지속 샘플 카운트 (0.5초 = 5샘플 흉내)
let isDetected = false;
let normalTimeMs = 0; // 성공률 계산용: 정상 보행(R<=1.3) 상태였던 누적 시간
let lastTickTime = Date.now();

// 최근 압력비(R) 히스토리를 그래프용으로 저장 (최근 60개 포인트만 유지)
const ratioHistory = [];
const MAX_HISTORY = 60;

function randomWalk(prev, min, max, step) {
  const next = prev + (Math.random() - 0.5) * step;
  return Math.max(min, Math.min(max, next));
}

// 앞꿈치/뒤꿈치 압력을 랜덤하게 흔들면서, 가끔 Toe Walking 패턴(R>2)을 만들어낸다.
let toeLeft = 60, toeRight = 65, midLeft = 40, midRight = 42, heelLeft = 80, heelRight = 78;

function tick() {
  const now = Date.now();
  const dt = now - lastTickTime;
  lastTickTime = now;

  // 압력값 랜덤 워크 (0~100 스케일, 실제 ADC 0~4095를 0~100으로 정규화했다고 가정)
  toeLeft = randomWalk(toeLeft, 30, 95, 8);
  toeRight = randomWalk(toeRight, 30, 95, 8);
  midLeft = randomWalk(midLeft, 20, 60, 5);
  midRight = randomWalk(midRight, 20, 60, 5);
  heelLeft = randomWalk(heelLeft, 40, 95, 8);
  heelRight = randomWalk(heelRight, 40, 95, 8);

  const pFore = toeLeft + toeRight;
  const pHeel = heelLeft + heelRight;
  const ratioR = pFore / pHeel;

  // 판별 알고리즘 (보고서 2.3.1 동일 로직: R>2가 5샘플=0.5초 이상 지속되면 감지)
  if (ratioR > 2) {
    toeWalkingSampleCount++;
    if (toeWalkingSampleCount >= 5 && !isDetected) {
      isDetected = true;
      detectionCount++;
    }
  } else {
    toeWalkingSampleCount = 0;
    if (ratioR <= 1.3) {
      isDetected = false;
      normalTimeMs += dt; // 정상 보행 시간 누적 (성공률 계산용)
    }
  }

  ratioHistory.push({ t: now, ratioR: Number(ratioR.toFixed(2)), toeSum: Math.round(pFore) });
  if (ratioHistory.length > MAX_HISTORY) ratioHistory.shift();
}

setInterval(tick, 100); // 0.1초(10Hz) — 보고서 샘플링 속도와 동일

function buildPayload() {
  const wearTimeSec = Math.floor((Date.now() - startTime) / 1000);
  // 성공률 = 정상 보행 시간 비율 (팀 확정 전까지의 임시 정의 — 필요시 계산식 교체)
  const successRate = wearTimeSec > 0 ? Math.min(100, Math.round((normalTimeMs / 1000 / wearTimeSec) * 100)) : 100;

  return {
    pressure: {
      toeLeft: Math.round(toeLeft),
      toeRight: Math.round(toeRight),
      midLeft: Math.round(midLeft),
      midRight: Math.round(midRight),
      heelLeft: Math.round(heelLeft),
      heelRight: Math.round(heelRight),
    },
    ratioR: Number((( toeLeft + toeRight) / (heelLeft + heelRight)).toFixed(2)),
    toeWalkingDetected: isDetected,
    detectionCount,
    wearTimeSec,
    successRate,
    history: ratioHistory, // 그래프용 최근 60개 샘플
  };
}

const server = http.createServer((req, res) => {
  // CORS 허용 (개발 중 vite dev server(다른 포트)에서 fetch 가능하도록)
  res.setHeader("Access-Control-Allow-Origin", "*");

  if (req.url === "/data") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(buildPayload()));
    return;
  }

  res.writeHead(404);
  res.end("Not found. Try /data");
});

server.listen(PORT, () => {
  console.log(`Mock ESP32 server running at http://localhost:${PORT}/data`);
});
