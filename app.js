const MQTT_TOPIC = "smartdustbin/regis_bin_2026/telemetry";
const BROKER_URLS = [
  "wss://broker.hivemq.com:8884/mqtt",
  "ws://broker.hivemq.com:8000/mqtt"
];
const MAX_ROWS = 40;
const GAS_MAX_PPM = 1000;

const el = {
  mqttStatus: document.getElementById("mqttStatus"),
  updateRate: document.getElementById("updateRate"),
  gasPercentValue: document.getElementById("gasPercentValue"),
  ppmValue: document.getElementById("ppmValue"),
  gasStatus: document.getElementById("gasStatus"),
  distanceValue: document.getElementById("distanceValue"),
  fillPercent: document.getElementById("fillPercent"),
  binStatus: document.getElementById("binStatus"),
  buzzerState: document.getElementById("buzzerState"),
  redLedDot: document.getElementById("redLedDot"),
  redLedState: document.getElementById("redLedState"),
  greenLedDot: document.getElementById("greenLedDot"),
  greenLedState: document.getElementById("greenLedState"),
  kvGasPercent: document.getElementById("kvGasPercent"),
  kvGasPPM: document.getElementById("kvGasPPM"),
  kvMoisture: document.getElementById("kvMoisture"),
  kvWasteType: document.getElementById("kvWasteType"),
  kvLidStatus: document.getElementById("kvLidStatus"),
  kvLidServo: document.getElementById("kvLidServo"),
  kvLidAngle: document.getElementById("kvLidAngle"),
  kvSortServo: document.getElementById("kvSortServo"),
  kvSortAngle: document.getElementById("kvSortAngle"),
  kvLastSeen: document.getElementById("kvLastSeen"),
  historyBody: document.getElementById("historyBody"),
  clearLogBtn: document.getElementById("clearLogBtn")
};

let lastMessageTime = 0;
let latestData = null;
let renderScheduled = false;
let brokerIndex = 0;
let client = null;

el.clearLogBtn.addEventListener("click", () => {
  el.historyBody.innerHTML = "";
});

function setConnectionBadge(text, type) {
  el.mqttStatus.textContent = text;
  el.mqttStatus.className = `badge badge-${type}`;
}

function connectBroker() {
  const url = BROKER_URLS[brokerIndex % BROKER_URLS.length];
  setConnectionBadge(`Connecting (${url.startsWith("wss") ? "WSS" : "WS"})...`, "warn");

  if (client) {
    client.end(true);
  }

  client = mqtt.connect(url, {
    clientId: "web-dustbin-" + Math.random().toString(16).slice(2, 10),
    clean: true,
    reconnectPeriod: 1000,
    connectTimeout: 4000
  });

  client.on("connect", () => {
    setConnectionBadge("MQTT Connected", "ok");
    client.subscribe(MQTT_TOPIC, { qos: 0 });
  });

  client.on("reconnect", () => {
    setConnectionBadge("Reconnecting...", "warn");
  });

  client.on("error", () => {
    brokerIndex += 1;
    setConnectionBadge("Connection Error (Switching...)", "danger");
  });

  client.on("offline", () => {
    setConnectionBadge("Offline", "warn");
  });

  client.on("message", (topic, payload) => {
    if (topic !== MQTT_TOPIC) return;

    const now = performance.now();
    if (lastMessageTime > 0) {
      const deltaMs = Math.round(now - lastMessageTime);
      el.updateRate.textContent = `Interval: ${deltaMs} ms`;
    }
    lastMessageTime = now;

    try {
      latestData = JSON.parse(payload.toString());
      if (!renderScheduled) {
        renderScheduled = true;
        requestAnimationFrame(renderDashboard);
      }
    } catch (err) {
      console.error("Invalid JSON payload:", err);
    }
  });
}

function computeInverseGasDisplay(ppm, redOn) {
  const rawPct = Math.max(0, Math.min(100, (ppm / GAS_MAX_PPM) * 100));
  if (redOn) {
    // Red LED ON -> DANGER gas and value strictly above 30%
    const above30 = rawPct > 30 ? rawPct : 30.1 + (rawPct / 100) * 69.9;
    return {
      gasStatus: "DANGER",
      gasPercent: Number(Math.min(100, above30).toFixed(1))
    };
  }
  // Red LED OFF -> NORMAL gas and value strictly below 30%
  const below30 = rawPct < 30 ? rawPct : (rawPct / 100) * 29.9;
  return {
    gasStatus: "NORMAL",
    gasPercent: Number(Math.max(0, Math.min(29.9, below30)).toFixed(1))
  };
}

function renderDashboard() {
  renderScheduled = false;
  if (!latestData) return;

  const d = latestData;
  const ppm = Number(d.ppm ?? d.gasPPM ?? 0);
  const distance = Number(d.distance ?? d.distanceCM ?? 0);
  const fill = Number(d.fillPercent ?? 0);
  const binStatus = d.binStatus ?? "EMPTY BIN";
  const buzzerOn = Boolean(d.buzzerOn);

  // Inverse of incoming redLedOn / redLedState for the dashboard display
  const incomingRed = Boolean(d.redLedOn ?? (d.redLedState === "ON"));
  const redOn = !incomingRed;

  const { gasStatus, gasPercent } = computeInverseGasDisplay(ppm, redOn);
  const greenOn = Boolean(d.greenLedOn ?? (d.greenLedState === "ON"));

  el.gasPercentValue.textContent = gasPercent.toFixed(1);
  el.ppmValue.textContent = ppm;
  el.gasStatus.textContent = gasStatus;
  el.gasStatus.className = redOn ? "txt-danger" : "txt-ok";

  el.distanceValue.textContent = distance.toFixed(1);
  el.fillPercent.textContent = fill;

  el.binStatus.textContent = binStatus;
  el.binStatus.className =
    binStatus === "FULL"
      ? "txt-danger"
      : binStatus === "MEDIUM LEVEL"
      ? "txt-warn"
      : "txt-ok";

  el.buzzerState.textContent = buzzerOn ? "ON" : "OFF";
  el.buzzerState.className = buzzerOn ? "txt-danger" : "txt-ok";

  el.redLedState.textContent = redOn ? "ON" : "OFF";
  el.redLedState.className = redOn ? "txt-danger" : "txt-ok";
  el.redLedDot.className = `led-dot ${redOn ? "red-on" : ""}`;

  el.greenLedState.textContent = greenOn ? "ON" : "OFF";
  el.greenLedState.className = greenOn ? "txt-ok" : "";
  el.greenLedDot.className = `led-dot ${greenOn ? "green-on" : ""}`;

  el.kvGasPercent.textContent = `${gasPercent.toFixed(1)}%`;
  el.kvGasPPM.textContent = `${ppm} ppm`;
  el.kvMoisture.textContent = `${d.moisture ?? 0}%`;
  el.kvWasteType.textContent = d.wasteType ?? "NONE";
  el.kvLidStatus.textContent = d.lidStatus ?? "CLOSED";
  el.kvLidServo.textContent = d.lidServoOn ? "ACTIVE" : "IDLE";
  el.kvLidAngle.textContent = `${d.lidAngle ?? 0}°`;
  el.kvSortServo.textContent = d.sortServoOn ? "ACTIVE" : "IDLE";
  el.kvSortAngle.textContent = `${d.sortAngle ?? 90}°`;

  const timeStr = new Date().toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    fractionalSecondDigits: 2
  });
  el.kvLastSeen.textContent = timeStr;

  appendHistoryRow({
    timeStr,
    red: redOn ? "ON" : "OFF",
    gasStatus,
    gasPercent: `${gasPercent.toFixed(1)}%`,
    ppm,
    distance: distance.toFixed(1),
    binStatus,
    buzzer: buzzerOn ? "ON" : "OFF",
    green: greenOn ? "ON" : "OFF",
    moisture: `${d.moisture ?? 0}%`,
    waste: d.wasteType ?? "NONE",
    lid: d.lidStatus ?? "CLOSED"
  });
}

function appendHistoryRow(row) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td>${row.timeStr}</td>
    <td>${row.red}</td>
    <td>${row.gasStatus}</td>
    <td>${row.gasPercent}</td>
    <td>${row.ppm}</td>
    <td>${row.distance}</td>
    <td>${row.binStatus}</td>
    <td>${row.buzzer}</td>
    <td>${row.green}</td>
    <td>${row.moisture}</td>
    <td>${row.waste}</td>
    <td>${row.lid}</td>
  `;
  el.historyBody.prepend(tr);

  while (el.historyBody.children.length > MAX_ROWS) {
    el.historyBody.removeChild(el.historyBody.lastElementChild);
  }
}

connectBroker();