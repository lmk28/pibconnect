import { Canvas } from "@react-three/fiber";
import { RobotModel } from "./RobotModel";
import { CameraController } from "./CameraController";
import { VIEW_PRESETS } from "../../stores/viewStore";

const initialCamera = VIEW_PRESETS.full.camera;

interface SceneProps {
  visible?: boolean;
}

export function Scene({ visible = true }: SceneProps) {
  return (
    <Canvas
      camera={{
        position: initialCamera,
        fov: 55,
        near: 0.01,
        far: 100,
      }}
      gl={{
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
        stencil: false,
        depth: true,
      }}
      dpr={[1, 1.5]}
      frameloop={visible ? "always" : "demand"}
      flat
    >
      <color attach="background" args={["#111118"]} />

      {/* Lighting */}
      <ambientLight intensity={0.6} />
      <hemisphereLight args={["#1a2240", "#080810", 0.5]} />
      <directionalLight position={[5, 10, 8]} intensity={1.5} />
      <directionalLight position={[-5, 5, -5]} intensity={0.5} />
      <directionalLight position={[0, -5, -8]} intensity={0.3} />

      <RobotModel />
      <CameraController />
    </Canvas>
  );
}
