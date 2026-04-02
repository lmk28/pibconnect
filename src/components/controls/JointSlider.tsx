import { useRobotStore } from "../../stores/robotStore";

interface JointSliderProps {
  jointId: string;
  label: string;
  localOnly?: boolean;
}

export function JointSlider({ jointId, label, localOnly = false }: JointSliderProps) {
  const position = useRobotStore(
    (state) => state.jointPositions[jointId] ?? 0,
  );
  const setJointPositionLocal = useRobotStore((state) => state.setJointPositionLocal);
  const syncJointSelectionToRobot = useRobotStore((state) => state.syncJointSelectionToRobot);
  const robotCommandEnabled = useRobotStore((state) => state.robotCommandEnabled);
  const pairingMode = useRobotStore((state) => state.pairingMode);
  const min = useRobotStore((state) => state.getMotorRange(jointId).minCentidegrees);
  const max = useRobotStore((state) => state.getMotorRange(jointId).maxCentidegrees);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (pairingMode) return;
    const value = parseInt(e.target.value, 10);
    setJointPositionLocal(jointId, value);
  };

  const commitToRobot = () => {
    if (localOnly || !robotCommandEnabled || pairingMode) return;
    syncJointSelectionToRobot([jointId]);
  };

  const fillPercent = max > min ? ((position - min) / (max - min)) * 100 : 50;
  const degrees = (position / 100).toFixed(1);

  return (
    <div className={`rounded-xl border border-white/7 bg-white/[0.03] px-2.5 py-2 shadow-[0_4px_16px_rgba(0,0,0,0.16)] ${pairingMode ? "opacity-50 pointer-events-none" : ""}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-xs font-medium text-white/82">{label}</span>
        <span className="text-[11px] text-white/45 font-mono tabular-nums">
          {degrees}&deg;
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={100}
        value={position}
        onChange={handleChange}
        onPointerUp={commitToRobot}
        onBlur={commitToRobot}
        onKeyUp={commitToRobot}
        aria-label={label}
        disabled={pairingMode}
        className="slider slider-large"
        style={{
          background: `linear-gradient(to right, rgba(255,255,255,0.25) 0%, rgba(255,255,255,0.25) ${fillPercent}%, rgba(255,255,255,0.08) ${fillPercent}%, rgba(255,255,255,0.08) 100%)`,
        }}
      />
    </div>
  );
}
