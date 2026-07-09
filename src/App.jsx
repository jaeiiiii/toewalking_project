import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { useInsoleData } from "./hooks/useInsoleData";

function formatWearTime(totalSeconds) {
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return `${h}h ${m}m`;
}

const getPressureColor = (value) => {
  if (value > 75) return "#ef5350";
  if (value > 50) return "#ff9800";
  return "#29b6f6";
};

export default function App() {
  const { data, isConnected, error } = useInsoleData();

  // 서버(mock 또는 ESP32)에서 아직 첫 응답을 못 받았을 때 화면이 깨지지 않도록 기본값 처리
  const detectCount = data?.detectionCount ?? 0;
  const wearTimeSec = data?.wearTimeSec ?? 0;
  const successRate = data?.successRate ?? 0;

  const ratioR = data?.ratioR ?? 0;
  const toePercent = data?.toePercent ?? 0;
  const midPercent = data?.midPercent ?? 0;
  const heelPercent = data?.heelPercent ?? 0;

  // 한 발 기준 6개 센서 (앞꿈치 2 + 중족 2 + 뒤꿈치 2)
  // "Left/Right"는 왼발/오른발이 아니라, 같은 발 안에서 안쪽/바깥쪽 센서 위치를 뜻함 (보고서 2.3.3 FSR 배치도 기준)
  const toeOuter = data?.pressure?.toeLeft ?? 0;   // FSR1 (GPIO32)
  const toeInner = data?.pressure?.toeRight ?? 0;  // FSR2 (GPIO33)
  const midOuter = data?.pressure?.midLeft ?? 0;   // FSR3 (GPIO34)
  const midInner = data?.pressure?.midRight ?? 0;  // FSR4 (GPIO35)
  const heelOuter = data?.pressure?.heelLeft ?? 0; // FSR5 (GPIO36)
  const heelInner = data?.pressure?.heelRight ?? 0;// FSR6 (GPIO39)

  // ESP32(mock 서버)가 최근 60개 샘플을 history로 내려주므로 그대로 그래프에 매핑
  const chartData = (data?.history ?? []).map((point, i) => ({
    time: `${i + 1}s`,
    pressure: point.toeSum,
  }));

  return (
    <div style={{ background: "#0f1117", minHeight: "100vh", color: "white", padding: "20px", fontFamily: "sans-serif" }}>
      <h1 style={{ textAlign: "center", color: "#4fc3f7" }}>👣 Toe Walking 교정 대시보드</h1>

      {/* 연결 상태 표시 — 발표 중 인솔이 안 잡히면 여기서 바로 알 수 있음 */}
      <div style={{ textAlign: "center", marginBottom: "8px", fontSize: "13px", color: isConnected ? "#4caf50" : "#ef5350" }}>
        {isConnected ? "● 인솔 연결됨" : `● 연결 안 됨 ${error ? `(${error})` : ""}`}
      </div>

<div style={{ textAlign: "center", marginBottom: "16px" }}>
        <button
          onClick={() => fetch("http://192.168.4.1/reset")}
          style={{
            background: "#ef5350", color: "white", border: "none",
            padding: "8px 16px", borderRadius: "8px", cursor: "pointer"
          }}
        >
          🔄 데이터 초기화
        </button>
      </div>

      {/* 상단 카드 3개 */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "20px", marginTop: "20px" }}>
        <div style={{ background: "#1e2130", borderRadius: "12px", padding: "20px" }}>
          <div style={{ color: "#aaa", marginBottom: "12px" }}>오늘 Toe Walking 감지 횟수</div>
          <div style={{ fontSize: "48px", fontWeight: "bold", color: "#4fc3f7" }}>{detectCount}</div>
        </div>
        <div style={{ background: "#1e2130", borderRadius: "12px", padding: "20px" }}>
          <div style={{ color: "#aaa", marginBottom: "12px" }}>오늘 착용 시간</div>
          <div style={{ fontSize: "48px", fontWeight: "bold", color: "#4fc3f7" }}>{formatWearTime(wearTimeSec)}</div>
        </div>
        <div style={{ background: "#1e2130", borderRadius: "12px", padding: "20px" }}>
          <div style={{ color: "#aaa", marginBottom: "12px" }}>교정 성공률</div>
          <div style={{ fontSize: "48px", fontWeight: "bold", color: "#4caf50" }}>{successRate}%</div>
          <div style={{ background: "#333", borderRadius: "999px", height: "8px", marginTop: "10px" }}>
            <div style={{ background: "#4caf50", width: `${successRate}%`, height: "8px", borderRadius: "999px", transition: "width 0.5s" }} />
          </div>
        </div>
      </div>

      {/* 하단 */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "20px", marginTop: "20px" }}>

        {/* 발바닥 — 한 발, 센서 6개 전부 표시 */}
        <div style={{ background: "#1e2130", borderRadius: "12px", padding: "20px" }}>
          <div style={{ color: "#aaa", marginBottom: "16px" }}>발바닥 압력 분포 (현재)</div>
          <div style={{ display: "flex", justifyContent: "center" }}>
            <svg width="160" height="260" viewBox="0 0 160 260">
              {/* 발가락 (장식용) */}
              <ellipse cx="80" cy="18" rx="12" ry="9" fill="#555" opacity="0.6"/>
              <ellipse cx="55" cy="24" rx="9" ry="8" fill="#555" opacity="0.5"/>
              <ellipse cx="105" cy="24" rx="9" ry="8" fill="#555" opacity="0.5"/>

              {/* 앞꿈치 좌(바깥) FSR1 / 우(안쪽) FSR2 */}
              <ellipse cx="50" cy="65" rx="28" ry="32" fill={getPressureColor(toeOuter)} opacity="0.9"/>
              <text x="50" y="69" textAnchor="middle" fontSize="11" fill="white">{toeOuter}</text>
              <ellipse cx="110" cy="65" rx="28" ry="32" fill={getPressureColor(toeInner)} opacity="0.9"/>
              <text x="110" y="69" textAnchor="middle" fontSize="11" fill="white">{toeInner}</text>
              <text x="80" y="20" textAnchor="middle" fontSize="10" fill="#888" style={{transform: "translateY(90px)"}}>앞꿈치</text>

              {/* 중족 좌/우 FSR3/FSR4 */}
              <ellipse cx="55" cy="140" rx="20" ry="24" fill={getPressureColor(midOuter)} opacity="0.85"/>
              <text x="55" y="144" textAnchor="middle" fontSize="10" fill="white">{midOuter}</text>
              <ellipse cx="105" cy="140" rx="20" ry="24" fill={getPressureColor(midInner)} opacity="0.85"/>
              <text x="105" y="144" textAnchor="middle" fontSize="10" fill="white">{midInner}</text>

              {/* 뒤꿈치 좌/우 FSR5/FSR6 */}
              <ellipse cx="80" cy="215" rx="38" ry="35" fill={getPressureColor((heelOuter + heelInner) / 2)} opacity="0.9"/>
              <text x="65" y="212" textAnchor="middle" fontSize="10" fill="white">{heelOuter}</text>
              <text x="95" y="212" textAnchor="middle" fontSize="10" fill="white">{heelInner}</text>
              <text x="80" y="230" textAnchor="middle" fontSize="10" fill="white">뒤꿈치</text>
            </svg>
          </div>
          <div style={{ display: "flex", justifyContent: "space-around", marginTop: "8px", fontSize: "12px", color: "#aaa" }}>
            <span>앞꿈치 합: {toeOuter + toeInner}</span>
            <span>뒤꿈치 합: {heelOuter + heelInner}</span>
          </div>
          <div style={{ textAlign: "center", marginTop: "12px", fontSize: "16px" }}>
  <span style={{ color: ratioR > 2 ? "#ef5350" : ratioR <= 1.3 ? "#4caf50" : "#ff9800", fontWeight: "bold" }}>
    Toe:Heel = {ratioR >= 999 ? "N/A" : ratioR.toFixed(2)} : 1
  </span>
  <div style={{ fontSize: "13px", color: "#aaa", marginTop: "4px" }}>
    Toe={toePercent}% Mid={midPercent}% Heel={heelPercent}%
  </div>
  {ratioR > 2 && (
    <div style={{ color: "#ef5350", fontSize: "13px", marginTop: "4px" }}>
      ⚠ Toe Walking 감지 중
    </div>
  )}
</div>
        </div>

        {/* 그래프 */}
        <div style={{ background: "#1e2130", borderRadius: "12px", padding: "20px" }}>
          <div style={{ color: "#aaa", marginBottom: "12px" }}>앞꿈치 압력 변화 (실시간)</div>
          <ResponsiveContainer width="100%" height={250}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#333" />
              <XAxis dataKey="time" stroke="#aaa" />
              <YAxis domain={[0, 200]} stroke="#aaa" />
              <Tooltip contentStyle={{ background: "#1e2130", border: "none", color: "white" }} />
              <Line type="monotone" dataKey="pressure" stroke="#ef5350" dot={false} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

      </div>
    </div>
  );
}
