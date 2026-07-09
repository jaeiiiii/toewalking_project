// esp32_dashboard.ino
//
// Toe Walking 스마트 인솔 - ESP32 백엔드 펌웨어
// WiFi AP 모드로 동작하며, /data 엔드포인트로 mock-server/server.js와
// "완전히 동일한 JSON 스키마"를 응답한다. (프론트는 코드 수정 없이 그대로 사용 가능)
//
// 필요한 라이브러리 (Arduino IDE > 라이브러리 매니저에서 설치):
//   - ArduinoJson (by Benoit Blanchon)
//   - WiFi, WebServer는 ESP32 보드 패키지에 기본 포함
//
// 배치 (보고서 2.3.3 기준):
//   FSR1(앞꿈치 좌) GPIO32   FSR2(앞꿈치 우) GPIO33
//   FSR3(중족 좌)   GPIO34   FSR4(중족 우)   GPIO35
//   FSR5(뒤꿈치 좌) GPIO36   FSR6(뒤꿈치 우) GPIO39
//   코인 진동모터(트랜지스터 스위칭) GPIO26

#include <WiFi.h>
#include <WebServer.h>
#include <ArduinoJson.h>

// ---------- 설정값 ----------
const char* AP_SSID = "ToeWalking_Insole";
const char* AP_PASSWORD = "";  // 비밀번호 없이 오픈 AP (필요시 8자리 이상으로 설정)

const int PIN_TOE_LEFT   = 32;
const int PIN_TOE_RIGHT  = 33;
const int PIN_MID_LEFT   = 34;
const int PIN_MID_RIGHT  = 35;
const int PIN_HEEL_LEFT  = 36;
const int PIN_HEEL_RIGHT = 39;
const int PIN_VIBRATION  = 26;

const float RATIO_DETECT_THRESHOLD = 2.0;   // R > 2 → Toe Walking 의심
const float RATIO_NORMAL_THRESHOLD = 1.3;   // R <= 1.3 → 정상 보행
const int SAMPLES_FOR_DETECTION = 5;        // 0.5초 지속 확인 (10Hz 기준 5샘플)
const unsigned long SAMPLE_INTERVAL_MS = 100; // 0.1초 = 10Hz
const int HISTORY_SIZE = 60;                 // 그래프용 최근 60개 샘플 보관

WebServer server(80);

// ---------- 상태값 ----------
unsigned long startTimeMs = 0;
unsigned long lastSampleMs = 0;
int detectionCount = 0;
int consecutiveOverThreshold = 0;
bool isDetected = false;
unsigned long normalTimeMs = 0; // 성공률 계산용 (정상 보행 상태였던 누적 시간)

int toeLeftRaw, toeRightRaw, midLeftRaw, midRightRaw, heelLeftRaw, heelRightRaw;
float currentRatioR = 0;

struct HistoryPoint {
  float ratioR;
  int toeSum;
};
HistoryPoint history[HISTORY_SIZE];
int historyIndex = 0;
int historyCount = 0;

// ADC(0~4095)를 대시보드가 쓰기 편한 0~100 스케일로 변환
int normalize(int adcValue) {
  return constrain(map(adcValue, 0, 4095, 0, 100), 0, 100);
}

void readSensorsAndEvaluate() {
  toeLeftRaw   = normalize(analogRead(PIN_TOE_LEFT));
  toeRightRaw  = normalize(analogRead(PIN_TOE_RIGHT));
  midLeftRaw   = normalize(analogRead(PIN_MID_LEFT));
  midRightRaw  = normalize(analogRead(PIN_MID_RIGHT));
  heelLeftRaw  = normalize(analogRead(PIN_HEEL_LEFT));
  heelRightRaw = normalize(analogRead(PIN_HEEL_RIGHT));

  int pFore = toeLeftRaw + toeRightRaw;
  int pHeel = heelLeftRaw + heelRightRaw;
  int totalPressure = pFore + pHeel;

  const int MIN_PRESSURE_THRESHOLD = 5;  // 인솔에 압력이 거의 없을 때(안 밟았을 때) 오작동 방지

  // 압력 자체가 거의 없으면 (아무것도 안 밟으면) "정상"으로 처리, 999로 착각하지 않게 함
  currentRatioR =  (totalPressure < MIN_PRESSURE_THRESHOLD) ? 0.0 : (pHeel > 0 ? (float)pFore / (float)pHeel : 999.0);

  unsigned long now = millis();
  unsigned long dt = now - lastSampleMs;
  lastSampleMs = now;

  // 판별 알고리즘 (보고서 2.3.1과 동일)
  if (currentRatioR > RATIO_DETECT_THRESHOLD) {
    consecutiveOverThreshold++;
    if (consecutiveOverThreshold >= SAMPLES_FOR_DETECTION && !isDetected) {
      isDetected = true;
      detectionCount++;
      digitalWrite(PIN_VIBRATION, HIGH); // 진동 피드백 시작
    }
  } else {
    consecutiveOverThreshold = 0;
    if (currentRatioR <= RATIO_NORMAL_THRESHOLD) {
      if (isDetected) {
        digitalWrite(PIN_VIBRATION, LOW); // 정상 복귀 시 진동 정지
      }
      isDetected = false;
      // 실제로 압력이 가해졌을 때만 "정상 보행 시간"으로 인정
      // (인솔을 안 신었거나 발을 뗀 상태는 성공률 계산에서 제외)
      if (totalPressure >= MIN_PRESSURE_THRESHOLD) {
      normalTimeMs += dt;
      }
    }
  }

  // 히스토리 링버퍼에 저장 (그래프용)
  history[historyIndex] = { currentRatioR, pFore };
  historyIndex = (historyIndex + 1) % HISTORY_SIZE;
  if (historyCount < HISTORY_SIZE) historyCount++;
}

void handleData() {
  unsigned long wearTimeSec = (millis() - startTimeMs) / 1000;
  int successRate = 0;
  if (wearTimeSec > 0) {
    successRate = min(100, (int)((normalTimeMs / 1000.0 / wearTimeSec) * 100));
  }

int pFore = toeLeftRaw + toeRightRaw;
int pHeel = heelLeftRaw + heelRightRaw;
int pMid = midLeftRaw + midRightRaw;
int totalPressure = pFore + pHeel + pMid;

int toePercent = 0, midPercent = 0, heelPercent = 0;
if (totalPressure > 0) {
  toePercent = (int)((float)pFore / totalPressure * 100);
  midPercent = (int)((float)pMid / totalPressure * 100);
  heelPercent = (int)((float)pHeel / totalPressure * 100);
}

  // JSON 크기 여유있게 (history 60개 포함) 잡음
  StaticJsonDocument<4096> doc;

  JsonObject pressure = doc["pressure"].to<JsonObject>();
  pressure["toeLeft"] = toeLeftRaw;
  pressure["toeRight"] = toeRightRaw;
  pressure["midLeft"] = midLeftRaw;
  pressure["midRight"] = midRightRaw;
  pressure["heelLeft"] = heelLeftRaw;
  pressure["heelRight"] = heelRightRaw;

  doc["ratioR"] = round(currentRatioR * 100) / 100.0;
  doc["toeWalkingDetected"] = isDetected;
  doc["detectionCount"] = detectionCount;
  doc["wearTimeSec"] = wearTimeSec;
  doc["successRate"] = successRate;

  doc["toePercent"] = toePercent;
  doc["midPercent"] = midPercent;
  doc["heelPercent"] = heelPercent;

  JsonArray historyArr = doc["history"].to<JsonArray>();
  // 오래된 것부터 순서대로 뽑아서 그래프가 시간 순으로 그려지게 함
  int start = (historyIndex - historyCount + HISTORY_SIZE) % HISTORY_SIZE;
  for (int i = 0; i < historyCount; i++) {
    int idx = (start + i) % HISTORY_SIZE;
    JsonObject point = historyArr.add<JsonObject>();
    point["ratioR"] = history[idx].ratioR;
    point["toeSum"] = history[idx].toeSum;
  }

  String output;
  serializeJson(doc, output);

  server.sendHeader("Access-Control-Allow-Origin", "*"); // 개발용 CORS 허용
  server.send(200, "application/json", output);
}

void handleReset() {
  detectionCount = 0;
  normalTimeMs = 0;
  consecutiveOverThreshold = 0;
  isDetected = false;
  historyIndex = 0;
  historyCount = 0;
  startTimeMs = millis();
  lastSampleMs = millis();

  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.send(200, "application/json", "{\"status\":\"reset ok\"}");
}

void setup() {
  Serial.begin(115200);

  pinMode(PIN_VIBRATION, OUTPUT);
  digitalWrite(PIN_VIBRATION, LOW);

  // ADC1 핀만 사용 (WiFi 사용 시 ADC2 비활성화되므로 GPIO32~39만 사용, 보고서 2.1.2 참고)
  analogReadResolution(12); // 0~4095

  WiFi.softAP(AP_SSID, AP_PASSWORD);
  Serial.print("AP 시작됨. IP 주소: ");
  Serial.println(WiFi.softAPIP()); // 보통 192.168.4.1

  server.on("/data", handleData);
  server.on("/reset", handleReset);
  server.begin();

  startTimeMs = millis();
  lastSampleMs = millis();
}

void loop() {
  server.handleClient();

  static unsigned long lastTick = 0;
  unsigned long now = millis();
  if (now - lastTick >= SAMPLE_INTERVAL_MS) {
    lastTick = now;
    readSensorsAndEvaluate();
  }
}
