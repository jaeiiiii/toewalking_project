# Toe Walking 교정 대시보드

Toe Walking 감지 스마트 인솔의 실시간 웹 대시보드.

## 구조

```
src/                    프론트엔드 (React + Vite + recharts)
  hooks/useInsoleData.js  데이터 소스(mock 서버 or ESP32)를 폴링하는 훅
  App.jsx                 대시보드 화면
mock-server/            ESP32 없이 개발/테스트하기 위한 가짜 서버
firmware/               실제 ESP32에 올리는 펌웨어 (Arduino IDE)
```

## 개발 중 (하드웨어 없이 화면 작업할 때)

터미널 2개 필요:

```bash
# 터미널 1: 가짜 데이터 서버
npm run mock

# 터미널 2: 프론트 개발 서버
npm run dev
```

`src/hooks/useInsoleData.js`의 `DATA_SOURCE_URL`이 `http://localhost:3001/data`를 보고 있으면 정상.

## 실제 ESP32 연결 (발표 당일)

1. `firmware/esp32_dashboard/esp32_dashboard.ino`를 Arduino IDE로 열어서 ESP32에 업로드
   - 라이브러리 매니저에서 `ArduinoJson` 설치 필요
2. ESP32가 만든 WiFi(`ToeWalking_Insole`)에 노트북/PC를 연결
3. `src/hooks/useInsoleData.js`에서 `DATA_SOURCE_URL`을
   `http://192.168.4.1/data` 로 변경
4. `npm run dev`로 대시보드 실행 (mock 서버는 끄기)

mock 서버와 ESP32 펌웨어는 완전히 동일한 JSON 구조로 응답하므로,
URL 한 줄만 바꾸면 화면 코드 수정 없이 바로 실제 데이터로 전환된다.

## JSON 응답 스키마

```json
{
  "pressure": {
    "toeLeft": 78, "toeRight": 88,
    "midLeft": 45, "midRight": 50,
    "heelLeft": 94, "heelRight": 69
  },
  "ratioR": 1.8,
  "toeWalkingDetected": false,
  "detectionCount": 47,
  "wearTimeSec": 11520,
  "successRate": 95,
  "history": [{ "ratioR": 1.2, "toeSum": 119 }, ...]
}
```

> `successRate`(교정 성공률) 계산식은 보고서에 명시되어 있지 않아 임시로
> "전체 착용시간 중 정상 보행(R≤1.3) 상태였던 시간 비율"로 구현함.
> 팀 회의에서 다른 정의로 확정되면 `mock-server/server.js`와
> `firmware/esp32_dashboard/esp32_dashboard.ino`의 `successRate` 계산 부분만 수정하면 됨.
