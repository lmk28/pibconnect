import { useState, useEffect } from "react";
import { useRobotStore } from "../../stores/robotStore";
import { useBackendConnectionStore } from "../../stores/backendConnectionStore";
import { useAppStore } from "../../stores/appStore";
import { useAIStore } from "../../stores/aiStore";
import { healthApi, updateDevProxyUrl } from "../../lib/pibApi";
import { initRosBridge } from "../../lib/rosApi";
import {
  JOINT_CONFIGS,
  getJointInvert,
  getJointHalfTurnOverride,
  setJointInvertOverride,
  setJointHalfTurnOverride,
} from "../../lib/jointConfig";
import { Navbar } from "../ui/Navbar";

const GROUPS = [
  { id: "neck", label: "Neck" },
  { id: "right_arm", label: "Right Arm" },
  { id: "left_arm", label: "Left Arm" },
  { id: "right_hand", label: "Right Hand" },
  { id: "left_hand", label: "Left Hand" },
] as const;

type SettingsTab = "connection" | "ai" | "motor_controls" | "about";

export function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("connection");

  const [robotIp, setRobotIp] = useState(() => {
    return localStorage.getItem("pibRobotIp") || "192.168.1.100";
  });
  const [robotApiPort, setRobotApiPort] = useState(() => {
    return localStorage.getItem("pibRobotApiPort") || "5000";
  });
  const [rosBridgePort, setRosBridgePort] = useState(() => {
    return localStorage.getItem("pibRosBridgePort") || "9090";
  });

  const handleIpChange = (value: string) => {
    setRobotIp(value);
    localStorage.setItem("pibRobotIp", value);
    updateDevProxyUrl(value, robotApiPort);
    initRosBridge();
  };

  const handlePortChange = (value: string) => {
    setRobotApiPort(value);
    localStorage.setItem("pibRobotApiPort", value);
    updateDevProxyUrl(robotIp, value);
  };

  const handleRosBridgePortChange = (value: string) => {
    setRosBridgePort(value);
    localStorage.setItem("pibRosBridgePort", value);
    initRosBridge();
  };

  const handleResetRobotConnection = () => {
    setRobotIp("192.168.1.100");
    setRobotApiPort("5000");
    setRosBridgePort("9090");
    localStorage.setItem("pibRobotIp", "192.168.1.100");
    localStorage.setItem("pibRobotApiPort", "5000");
    localStorage.setItem("pibRosBridgePort", "9090");
    updateDevProxyUrl("192.168.1.100", "5000");
    initRosBridge();
  };

  const tabs: { id: SettingsTab; label: string }[] = [
    { id: "connection", label: "Connection" },
    { id: "ai", label: "AI" },
    { id: "motor_controls", label: "Motor Controls" },
    { id: "about", label: "About" },
  ];

  return (
    <div className="h-screen w-screen bg-[#111118] text-white flex flex-col overflow-hidden">
      {/* ── Top Bar ──────────────────────────────────────────────── */}
      <div className="relative flex items-center justify-between px-3 h-11 bg-[#111118] border-b border-white/[0.04] flex-shrink-0" data-tauri-drag-region>
        {/* Left: Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <h1 className="text-[11px] font-medium text-white/50 tracking-wide uppercase pl-2">SETTINGS</h1>
        </div>

        {/* Center: Navigation pill */}
        <Navbar
          centered
          items={tabs.map(t => ({ id: t.id, label: t.label }))}
          activeId={activeTab}
          onChange={setActiveTab}
        />

        {/* Right: Actions */}
        <div className="flex items-center gap-1.5">
          {/* Empty spacer for balance */}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-5 py-4 scrollbar-thin border-t border-white/[0.04]">
        {activeTab === "connection" && (
          <ConnectionTab
            robotIp={robotIp}
            setRobotIp={handleIpChange}
            robotApiPort={robotApiPort}
            setRobotApiPort={handlePortChange}
            rosBridgePort={rosBridgePort}
            setRosBridgePort={handleRosBridgePortChange}
            onResetRobotConnection={handleResetRobotConnection}
          />
        )}
        {activeTab === "ai" && <AISettingsTab robotIp={robotIp} />}
        {activeTab === "motor_controls" && <MotorControlsTab />}
        {activeTab === "about" && <AboutTab />}
      </div>
    </div>
  );
}

function ConnectionTab({
  robotIp,
  setRobotIp,
  robotApiPort,
  setRobotApiPort,
  rosBridgePort,
  setRosBridgePort,
  onResetRobotConnection,
}: {
  robotIp: string;
  setRobotIp: (v: string) => void;
  robotApiPort: string;
  setRobotApiPort: (v: string) => void;
  rosBridgePort: string;
  setRosBridgePort: (v: string) => void;
  onResetRobotConnection: () => void;
}) {
  const backendStatus = useBackendConnectionStore((state) => state.status);
  const backendError = useBackendConnectionStore((state) => state.error);
  const isMockMode = useBackendConnectionStore((state) => state.isMockMode);
  const setBackendStatus = useBackendConnectionStore((state) => state.setStatus);
  const setBackendError = useBackendConnectionStore((state) => state.setError);
  const toggleMockMode = useBackendConnectionStore((state) => state.toggleMockMode);

  const handleTestConnection = async () => {
    setBackendStatus("connecting");
    const result = await healthApi.checkHealth();
    if (result.success) {
      setBackendStatus("connected");
    } else {
      setBackendError(result.error || "Connection failed");
    }
  };

  const getStatusColor = () => {
    if (isMockMode) return "bg-blue-400";
    switch (backendStatus) {
      case "connected": return "bg-emerald-400";
      case "connecting": return "bg-yellow-400";
      case "error": return "bg-red-400";
      default: return "bg-white/15";
    }
  };

  const getStatusText = () => {
    if (isMockMode) return "Mock Mode";
    switch (backendStatus) {
      case "connected": return "Connected";
      case "connecting": return "Testing...";
      case "error": return "Error";
      default: return "Not tested";
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-xs font-medium text-white/50 uppercase tracking-wider">Robot API</h3>
          <button onClick={onResetRobotConnection} className="text-[10px] text-white/30 hover:text-white/60 transition-colors">
            Reset to default
          </button>
        </div>

        <div className="flex items-center gap-2 mb-4">
          <div className={`w-2 h-2 rounded-full ${getStatusColor()}`} />
          <span className="text-sm text-white/70">{getStatusText()}</span>
        </div>

        <div className="space-y-3">
          <div className="grid grid-cols-[1fr,80px] gap-2">
            <div>
              <label className="block text-xs text-white/40 mb-1">IP Address</label>
              <input
                type="text"
                value={robotIp}
                onChange={(e) => setRobotIp(e.target.value)}
                placeholder="192.168.1.100"
                className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs text-white/40 mb-1">Port</label>
              <input
                type="text"
                value={robotApiPort}
                onChange={(e) => setRobotApiPort(e.target.value)}
                placeholder="5000"
                className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors text-center"
              />
            </div>
          </div>

          <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
            <p className="text-[10px] text-white/40 font-mono">
              http://{robotIp || "192.168.1.100"}:{robotApiPort || "5000"}
            </p>
          </div>

          <button
            onClick={handleTestConnection}
            disabled={backendStatus === "connecting"}
            className="w-full px-4 py-2 bg-white/10 text-white text-sm rounded-lg hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {backendStatus === "connecting" ? "Testing..." : "Test Connection"}
          </button>

          <div className="flex items-center justify-between bg-white/5 rounded-lg p-3 border border-white/10">
            <div>
              <p className="text-xs text-white/70 font-medium">Mock Server Mode</p>
              <p className="text-[10px] text-white/40">Test without a physical robot</p>
            </div>
            <button
              onClick={toggleMockMode}
              className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                isMockMode ? "bg-emerald-500" : "bg-white/20"
              }`}
            >
              <span className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                isMockMode ? "translate-x-5" : "translate-x-1"
              }`} />
            </button>
          </div>

          {backendStatus === "error" && backendError && (
            <div className="mt-2 text-xs text-red-400 bg-red-500/10 rounded-lg p-2.5 border border-red-500/20">
              {backendError}
            </div>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-white/10">
        <h3 className="text-xs font-medium text-white/50 uppercase tracking-wider mb-3">ROSBridge WebSocket</h3>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-white/40 mb-1">ROSBridge Port</label>
            <input
              type="text"
              value={rosBridgePort}
              onChange={(e) => setRosBridgePort(e.target.value)}
              placeholder="9090"
              className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors"
            />
          </div>
          <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
            <p className="text-[10px] text-white/40 font-mono">
              ws://{robotIp || "192.168.1.100"}:{rosBridgePort || "9090"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function AISettingsTab({ robotIp }: { robotIp: string }) {
  const { modelEndpoint, setModelEndpoint, models, fetchModels } = useAIStore();
  const [mjpegPort, setMjpegPort] = useState(() => localStorage.getItem("pibMjpegPort") || "8080");

  useEffect(() => { fetchModels(); }, [fetchModels]);

  const handleMjpegPortChange = (value: string) => {
    setMjpegPort(value);
    localStorage.setItem("pibMjpegPort", value);
  };

  const endpointType = modelEndpoint.type;

  return (
    <div className="space-y-5">
      <div>
        <h3 className="text-xs font-medium text-white/50 uppercase tracking-wider mb-3">AI Model Endpoint</h3>
        <div className="flex gap-1 mb-3">
          {(["tryb", "pib-backend", "custom"] as const).map((t) => (
            <button
              key={t}
              onClick={() => {
                if (t === "tryb") setModelEndpoint({ type: "tryb", apiKey: endpointType === "tryb" ? modelEndpoint.apiKey : "" });
                else if (t === "pib-backend") setModelEndpoint({ type: "pib-backend" });
                else setModelEndpoint({ type: "custom", url: "", apiKey: "", modelName: "" });
              }}
              className={`flex-1 px-3 py-2 text-xs rounded-lg border transition-colors ${
                endpointType === t
                  ? "bg-white/10 border-white/20 text-white/90"
                  : "bg-white/[0.03] border-white/[0.06] text-white/40 hover:text-white/60"
              }`}
            >
              {t === "tryb" ? "TRYB" : t === "pib-backend" ? "pib-backend" : "Custom"}
            </button>
          ))}
        </div>

        {endpointType === "tryb" && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-white/40 mb-1">TRYB API Key</label>
              <input
                type="password"
                value={modelEndpoint.apiKey}
                onChange={(e) => setModelEndpoint({ ...modelEndpoint, apiKey: e.target.value })}
                placeholder="Enter your TRYB API key..."
                className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs text-white/40 mb-1">Model</label>
              <input
                type="text"
                value={modelEndpoint.modelName || ""}
                onChange={(e) => setModelEndpoint({ ...modelEndpoint, modelName: e.target.value })}
                placeholder="gpt-3.5-turbo (default)"
                className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors"
              />
            </div>
          </div>
        )}

        {endpointType === "pib-backend" && (
          <div className="space-y-3">
            {models.length > 0 ? (
              <div className="bg-white/5 rounded-lg p-2.5 border border-white/10 space-y-1">
                {models.map((m) => (
                  <div key={m.id} className="flex items-center gap-2 text-xs text-white/60">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400/60" />
                    <span>{m.visualName || m.apiName}</span>
                    {m.hasImageSupport && <span className="text-[10px] text-blue-400/60 ml-auto">vision</span>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[10px] text-white/30">No models found. Check the backend connection.</p>
            )}
          </div>
        )}

        {endpointType === "custom" && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-white/40 mb-1">API URL</label>
              <input
                type="text"
                value={modelEndpoint.url}
                onChange={(e) => setModelEndpoint({ ...modelEndpoint, url: e.target.value })}
                placeholder="https://api.example.com/v1/chat"
                className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs text-white/40 mb-1">API Key</label>
              <input
                type="password"
                value={modelEndpoint.apiKey || ""}
                onChange={(e) => setModelEndpoint({ ...modelEndpoint, apiKey: e.target.value })}
                placeholder="sk-..."
                className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs text-white/40 mb-1">Model Name</label>
              <input
                type="text"
                value={modelEndpoint.modelName || ""}
                onChange={(e) => setModelEndpoint({ ...modelEndpoint, modelName: e.target.value })}
                placeholder="gpt-4, claude-3, etc."
                className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors"
              />
            </div>
          </div>
        )}
      </div>

      <div className="pt-4 border-t border-white/10">
        <h3 className="text-xs font-medium text-white/50 uppercase tracking-wider mb-3">Camera</h3>
        <div className="space-y-3">
          <div>
            <label className="block text-xs text-white/40 mb-1">MJPEG Stream Port</label>
            <input
              type="text"
              value={mjpegPort}
              onChange={(e) => handleMjpegPortChange(e.target.value)}
              placeholder="8080"
              className="w-full bg-white/5 text-white/90 text-sm rounded-lg px-3 py-2 border border-white/10 focus:border-white/30 focus:outline-none transition-colors"
            />
          </div>
          <div className="bg-white/5 rounded-lg p-2.5 border border-white/10">
            <p className="text-[10px] text-white/40 font-mono">
              http://{robotIp || "192.168.1.100"}:{mjpegPort}/stream
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

function MotorControlsTab() {
  const calibrationModeEnabled = useAppStore((state) => state.calibrationModeEnabled);
  const setCalibrationModeEnabled = useAppStore((state) => state.setCalibrationModeEnabled);
  const jointPositions = useRobotStore((state) => state.jointPositions);
  const pairingMode = useRobotStore((state) => state.pairingMode);
  const pairingPositions = useRobotStore((state) => state.pairingPositions);
  const setPairingMode = useRobotStore((state) => state.setPairingMode);
  const setPairingPosition = useRobotStore((state) => state.setPairingPosition);
  const setAllPositionsLocal = useRobotStore((state) => state.setAllPositionsLocal);
  const fetchCurrentPositions = useRobotStore((state) => state.fetchCurrentPositions);
  const isLoading = useRobotStore((state) => state.isLoading);
  const error = useRobotStore((state) => state.error);

  return (
    <div className="space-y-4">
      <div className="rounded-lg p-3 border border-white/10 bg-white/5">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-white/75 font-medium">Calibration Mode</p>
            <p className="text-[10px] text-white/40 mt-0.5">
              Show calibration controls in Live Controls only when needed.
            </p>
          </div>
          <button
            onClick={() => setCalibrationModeEnabled(!calibrationModeEnabled)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
              calibrationModeEnabled ? "bg-emerald-500" : "bg-white/20"
            }`}
            title={calibrationModeEnabled ? "Calibration mode enabled" : "Calibration mode disabled"}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                calibrationModeEnabled ? "translate-x-5" : "translate-x-1"
              }`}
            />
          </button>
        </div>
      </div>

      <div className={`rounded-lg p-3 border transition-colors ${
        pairingMode
          ? "bg-blue-500/10 border-blue-500/25"
          : "bg-white/5 border-white/10"
      }`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-white/75 font-medium">Pairing Mode</p>
            <p className="text-[10px] text-white/40 mt-0.5 leading-relaxed">
              {pairingMode
                ? "3D model moves independently. Align it to the real robot, then deactivate."
                : "Activate to align the 3D model with the real robot."}
            </p>
          </div>
          <button
            onClick={() => setPairingMode(!pairingMode)}
            className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
              pairingMode ? "bg-blue-500" : "bg-white/20"
            }`}
          >
            <span
              className={`inline-block h-3 w-3 transform rounded-full bg-white transition-transform ${
                pairingMode ? "translate-x-5" : "translate-x-1"
              }`}
            />
          </button>
        </div>

        <button
          onClick={() => void fetchCurrentPositions({ preserveLocalPose: true })}
          disabled={isLoading}
          className="mt-3 w-full px-3 py-2 text-xs rounded-md border border-white/12 bg-white/8 hover:bg-white/12 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading ? "Lade Cerebra-Werte..." : "Cerebra-Werte laden"}
        </button>
        {error && <p className="mt-2 text-[10px] text-red-300/80">{error}</p>}
      </div>

      {GROUPS.map((group) => {
        const joints = JOINT_CONFIGS.filter((j) => j.group === group.id);
        if (joints.length === 0) return null;

        return (
          <div key={group.id}>
            <h3 className="text-xs font-medium text-white/40 uppercase tracking-wider mb-2">
              {group.label}
            </h3>
            <div className="space-y-1">
              {joints.map((joint) => {
                const position = pairingMode
                  ? (pairingPositions[joint.id] ?? joint.defaultCentidegrees)
                  : (jointPositions[joint.id] ?? joint.defaultCentidegrees);

                return (
                  <div
                    key={joint.id}
                    className="p-2 bg-white/5 rounded hover:bg-white/[0.07] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="text-[9px] text-white/35 font-mono max-w-[10rem] truncate"
                          title={joint.motorName}
                        >
                          {joint.motorName}
                        </span>
                        <span className="text-xs text-white/70">{joint.label}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            const nextHalfTurn = !getJointHalfTurnOverride(joint.id);
                            setJointHalfTurnOverride(joint.id, nextHalfTurn);
                            if (pairingMode) {
                              setPairingPosition(joint.id, pairingPositions[joint.id] ?? joint.defaultCentidegrees);
                            } else {
                              setAllPositionsLocal({ ...jointPositions });
                            }
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                            getJointHalfTurnOverride(joint.id)
                              ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                              : "bg-white/5 text-white/40 border-white/10 hover:text-white/60"
                          }`}
                          title="Rotate 3D axis by 180°"
                        >
                          180
                        </button>
                        <button
                          onClick={() => {
                            const nextInvert = !getJointInvert(joint.id);
                            setJointInvertOverride(joint.id, nextInvert);
                            if (pairingMode) {
                              setPairingPosition(joint.id, pairingPositions[joint.id] ?? joint.defaultCentidegrees);
                            } else {
                              setAllPositionsLocal({ ...jointPositions });
                            }
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] border transition-colors ${
                            getJointInvert(joint.id)
                              ? "bg-blue-500/20 text-blue-300 border-blue-500/30"
                              : "bg-white/5 text-white/40 border-white/10 hover:text-white/60"
                          }`}
                          title="Invert 3D direction"
                        >
                          INV
                        </button>
                        <span className="text-xs font-mono text-white/50 tabular-nums w-16 text-right">
                          {(position / 100).toFixed(1)}°
                        </span>
                      </div>
                    </div>

                    {pairingMode && (
                      <input
                        type="range"
                        min={-9000}
                        max={9000}
                        step={100}
                        value={position}
                        onChange={(e) => setPairingPosition(joint.id, parseInt(e.target.value, 10))}
                        className="slider w-full mt-1.5"
                        style={{
                          background: `linear-gradient(to right, rgba(96,165,250,0.3) 0%, rgba(96,165,250,0.3) ${((position + 9000) / 18000) * 100}%, rgba(255,255,255,0.08) ${((position + 9000) / 18000) * 100}%, rgba(255,255,255,0.08) 100%)`,
                        }}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function AboutTab() {
  return (
    <div className="space-y-6 py-4">
      <div className="text-center">
        <h2 className="text-base font-medium text-white/80">PIB Connect</h2>
        <p className="text-xs text-white/40 mt-1">Beta</p>
      </div>
      <div className="text-xs text-white/50 leading-relaxed text-center px-4">
        Desktop application for real-time robot control and visualization
      </div>
      <div className="space-y-2 text-xs text-white/40">
        <div>React + TypeScript</div>
        <div>Tauri 2 + Rust</div>
        <div>React Three Fiber</div>
      </div>
      <div className="text-center pt-4 border-t border-white/10">
        <p className="text-xs text-white/30">pib-rocks</p>
      </div>
    </div>
  );
}

