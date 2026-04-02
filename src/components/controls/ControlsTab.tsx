import { useEffect, useState } from "react";
import { JointSliderGroup } from "./JointSliderGroup";
import { PosePanel } from "./PosePanel";
import { SavePoseDialog } from "./SavePoseDialog";
import { GripSlider } from "./GripSlider";
import { useRobotStore } from "../../stores/robotStore";
import { usePoseStore } from "../../stores/poseStore";
import { useAppStore } from "../../stores/appStore";
import { useViewStore, VIEW_PRESETS, VIEW_MODES } from "../../stores/viewStore";
import CameraFeed from "../camera/CameraFeed";
import CameraControls from "../camera/CameraControls";
import { Navbar } from "../ui/Navbar";
import { clearJointVisualOffsetOverrides } from "../../lib/jointConfig";

type ControlsSection = "motors" | "poses" | "camera";

const TABS: { id: ControlsSection; label: string }[] = [
  { id: "motors", label: "Motors" },
  { id: "poses", label: "Poses" },
  { id: "camera", label: "Camera" },
];

function MotorsSection() {
  const [startupPoseSaved, setStartupPoseSaved] = useState(false);
  const calibrationModeEnabled = useAppStore((s) => s.calibrationModeEnabled);
  const setCalibrationModeEnabled = useAppStore((s) => s.setCalibrationModeEnabled);
  const resetPositionsLocal = useRobotStore((s) => s.resetPositionsLocal);
  const syncWithRealRobot = useRobotStore((s) => s.syncWithRealRobot);
  const setCurrentAsHomePose = useRobotStore((s) => s.setCurrentAsHomePose);
  const fetchCurrentPositions = useRobotStore((s) => s.fetchCurrentPositions);
  const setAllPositionsLocal = useRobotStore((s) => s.setAllPositionsLocal);
  const robotCommandEnabled = useRobotStore((s) => s.robotCommandEnabled);
  const setRobotCommandEnabled = useRobotStore((s) => s.setRobotCommandEnabled);
  const setPairingMode = useRobotStore((s) => s.setPairingMode);
  const isLoading = useRobotStore((s) => s.isLoading);
  const error = useRobotStore((s) => s.error);
  const pairingMode = useRobotStore((s) => s.pairingMode);
  const viewMode = useViewStore((s) => s.viewMode);
  const setViewMode = useViewStore((s) => s.setViewMode);
  const activeGroups = VIEW_PRESETS[viewMode].groups;

  useEffect(() => {
    const STORAGE_KEY = "pibCalibrationModeEnabled";

    const syncCalibrationMode = () => {
      const enabled = localStorage.getItem(STORAGE_KEY) === "true";
      if (enabled !== useAppStore.getState().calibrationModeEnabled) {
        setCalibrationModeEnabled(enabled);
      }
    };

    // Initial sync when controls mount.
    syncCalibrationMode();

    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      syncCalibrationMode();
    };

    const onFocus = () => syncCalibrationMode();
    const onVisibilityChange = () => {
      if (!document.hidden) syncCalibrationMode();
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [setCalibrationModeEnabled]);
  const saveCurrentAsStartupPose = () => {
    setCurrentAsHomePose();
    setStartupPoseSaved(true);
    window.setTimeout(() => setStartupPoseSaved(false), 1800);
  };

  const resetAlignmentOffsets = () => {
    clearJointVisualOffsetOverrides();
    // Trigger a lightweight refresh so the 3D view immediately reflects reset offsets.
    setAllPositionsLocal({ ...useRobotStore.getState().jointPositions });
  };

  return (
    <div className="space-y-4">
      {calibrationModeEnabled && pairingMode && (
        <div className="rounded-xl border border-blue-500/25 bg-blue-500/10 px-3 py-2.5 text-center">
          <p className="text-xs font-medium text-blue-200">Pairing Mode Active</p>
          <p className="text-[10px] text-blue-300/60 mt-0.5">
            Controls are locked. Use the 3D view or Settings &gt; Motor Controls to align.
          </p>
        </div>
      )}
      {calibrationModeEnabled && (
      <div className="rounded-[1.35rem] border border-cyan-300/10 bg-[radial-gradient(circle_at_top_left,_rgba(92,191,255,0.14),_transparent_42%),linear-gradient(180deg,rgba(24,29,44,0.94),rgba(17,18,28,0.94))] p-3 shadow-[0_14px_34px_rgba(0,0,0,0.24)]">
        <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.22em] text-cyan-200/60">
              Calibration Mode
            </div>
            <h3 className="mt-1 text-base font-semibold text-white">
              Move locally first, sync only when ready.
            </h3>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-white/55">
              Drag in 3D or use the sliders. In 3D-only mode the robot stays still, which makes
              matching the real pose much easier.
            </p>
          </div>

          <div className="grid gap-2 min-w-[14rem]">
            <button
              onClick={() => setPairingMode(!pairingMode)}
              className={`min-h-11 rounded-[1rem] border px-3 py-2.5 text-left transition-colors ${
                pairingMode
                  ? "border-blue-300/35 bg-blue-400/15 text-blue-100"
                  : "border-white/10 bg-white/[0.04] text-white/78 hover:bg-white/[0.08]"
              }`}
            >
              <div className="text-[10px] uppercase tracking-[0.18em] opacity-75">
                Pairing Mode
              </div>
              <div className="mt-1 text-xs font-semibold">
                {pairingMode ? "3D is now independent from controls" : "Decouple 3D from controls"}
              </div>
            </button>

            <button
              onClick={() => !pairingMode && setRobotCommandEnabled(!robotCommandEnabled)}
              disabled={pairingMode}
              className={`min-h-11 rounded-[1rem] border px-3 py-2.5 text-left transition-colors ${
                pairingMode
                  ? "border-white/10 bg-white/5 text-white/30 cursor-not-allowed"
                  : robotCommandEnabled
                    ? "border-amber-300/25 bg-amber-400/10 text-amber-100"
                    : "border-emerald-300/25 bg-emerald-400/12 text-emerald-100"
              }`}
            >
              <div className="text-[10px] uppercase tracking-[0.18em] opacity-70">
                {robotCommandEnabled ? "Robot Sync On" : "3D Only"}
              </div>
              <div className="mt-1 text-xs font-semibold">
                {robotCommandEnabled ? "Release sends the pose to the robot" : "Only the digital twin moves"}
              </div>
            </button>
          </div>
        </div>

        {pairingMode && (
          <div className="mt-3 rounded-xl border border-blue-400/25 bg-blue-500/10 px-3 py-2.5">
            <p className="text-xs text-blue-100 font-medium">Now drag the robot in the 3D view.</p>
            <p className="text-[10px] text-blue-200/70 mt-0.5">
              Sliders are intentionally locked while pairing. When done, end pairing and apply the pose.
            </p>
            <button
              onClick={() => setPairingMode(false)}
              className="mt-2 w-full rounded-lg border border-blue-300/30 bg-blue-400/20 px-3 py-2 text-xs text-blue-50 hover:bg-blue-400/30 transition-colors"
            >
              Finish pairing and use this as current pose
            </button>
          </div>
        )}

        <div className="mt-3 grid gap-2 md:grid-cols-3">
          <button
            onClick={() => void fetchCurrentPositions({ preserveLocalPose: true })}
            className="min-h-10 rounded-xl border border-white/10 bg-white/[0.06] px-3 py-2 text-xs font-medium text-white/82 transition-colors hover:bg-white/[0.1]"
          >
            {isLoading ? "Loading Cerebra data..." : "Fetch Cerebra motor data"}
          </button>
          <button
            onClick={syncWithRealRobot}
            className="min-h-10 rounded-xl border border-cyan-300/18 bg-cyan-300/12 px-3 py-2 text-xs font-semibold text-cyan-50 transition-colors hover:bg-cyan-300/18"
          >
            Apply 3D pose to robot
          </button>
          <button
            onClick={resetPositionsLocal}
            className="min-h-10 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/70 transition-colors hover:bg-white/[0.08]"
          >
            Reset to startup pose
          </button>
          <button
            onClick={resetAlignmentOffsets}
            className="min-h-10 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-white/72 transition-colors hover:bg-white/[0.08]"
          >
            Reset 3D alignment offsets
          </button>
          <button
            onClick={saveCurrentAsStartupPose}
            className={`min-h-10 rounded-xl border px-3 py-2 text-xs font-medium transition-colors md:col-span-3 ${
              startupPoseSaved
                ? "border-emerald-300/25 bg-emerald-400/12 text-emerald-100"
                : "border-white/10 bg-white/[0.04] text-white/76 hover:bg-white/[0.08]"
            }`}
          >
            {startupPoseSaved ? "Startup pose saved" : "Save current pose as startup pose"}
          </button>
        </div>

        {error && (
          <div className="mt-2 rounded-xl border border-red-400/18 bg-red-400/10 px-3 py-2 text-xs text-red-100/88">
            {error}
          </div>
        )}
      </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-white/38">
            Focus Area
          </span>
          <span className="text-[11px] text-white/35">
            Choose the body part you want to adjust.
          </span>
        </div>
        <Navbar
          items={VIEW_MODES.map((mode) => ({
            id: mode,
            label: VIEW_PRESETS[mode].label,
          }))}
          activeId={viewMode}
          onChange={setViewMode}
          className="w-full flex-wrap rounded-[1.2rem] bg-[#171824]/95 p-1"
        />
      </div>

      <div className="space-y-2">
        {activeGroups.includes("neck") && (
          <JointSliderGroup group="neck" label="Neck" />
        )}
        {activeGroups.includes("right_arm") && (
          <JointSliderGroup group="right_arm" label="Right Arm" />
        )}
        {activeGroups.includes("left_arm") && (
          <JointSliderGroup group="left_arm" label="Left Arm" />
        )}
        {activeGroups.includes("right_hand") && (
          <JointSliderGroup
            group="right_hand"
            label="Right Hand"
            prefix={<GripSlider side="right" />}
          />
        )}
        {activeGroups.includes("left_hand") && (
          <JointSliderGroup
            group="left_hand"
            label="Left Hand"
            prefix={<GripSlider side="left" />}
          />
        )}
      </div>
    </div>
  );
}

function CameraSection() {
  return (
    <div className="space-y-5">
      <CameraFeed />
      <div className="pt-4 border-t border-white/[0.06]">
        <span className="text-[10px] font-medium text-white/30 uppercase tracking-wider block mb-3">
          Settings
        </span>
        <CameraControls />
      </div>
    </div>
  );
}

export default function ControlsTab() {
  const [activeSection, setActiveSection] = useState<ControlsSection>("motors");
  const [saveDialogOpen, setSaveDialogOpen] = useState(false);
  const savePose = usePoseStore((s) => s.savePose);

  return (
    <div className="flex flex-col h-full bg-[#111118]">
      {/* ── Tab Bar (pill style) ─────────────────────────────── */}
      <div className="flex items-center justify-center py-3 flex-shrink-0">
        <Navbar
          items={TABS}
          activeId={activeSection}
          onChange={setActiveSection}
        />
      </div>

      {/* ── Content ──────────────────────────────────────────── */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        <div className="max-w-xl mx-auto px-5 pb-5">
          {activeSection === "motors" && <MotorsSection />}
          {activeSection === "poses" && <PosePanel onSavePose={() => setSaveDialogOpen(true)} />}
          {activeSection === "camera" && <CameraSection />}
        </div>
      </div>

      {/* Save pose dialog */}
      <SavePoseDialog
        open={saveDialogOpen}
        onClose={() => setSaveDialogOpen(false)}
        onSave={(name) => savePose(name)}
      />
    </div>
  );
}
