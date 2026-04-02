import { useRef, useEffect, Suspense, useState } from "react";
import { Html } from "@react-three/drei";
import { useThree, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { JOINT_CONFIGS, centidegreesToJointRadians } from "../../lib/jointConfig";
import { useRobotStore } from "../../stores/robotStore";
import { useTrackingStore } from "../../stores/trackingStore";

// Reusable Vector3 to avoid per-frame allocations
const _tempVec = new THREE.Vector3();
const _pointerVec = new THREE.Vector2();

function LoadingSpinner() {
  return (
    <Html center>
      <div className="flex flex-col items-center justify-center text-white">
        <div className="w-12 h-12 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mb-4"></div>
        <p className="text-sm font-medium">Loading PIB Model...</p>
      </div>
    </Html>
  );
}

function ErrorDisplay({ message }: { message: string }) {
  return (
    <Html center>
      <div className="flex flex-col items-center justify-center text-red-400 max-w-md p-4 bg-red-900/20 rounded-lg">
        <p className="text-lg font-bold mb-2">Error Loading Model</p>
        <p className="text-sm text-center">{message}</p>
      </div>
    </Html>
  );
}

const URDF_JOINT_MAP: Record<string, string> = Object.fromEntries(
  JOINT_CONFIGS.map((config) => [config.urdfJointName, config.id]),
);

// Combined joints - one handle controls multiple joints
const COMBINED_JOINTS: Record<string, string[]> = {
  // Neck - one handle for both directions
  neck: ["neck_pan", "neck_tilt"],
  // Shoulders - one handle for both directions
  left_shoulder: ["left_shoulder_inner", "left_shoulder_outer"],
  right_shoulder: ["right_shoulder_inner", "right_shoulder_outer"],
  // Hands - one point controls all finger joints per hand.
  left_hand_grip: [
    "left_thumb_proximal",
    "left_thumb_distal",
    "left_index_proximal",
    "left_index_distal",
    "left_middle_proximal",
    "left_middle_distal",
    "left_ring_proximal",
    "left_ring_distal",
    "left_pinky_proximal",
    "left_pinky_distal",
  ],
  right_hand_grip: [
    "right_thumb_proximal",
    "right_thumb_distal",
    "right_index_proximal",
    "right_index_distal",
    "right_middle_proximal",
    "right_middle_distal",
    "right_ring_proximal",
    "right_ring_distal",
    "right_pinky_proximal",
    "right_pinky_distal",
  ],
};

// Hand grip handles should be centered near the palm joints.
const HANDLE_ANCHOR_JOINTS: Record<string, string> = {
  left_hand_grip: "left_index_proximal",
  right_hand_grip: "right_index_proximal",
};

// Joint colors - subtle but visible
const JOINT_COLORS: Record<string, number> = {
  // Head - blue
  neck: 0x4488ff,
  // Arms - different shades
  left_shoulder: 0x66aaff,
  left_upper_arm_rotation: 0x5f9df2,
  left_elbow: 0x5599ee,
  left_wrist: 0x4488dd,
  left_wrist_bend: 0x3c7acc,
  right_shoulder: 0xff6644,
  right_upper_arm_rotation: 0xf27d5d,
  right_elbow: 0xee5533,
  right_wrist: 0xdd4422,
  right_wrist_bend: 0xcc3b1a,
  // Hand grip handles
  left_hand_grip: 0x4ad9a8,
  right_hand_grip: 0x4ad9a8,
};

// Handle sizes - smaller to avoid overlap
const HANDLE_SIZES: Record<string, number> = {
  // Neck
  neck: 0.045,
  // Arms - smaller and different sizes
  left_shoulder: 0.04,
  left_upper_arm_rotation: 0.034,
  left_elbow: 0.032,
  left_wrist: 0.028,
  left_wrist_bend: 0.024,
  right_shoulder: 0.04,
  right_upper_arm_rotation: 0.034,
  right_elbow: 0.032,
  right_wrist: 0.028,
  right_wrist_bend: 0.024,
  // One-point hand grips.
  left_hand_grip: 0.022,
  right_hand_grip: 0.022,
};

// Which joints to show handles for
const INTERACTIVE_JOINTS = Object.keys(HANDLE_SIZES);

const TWO_AXIS_HANDLES = new Set(["neck", "left_shoulder", "right_shoulder"]);
type AxisLock = "x" | "y";

function getTwoAxisJointMapping(handleId: string, combinedJoints: string[]): { xJointId: string; yJointId: string } {
  const [firstJointId, secondJointId] = combinedJoints;

  // Shoulder request: Y should lift the arm, X should rotate.
  if (handleId === "left_shoulder" || handleId === "right_shoulder") {
    return {
      xJointId: secondJointId,
      yJointId: firstJointId,
    };
  }

  // Neck: X = pan, Y = tilt
  return {
    xJointId: firstJointId,
    yJointId: secondJointId,
  };
}

function getTwoAxisDirection(handleId: string): { x: number; y: number } {
  if (handleId === "neck") {
    return { x: -1, y: -1 };
  }

  return { x: 1, y: 1 };
}

function getSingleAxisDirection(handleId: string): number {
  if (
    handleId === "left_wrist_bend" ||
    handleId === "right_wrist_bend" ||
    handleId === "left_hand_grip" ||
    handleId === "right_hand_grip"
  ) {
    return -1;
  }

  return 1;
}

// Load URDF using dynamic import with STL support
async function loadURDFModel(): Promise<any> {
  const [{ default: URDFLoader }, STLLoaderModule] = await Promise.all([
    import("urdf-loader"),
    import("three/examples/jsm/loaders/STLLoader.js"),
  ]);
  const STLLoader = (STLLoaderModule as any).STLLoader;
  
  return new Promise((resolve, reject) => {
    const manager = new THREE.LoadingManager();
    const loader = new (URDFLoader as any)(manager);
    loader.packages = { pibsim_webots: "/pib_V3_urdf (1)" };
    loader.loadMeshCb = (path: string, manager: any, onComplete: any) => {
      const stlLoader = new STLLoader(manager);
      stlLoader.load(path, (geometry: any) => {
        const material = new THREE.MeshStandardMaterial({
          color: 0xcccccc,
          roughness: 0.7,
          metalness: 0.1,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        onComplete(mesh);
      }, undefined, (err: any) => onComplete(null, err));
    };
    
    loader.load("/pib_V3_urdf (1)/robot.urdf", (robot: any) => resolve(robot), undefined, (err: any) => reject(err));
  });
}

function URDFRobotModel() {
  const robotRef = useRef<any>(null);
  const jointRefs = useRef<Map<string, any>>(new Map());
  const linkRefs = useRef<Map<string, any>>(new Map());
  const { invalidate, raycaster, camera, gl } = useThree();
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const hoveredJointRef = useRef<string | null>(null);

  const setHeadPosition = useTrackingStore((s) => s.setHeadPosition);
  const setRightArmPosition = useTrackingStore((s) => s.setRightArmPosition);
  const setLeftArmPosition = useTrackingStore((s) => s.setLeftArmPosition);
  const setRightHandPosition = useTrackingStore((s) => s.setRightHandPosition);
  const setLeftHandPosition = useTrackingStore((s) => s.setLeftHandPosition);

  const draggingState = useRef<{
    jointId: string;
    pointerId: number;
    pointerType: string;
    startX: number;
    startY: number;
    dragMode: "single-axis" | "two-axis";
    axisLock: AxisLock | null;
    startPositions: Record<string, number>;
    currentPositions: Record<string, number>;
  } | null>(null);

  // Cached handle groups for efficient updates (avoid scene traversal)
  const handleGroupsRef = useRef<Map<string, THREE.Group>>(new Map());

  // Create visible circular handles attached to joints
  const createHandles = (robot: any) => {
    INTERACTIVE_JOINTS.forEach((handleId) => {
      const combinedJoints = COMBINED_JOINTS[handleId];
      let targetJoint: any = null;
      
      if (combinedJoints) {
        // Use an anchor joint for positioning grouped handles.
        const anchorJointId = HANDLE_ANCHOR_JOINTS[handleId] || combinedJoints[0];
        const urdfEntry = Object.entries(URDF_JOINT_MAP).find(([_, id]) => id === anchorJointId);
        if (urdfEntry) {
          targetJoint = robot.joints[urdfEntry[0]];
        }
      } else {
        // Single joint handle
        const urdfEntry = Object.entries(URDF_JOINT_MAP).find(([_, id]) => id === handleId);
        if (urdfEntry) {
          targetJoint = robot.joints[urdfEntry[0]];
        }
      }
      
      if (!targetJoint) {
        return;
      }

      const size = HANDLE_SIZES[handleId] || 0.04;
      const baseColor = JOINT_COLORS[handleId] || 0x0088ff;
      
      // Create handle group as child of joint
      const handleGroup = new THREE.Group();
      handleGroup.name = `Handle_${handleId}`;
      
      // Subtle center dot
      const centerGeo = new THREE.CircleGeometry(size * 0.5, 32);
      const centerMat = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.6,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      const center = new THREE.Mesh(centerGeo, centerMat);
      center.name = `Center_${handleId}`;
      center.userData.jointId = handleId;
      center.userData.isHandle = true;
      center.userData.combinedJoints = combinedJoints || null;
      handleGroup.add(center);
      
      // Thin ring
      const ringGeo = new THREE.RingGeometry(size * 0.8, size, 32);
      const ringMat = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.name = `Ring_${handleId}`;
      ring.userData.jointId = handleId;
      ring.userData.isHandle = true;
      ring.userData.combinedJoints = combinedJoints || null;
      handleGroup.add(ring);
      
      // Very subtle outer glow
      const glowGeo = new THREE.RingGeometry(size, size * 1.2, 32);
      const glowMat = new THREE.MeshBasicMaterial({
        color: baseColor,
        transparent: true,
        opacity: 0.15,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      const glow = new THREE.Mesh(glowGeo, glowMat);
      glow.name = `Glow_${handleId}`;
      glow.userData.jointId = handleId;
      glow.userData.isHandle = true;
      glow.userData.combinedJoints = combinedJoints || null;
      handleGroup.add(glow);
      
      // Larger hit area for touch and child-friendly interaction.
      const hitGeo = new THREE.CircleGeometry(size * 4, 20);
      const hitMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.0,
        side: THREE.DoubleSide,
        depthTest: false,
      });
      const hitArea = new THREE.Mesh(hitGeo, hitMat);
      hitArea.name = `Hit_${handleId}`;
      hitArea.userData.jointId = handleId;
      hitArea.userData.isHandle = true;
      hitArea.userData.combinedJoints = combinedJoints || null;
      handleGroup.add(hitArea);
      
      // Position at joint
      if (targetJoint.origin) {
        handleGroup.position.copy(targetJoint.origin);
      } else {
        handleGroup.position.set(0, 0, 0);
      }
      
      // Add to joint and cache reference
      targetJoint.add(handleGroup);
      handleGroupsRef.current.set(handleId, handleGroup);
    });
  };

  const pickJointAtPointer = (event: PointerEvent): string | null => {
    if (!robotRef.current) return null;

    const rect = gl.domElement.getBoundingClientRect();
    _pointerVec.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    _pointerVec.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(_pointerVec, camera);
    const intersects = raycaster.intersectObject(robotRef.current, true);

    for (const intersect of intersects) {
      const object = intersect.object as THREE.Object3D & {
        userData?: { isHandle?: boolean; jointId?: string };
      };
      if (object.userData?.isHandle && object.userData?.jointId) {
        return object.userData.jointId;
      }
    }

    return null;
  };

  const updateHandleVisualState = (activeJointId: string | null) => {
    handleGroupsRef.current.forEach((handleGroup, handleId) => {
      const isActive = handleId === activeJointId;
      const baseColor = JOINT_COLORS[handleId] || 0x0088ff;

      handleGroup.children.forEach((mesh: any) => {
        if (!mesh.material) return;

        if (isActive) {
          mesh.material.color.setHex(0xeff6ff);
          mesh.material.opacity = mesh.name?.startsWith("Hit_")
            ? 0
            : mesh.name?.startsWith("Glow_")
              ? 0.45
              : mesh.name?.startsWith("Ring_")
                ? 0.82
                : 1;
          return;
        }

        mesh.material.color.setHex(baseColor);
        mesh.material.opacity = mesh.name?.startsWith("Hit_")
          ? 0
          : hoveredJointRef.current
            ? mesh.name?.startsWith("Glow_")
              ? 0.08
              : mesh.name?.startsWith("Ring_")
                ? 0.16
                : 0.22
            : mesh.name?.startsWith("Glow_")
              ? 0.18
              : mesh.name?.startsWith("Ring_")
                ? 0.45
                : 0.68;
      });
    });
  };

  // Make handles face camera and animate glow (using cached refs)
  useFrame(() => {
    if (!robotRef.current) return;

    const time = Date.now() * 0.001;

    handleGroupsRef.current.forEach((handleGroup, handleId) => {
      // Make handle face camera
      handleGroup.getWorldPosition(_tempVec);
      handleGroup.lookAt(camera.position);

      // Animate glow for hovered handles
      if (handleId === hoveredJointRef.current) {
        const glow = handleGroup.children.find((c: any) => c.name?.startsWith('Glow_'));
        if (glow) {
          (glow as any).material.opacity = 0.4 + Math.sin(time * 5) * 0.2;
        }
      }
    });
  });

  useEffect(() => {
    loadURDFModel()
      .then((robot) => {
        // Mark root to let camera controls detect robot-vs-background dragging.
        robot.userData = {
          ...robot.userData,
          isRobotModelRoot: true,
        };
        robotRef.current = robot;
        
        // Store joints
        Object.entries(URDF_JOINT_MAP).forEach(([urdfName, jointId]) => {
          const joint = robot.joints[urdfName];
          if (joint) {
            // Allow free visual rotation in pairing mode. Safety for real robot
            // is enforced by command flow, not by viewer joint limits.
            (joint as any).ignoreLimits = true;
            jointRefs.current.set(jointId, joint);
          }
        });

        // Store links for tracking
        const linksToTrack = {
          head: "head_vertical",
          right_arm: "elbow_right",
          left_arm: "elbow_left",
          right_hand: "urdf_palm_right",
          left_hand: "urdf_palm_left"
        };

        Object.entries(linksToTrack).forEach(([key, urdfName]) => {
          const link = robot.links[urdfName] || robot.joints[urdfName];
          if (link) linkRefs.current.set(key, link);
        });

        // Create handles
        createHandles(robot);
        updateHandleVisualState(null);

        setIsLoading(false);
        invalidate();
      })
      .catch((err) => {
        setError(err.message || "Failed to load URDF");
        setIsLoading(false);
      });
  }, [invalidate]);

  // Handle interactions
  useEffect(() => {
    const canvas = gl.domElement;
    const previousTouchAction = canvas.style.touchAction;
    canvas.style.touchAction = "none";

    const setHoveredJoint = (jointId: string | null) => {
      if (hoveredJointRef.current === jointId) return;
      hoveredJointRef.current = jointId;
      updateHandleVisualState(jointId);
      canvas.style.cursor = jointId ? "grab" : "auto";
      invalidate();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!draggingState.current) {
        setHoveredJoint(pickJointAtPointer(e));
        return;
      }

      const { jointId, startPositions } = draggingState.current;
      const drag = draggingState.current;
      const { setJointPositionLocal, setPairingPosition, pairingMode } = useRobotStore.getState();
      const setPos = pairingMode ? setPairingPosition : setJointPositionLocal;

      // Absolute deltas from drag start keep the movement aligned with pointer direction.
      const TWO_AXIS_SENSITIVITY = drag.pointerType === "touch" ? 18 : 14;
      const ONE_AXIS_SENSITIVITY = drag.pointerType === "touch" ? 22 : 17;
      const DEAD_ZONE_PX = drag.pointerType === "touch" ? 5 : 3;
      const AXIS_LOCK_THRESHOLD_PX = drag.pointerType === "touch" ? 9 : 6;

      const applyDeadZone = (value: number) => {
        const abs = Math.abs(value);
        if (abs <= DEAD_ZONE_PX) return 0;
        return Math.sign(value) * (abs - DEAD_ZONE_PX);
      };

      const rawDeltaX = e.clientX - drag.startX;
      const rawDeltaY = e.clientY - drag.startY;
      const mappedDeltaX = -rawDeltaX;
      const mappedDeltaY = rawDeltaY;

      if (drag.dragMode === "two-axis") {
        const direction = getTwoAxisDirection(jointId);
        const deltaX = applyDeadZone(mappedDeltaX) * TWO_AXIS_SENSITIVITY * direction.x;
        const deltaY = applyDeadZone(mappedDeltaY) * TWO_AXIS_SENSITIVITY * direction.y;
        const combinedJoints = COMBINED_JOINTS[jointId];

        if (combinedJoints && combinedJoints.length === 2) {
          const { xJointId, yJointId } = getTwoAxisJointMapping(jointId, combinedJoints);
          const nextX = Math.round((startPositions[xJointId] ?? 0) + deltaX);
          const nextY = Math.round((startPositions[yJointId] ?? 0) + deltaY);
          drag.currentPositions[xJointId] = nextX;
          drag.currentPositions[yJointId] = nextY;
          setPos(xJointId, nextX);
          setPos(yJointId, nextY);
        }

        invalidate();
        return;
      }

      if (!drag.axisLock) {
        const absX = Math.abs(mappedDeltaX);
        const absY = Math.abs(mappedDeltaY);
        if (Math.max(absX, absY) < AXIS_LOCK_THRESHOLD_PX) {
          return;
        }
        drag.axisLock = absX >= absY ? "x" : "y";
      }

      const oneAxisRawDelta = (drag.axisLock === "x" ? mappedDeltaX : mappedDeltaY) * getSingleAxisDirection(jointId);
      const oneAxisDelta = applyDeadZone(oneAxisRawDelta) * ONE_AXIS_SENSITIVITY;
      const combinedJoints = COMBINED_JOINTS[jointId];

      if (combinedJoints) {
        combinedJoints.forEach((nestedJointId) => {
          const nextPos = Math.round((startPositions[nestedJointId] ?? 0) + oneAxisDelta);
          drag.currentPositions[nestedJointId] = nextPos;
          setPos(nestedJointId, nextPos);
        });
      } else {
        const nextPos = Math.round((startPositions[jointId] ?? 0) + oneAxisDelta);
        drag.currentPositions[jointId] = nextPos;
        setPos(jointId, nextPos);
      }

      invalidate();
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType !== "touch") return;

      const pickedJoint = pickJointAtPointer(e) ?? hoveredJointRef.current;
      if (!pickedJoint) return;

      const activeJointIds = COMBINED_JOINTS[pickedJoint] ?? [pickedJoint];
      const { jointPositions, pairingMode, pairingPositions } = useRobotStore.getState();
      const positions = pairingMode ? pairingPositions : jointPositions;
      const startPositions: Record<string, number> = {};

      activeJointIds.forEach((activeJointId) => {
        startPositions[activeJointId] = positions[activeJointId] || 0;
      });

      draggingState.current = {
        jointId: pickedJoint,
        pointerId: e.pointerId,
        pointerType: e.pointerType,
        startX: e.clientX,
        startY: e.clientY,
        dragMode: TWO_AXIS_HANDLES.has(pickedJoint) ? "two-axis" : "single-axis",
        axisLock: null,
        startPositions,
        currentPositions: { ...startPositions },
      };

      setHoveredJoint(pickedJoint);
      canvas.style.cursor = "grabbing";
      if (canvas.setPointerCapture) {
        canvas.setPointerCapture(e.pointerId);
      }
      e.preventDefault();
    };

    const finishDrag = (pointerId?: number) => {
      if (!draggingState.current) return;
      if (pointerId !== undefined && draggingState.current.pointerId !== pointerId) {
        return;
      }

      const { jointId, pointerId: activePointerId } = draggingState.current;
      const activeJointIds = COMBINED_JOINTS[jointId] ?? [jointId];
      const { robotCommandEnabled, syncJointSelectionToRobot, pairingMode } = useRobotStore.getState();

      if (robotCommandEnabled && !pairingMode) {
        syncJointSelectionToRobot(activeJointIds);
      }

      draggingState.current = null;
      if (canvas.hasPointerCapture?.(activePointerId)) {
        canvas.releasePointerCapture(activePointerId);
      }

      canvas.style.cursor = hoveredJointRef.current ? "grab" : "auto";
      updateHandleVisualState(hoveredJointRef.current);
      invalidate();
    };

    const handlePointerUp = (e: PointerEvent) => {
      finishDrag(e.pointerId);
    };

    const handlePointerLeave = () => {
      if (draggingState.current) return;
      if (hoveredJointRef.current) {
        hoveredJointRef.current = null;
        updateHandleVisualState(null);
        canvas.style.cursor = "auto";
        invalidate();
      }
    };

    const handlePointerCancel = (e: PointerEvent) => {
      finishDrag(e.pointerId);
    };

    canvas.addEventListener("pointermove", handlePointerMove);
    canvas.addEventListener("pointerdown", handlePointerDown);
    canvas.addEventListener("pointerleave", handlePointerLeave);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);

    return () => {
      canvas.style.touchAction = previousTouchAction;
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerCancel);
    };
  }, [gl, invalidate, camera, raycaster]);

  useEffect(() => {
    if (isLoading || !robotRef.current) return;

    // Apply positions from state (covers initial load + future changes)
    // In pairing mode, use pairingPositions for the 3D view.
    const applyPositions = (state: { jointPositions: Record<string, number>; pairingMode: boolean; pairingPositions: Record<string, number> }) => {
      const positions = state.pairingMode ? state.pairingPositions : state.jointPositions;
      for (const [jointId, centideg] of Object.entries(positions)) {
        const joint = jointRefs.current.get(jointId);
        if (!joint) continue;
        joint.setJointValue(centidegreesToJointRadians(jointId, centideg));
      }
      invalidate();
    };

    // Apply current positions immediately when model finishes loading
    applyPositions(useRobotStore.getState());

    return useRobotStore.subscribe(applyPositions);
  }, [isLoading, invalidate]);

  useFrame(() => {
    if (!robotRef.current) return;
    const update = (key: string, setter: (v: THREE.Vector3) => void) => {
      const link = linkRefs.current.get(key);
      if (link) {
        link.getWorldPosition(_tempVec);
        setter(_tempVec.clone());
      }
    };
    update("head", setHeadPosition);
    update("right_arm", setRightArmPosition);
    update("left_arm", setLeftArmPosition);
    update("right_hand", setRightHandPosition);
    update("left_hand", setLeftHandPosition);
  });

  if (error) return <ErrorDisplay message={error} />;
  if (isLoading || !robotRef.current) return <LoadingSpinner />;

  return (
    <group position={[0, 0.22, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <primitive object={robotRef.current} />
    </group>
  );
}

export function RobotModel() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <URDFRobotModel />
    </Suspense>
  );
}
