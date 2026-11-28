import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { PerspectiveCamera, OrbitControls } from "@react-three/drei";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import { useStudio } from "./CampusStudio";
import {
  WALK_EYE_OFFSET,
  inside,
  resolveWalkMove,
  sunPosition,
  surfaceHeightAt,
  walkable,
  walkStart,
  walkYaw,
  type MapPoint,
} from "./studio-math";
import {
  applyWorldPlanarUVs,
  createSignTexture,
  useCampusTextures,
} from "./campus-textures";
import campus from "./campus-geographic.json";
import type { Report } from "./types";

function FasciaSign({
  title,
  subtitle = "",
  position,
  rotation = [0, 0, 0],
  width = 1.6,
  height = 0.28,
  bg = "#26332a",
  fg = "#f4f6f0",
  accent = "#c8a956",
}: {
  title: string;
  subtitle?: string;
  position: [number, number, number];
  rotation?: [number, number, number];
  width?: number;
  height?: number;
  bg?: string;
  fg?: string;
  accent?: string;
}) {
  const tex = useMemo(
    () => createSignTexture(title, subtitle, bg, fg, accent),
    [title, subtitle, bg, fg, accent],
  );
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={[width, height, 0.035]} />
      <meshStandardMaterial
        map={tex}
        roughness={0.45}
        metalness={0.12}
      />
    </mesh>
  );
}
export function SceneLabel({
  text,
  point,
  onClick,
}: {
  text: string;
  point: MapPoint;
  onClick?: () => void;
}) {
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = text.length < 5 ? 128 : 1024;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#152c23";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = "white";
    ctx.font = "bold 52px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, c.width / 2, 64, c.width - 24);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite
      position={point}
      scale={text.length < 5 ? [1.5, 1.5, 1] : [12, 1.5, 1]}
      renderOrder={300}
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
    >
      <spriteMaterial map={texture} depthTest={false} depthWrite={false} />
    </sprite>
  );
}
export function SurfacePicker() {
  const studio = useStudio(),
    { gl, camera, scene, invalidate } = useThree();
  useEffect(() => {
    if (!studio || !["edit", "pin", "measure"].includes(studio.mode)) return;
    let start = [0, 0];
    const down = (e: PointerEvent) => {
      start = [e.clientX, e.clientY];
    };
    const up = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 5) return;
      const rect = gl.domElement.getBoundingClientRect(),
        ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        camera,
      );
      let hit: THREE.Intersection | undefined;
      for (const candidate of ray.intersectObjects(scene.children, true)) {
        let node: THREE.Object3D | null = candidate.object;
        while (node && !node.userData.proposalId) node = node.parent;
        if (node?.userData.proposalId && studio.mode === "edit") {
          studio.setChosen(node.userData.proposalId);
          return;
        }
        if (candidate.object.userData.campusSurface) {
          hit = candidate;
          break;
        }
      }
      if (!hit || !inside([hit.point.x, hit.point.z], campus.boundary)) {
        studio.setNotice("Choose a point inside the mapped campus.");
        return;
      }
      const p: MapPoint = [
        hit.point.x,
        Math.max(0.1, hit.point.y + 0.03),
        hit.point.z,
      ];
      if (studio.mode === "edit") {
        if (studio.objects.length >= 40) {
          studio.setNotice("This proposal already has 40 objects.");
          return;
        }
        const id = crypto.randomUUID();
        studio.setObjects((items) => [
          ...items,
          { id, kind: studio.kind, point: p, rotation: 0 },
        ]);
        studio.setChosen(id);
        studio.setNotice(
          "Object placed. Move the comparison divider to reveal it, or use the position fields.",
        );
      } else
        studio.setPoints((points) =>
          studio.mode === "pin" ? [p] : [...points, p].slice(0, 100),
        );
      invalidate();
    };
    gl.domElement.addEventListener("pointerdown", down);
    gl.domElement.addEventListener("pointerup", up);
    return () => {
      gl.domElement.removeEventListener("pointerdown", down);
      gl.domElement.removeEventListener("pointerup", up);
    };
  }, [studio, gl, camera, scene, invalidate]);
  return null;
}
function ProposalShape({ kind }: { kind: string }) {
  if (kind === "tree")
    return (
      <>
        <mesh position={[0, 0.4, 0]} castShadow>
          <cylinderGeometry args={[0.07, 0.1, 0.8, 8]} />
          <meshStandardMaterial color="#75553e" />
        </mesh>
        <mesh position={[0, 1.05, 0]} castShadow>
          <icosahedronGeometry args={[0.65, 1]} />
          <meshStandardMaterial color="#4f8b45" roughness={0.9} />
        </mesh>
      </>
    );
  if (kind === "solar")
    return (
      <group rotation={[0.22, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[1.4, 0.08, 0.8]} />
          <meshStandardMaterial
            color="#234d75"
            metalness={0.35}
            roughness={0.4}
          />
        </mesh>
        {[-0.45, 0, 0.45].map((x) => (
          <mesh key={x} position={[x, 0.05, 0]}>
            <boxGeometry args={[0.015, 0.01, 0.78]} />
            <meshStandardMaterial color="#bcced5" />
          </mesh>
        ))}
      </group>
    );
  if (kind === "tank")
    return (
      <>
        <mesh position={[0, 0.5, 0]} castShadow>
          <cylinderGeometry args={[0.48, 0.48, 1, 24]} />
          <meshStandardMaterial color="#4f8f9e" roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.03, 0]}>
          <cylinderGeometry args={[0.5, 0.5, 0.06, 24]} />
          <meshStandardMaterial color="#3a6670" />
        </mesh>
      </>
    );
  return (
    <>
      <mesh position={[0, 0.15, 0]} castShadow>
        <boxGeometry args={[0.22, 0.3, 0.22]} />
        <meshStandardMaterial color="#32805c" />
      </mesh>
      <mesh position={[0, 0.31, 0]}>
        <boxGeometry args={[0.26, 0.04, 0.26]} />
        <meshStandardMaterial color="#d6c65d" />
      </mesh>
    </>
  );
}
export function ProposalObjects() {
  const s = useStudio();
  if (!s || !["edit", "sun"].includes(s.mode)) return null;
  return (
    <group name="campus-proposals">
      {s.objects.map((o) => (
        <group
          key={o.id}
          userData={{ proposalId: o.id }}
          position={o.point}
          rotation={[0, (o.rotation * Math.PI) / 180, 0]}
          onClick={(e) => {
            e.stopPropagation();
            s.setChosen(o.id);
          }}
        >
          <ProposalShape kind={o.kind} />
          {s.chosen === o.id && (
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
              <ringGeometry args={[0.65, 0.7, 32]} />
              <meshBasicMaterial color="#ffbd64" />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
}
export function ComparisonRender() {
  const studio = useStudio()!;
  useFrame(({ gl, scene, camera, size }) => {
    const objects = scene.getObjectByName("campus-proposals");
    if (!objects) return;
    const width = size.width,
      height = size.height,
      split = (width * studio.split) / 100;
    gl.setScissorTest(true);
    objects.visible = false;
    gl.setScissor(0, 0, split, height);
    gl.render(scene, camera);
    objects.visible = true;
    gl.setScissor(split, 0, width - split, height);
    gl.render(scene, camera);
    gl.setScissorTest(false);
  }, 1);
  return null;
}
export function MeasurementObjects() {
  const s = useStudio();
  const points = s?.mode === "measure" ? s.points : [];
  const line = useMemo(() => {
    if (points.length < 2) return null;
    const positions =
      s?.areaMode && points.length > 2 ? [...points, points[0]] : points;
    return new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(
        positions.map((p) => new THREE.Vector3(...p)),
      ),
      new THREE.LineBasicMaterial({ color: "#f37633", depthTest: false }),
    );
  }, [points, s?.areaMode]);
  useEffect(
    () => () => {
      line?.geometry.dispose();
      (line?.material as THREE.Material)?.dispose();
    },
    [line],
  );
  if (!s) return null;
  return (
    <>
      {line && <primitive object={line} />}
      {["measure", "pin"].includes(s.mode) &&
        s.points.map((p, i) => (
          <group key={i} position={p}>
            <mesh position={[0, 0.15, 0]}>
              <sphereGeometry args={[0.18, 12, 8]} />
              <meshBasicMaterial
                color={s.mode === "pin" ? "#c83f37" : "#f37633"}
                depthTest={false}
              />
            </mesh>
            <SceneLabel
              text={s.mode === "pin" ? "New report pin" : String(i + 1)}
              point={[0, 1, 0]}
            />
          </group>
        ))}
    </>
  );
}
export function SunLight() {
  const s = useStudio()!,
    { invalidate, gl } = useThree(),
    sun = sunPosition(s.date, s.hour);
  useEffect(() => {
    gl.setClearColor(sun.altitude > 0 ? "#c8dce6" : "#111e2b");
    invalidate();
  }, [s.date, s.hour, gl, invalidate, sun.altitude]);
  return (
    <directionalLight
      position={sun.vector}
      intensity={sun.altitude > 0 ? 2.8 : 0}
      color="#ffefcd"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-85}
      shadow-camera-right={85}
      shadow-camera-top={85}
      shadow-camera-bottom={-85}
      shadow-camera-near={1}
      shadow-camera-far={260}
      shadow-normalBias={0.025}
    />
  );
}
export function CampusSky({ dark = false }: { dark?: boolean }) {
  const s = useStudio();
  const isSun = s?.mode === "sun";
  const sunAlt = isSun ? sunPosition(s.date, s.hour).altitude : 45;

  const { topColor, horizonColor } = useMemo(() => {
    if (sunAlt <= -2) {
      return { topColor: "#09121d", horizonColor: "#162638" };
    }
    if (sunAlt < 12) {
      return { topColor: "#2d4c73", horizonColor: "#e6b893" };
    }
    if (dark) {
      return { topColor: "#3f6582", horizonColor: "#9cb5ba" };
    }
    return { topColor: "#6da7d6", horizonColor: "#dce9e9" };
  }, [dark, sunAlt]);

  const mat = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(topColor) },
        uHorizon: { value: new THREE.Color(horizonColor) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => {
    mat.uniforms.uTop.value.set(topColor);
    mat.uniforms.uHorizon.value.set(horizonColor);
  }, [mat, topColor, horizonColor]);

  useEffect(() => () => mat.dispose(), [mat]);

  return (
    <mesh raycast={() => {}} material={mat} renderOrder={-10}>
      <sphereGeometry args={[240, 24, 16]} />
    </mesh>
  );
}

export function WalkCamera({ selected }: { selected: string }) {
  const s = useStudio()!,
    { camera, invalidate, gl } = useThree();
  const pos = useRef(new THREE.Vector3(...s.position)),
    yaw = useRef(s.yaw),
    pitch = useRef(0),
    last = useRef(0),
    shiftHeld = useRef(false);
  const sprintRef = useRef(s.sprint);
  sprintRef.current = s.sprint;
  const prevSelected = useRef<string | null>(null);
  useEffect(() => {
    if (prevSelected.current === null) {
      prevSelected.current = selected;
      pos.current.set(...s.position);
      yaw.current = s.yaw;
      camera.position.copy(pos.current);
      camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");
      invalidate();
      return;
    }
    if (prevSelected.current === selected) return;
    prevSelected.current = selected;
    const nextPos = walkStart(selected);
    const nextYaw = walkYaw(selected, nextPos);
    pos.current.set(...nextPos);
    yaw.current = nextYaw;
    pitch.current = 0;
    s.setPosition(nextPos);
    s.setYaw(nextYaw);
    camera.position.copy(pos.current);
    camera.rotation.set(0, nextYaw, 0, "YXZ");
    invalidate();
  }, [selected, camera, invalidate]);
  useEffect(() => {
    gl.domElement.tabIndex = 0;
    gl.domElement.focus({ preventScroll: true });
    const ignored = (e: KeyboardEvent) =>
      /INPUT|TEXTAREA|SELECT/.test(
        (e.target as HTMLElement)?.tagName ?? "",
      );
    const down = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        shiftHeld.current = true;
        return;
      }
      if (ignored(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        [
          "w",
          "a",
          "s",
          "d",
          "W",
          "A",
          "S",
          "D",
          "ArrowLeft",
          "ArrowRight",
          "ArrowUp",
          "ArrowDown",
        ].includes(e.key)
      ) {
        e.preventDefault();
        s.keys.current.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
        invalidate();
      }
      if (e.key === "Escape") {
        s.setMode("explore");
        s.keys.current.clear();
        shiftHeld.current = false;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "Shift") {
        shiftHeld.current = false;
        return;
      }
      s.keys.current.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    };
    let previous: number[] | null = null;
    const pointerDown = (e: PointerEvent) => {
      gl.domElement.focus({ preventScroll: true });
      previous = [e.clientX, e.clientY];
      gl.domElement.setPointerCapture(e.pointerId);
    };
    const pointerMove = (e: PointerEvent) => {
      if (!previous) return;
      yaw.current -= (e.clientX - previous[0]) * 0.004;
      pitch.current = THREE.MathUtils.clamp(
        pitch.current - (e.clientY - previous[1]) * 0.004,
        -1.2,
        1.2,
      );
      previous = [e.clientX, e.clientY];
      invalidate();
    };
    const pointerUp = () => {
      previous = null;
    };
    const wake = () => invalidate(),
      horizon = () => {
        pitch.current = 0;
        camera.rotation.set(0, yaw.current, 0, "YXZ");
        invalidate();
      },
      teleport = (e: Event) => {
        const detail = (e as CustomEvent<{ pos: MapPoint; yaw: number }>).detail;
        if (!detail) return;
        pos.current.set(...detail.pos);
        yaw.current = detail.yaw;
        pitch.current = 0;
        camera.position.copy(pos.current);
        camera.rotation.set(0, yaw.current, 0, "YXZ");
        invalidate();
      },
      blur = () => {
        s.keys.current.clear();
        shiftHeld.current = false;
      };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    window.addEventListener("campus-walk-input", wake);
    window.addEventListener("campus-walk-horizon", horizon);
    window.addEventListener("campus-walk-teleport", teleport);
    gl.domElement.addEventListener("pointerdown", pointerDown);
    gl.domElement.addEventListener("pointermove", pointerMove);
    gl.domElement.addEventListener("pointerup", pointerUp);
    gl.domElement.addEventListener("pointercancel", pointerUp);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
      window.removeEventListener("campus-walk-input", wake);
      window.removeEventListener("campus-walk-horizon", horizon);
      window.removeEventListener("campus-walk-teleport", teleport);
      gl.domElement.removeEventListener("pointerdown", pointerDown);
      gl.domElement.removeEventListener("pointermove", pointerMove);
      gl.domElement.removeEventListener("pointerup", pointerUp);
      gl.domElement.removeEventListener("pointercancel", pointerUp);
      s.keys.current.clear();
      shiftHeld.current = false;
    };
  }, [camera, gl, invalidate, s.keys]);
  useFrame((state, delta) => {
    const k = s.keys.current,
      dt = Math.min(delta, 0.05);
    yaw.current +=
      ((k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0)) * dt * 1.4;
    if (k.has("LookUp") || k.has("LookDown")) {
      pitch.current = THREE.MathUtils.clamp(
        pitch.current + ((k.has("LookUp") ? 1 : 0) - (k.has("LookDown") ? 1 : 0)) * dt * 1.1,
        -1.2,
        1.2,
      );
    }
    const forward =
        (k.has("w") || k.has("ArrowUp") ? 1 : 0) -
        (k.has("s") || k.has("ArrowDown") ? 1 : 0),
      side = (k.has("d") ? 1 : 0) - (k.has("a") ? 1 : 0),
      len = Math.hypot(forward, side) || 1,
      speed = (((shiftHeld.current || sprintRef.current) ? 4.4 : 2.1) / 6) * dt;
    const dx =
        ((-Math.sin(yaw.current) * forward + Math.cos(yaw.current) * side) /
          len) *
        speed,
      dz =
        ((-Math.cos(yaw.current) * forward - Math.sin(yaw.current) * side) /
          len) *
        speed;
    if (dx !== 0 || dz !== 0) {
      const [nx, nz] = resolveWalkMove(pos.current.x, pos.current.z, dx, dz);
      pos.current.x = nx;
      pos.current.z = nz;
    }
    const targetY = surfaceHeightAt(pos.current.x, pos.current.z) + WALK_EYE_OFFSET;
    pos.current.y += (targetY - pos.current.y) * Math.min(1, dt * 14);
    camera.position.copy(pos.current);
    camera.rotation.set(pitch.current, yaw.current, 0, "YXZ");
    if (state.clock.elapsedTime - last.current > 0.12) {
      s.setPosition(pos.current.toArray() as MapPoint);
      s.setYaw(yaw.current);
      last.current = state.clock.elapsedTime;
    }
    if (k.size || Math.abs(targetY - pos.current.y) > 0.002) invalidate();
  });
  return (
    <PerspectiveCamera
      makeDefault
      fov={68}
      near={0.025}
      far={320}
    />
  );
}
export function ExactReportPins({
  reports,
  onReport,
}: {
  reports: Report[];
  onReport: (r: Report) => void;
}) {
  const [lon, lat] = campus.origin_lon_lat;
  return (
    <group>
      {reports
        .filter((r) => r.coordinates)
        .map((r) => {
          const p = r.coordinates!,
            x =
              ((p.longitude - lon) * 111320 * Math.cos((lat * Math.PI) / 180)) /
              6,
            z = ((lat - p.latitude) * 111320) / 6;
          return (
            <group
              key={r.id}
              position={[x, 0.3, z]}
              onClick={(e) => {
                e.stopPropagation();
                onReport(r);
              }}
            >
              <mesh>
                <coneGeometry args={[0.23, 0.65, 12]} />
                <meshBasicMaterial color="#bf3c37" />
              </mesh>
              <SceneLabel
                text={r.title}
                point={[0, 1, 0]}
                onClick={() => onReport(r)}
              />
            </group>
          );
        })}
    </group>
  );
}
export function PanoramaScene() {
  const s = useStudio()!,
    { invalidate, camera } = useThree(),
    pano = s.panoramas.find((p) => p.id === s.panorama);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    setTexture(null);
    if (!pano) return;
    let live = true;
    const loader = new THREE.TextureLoader();
    let map: THREE.Texture;
    map = loader.load(
      pano.url,
      (t) => {
        if (!live) {
          t.dispose();
          return;
        }
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.repeat.x = -1;
        setTexture(t);
        invalidate();
      },
      undefined,
      () => {
        if (live) s.setNotice("Panorama could not be loaded.");
      },
    );
    return () => {
      live = false;
      map?.dispose();
    };
  }, [pano?.url, invalidate]);
  return (
    <>
      <PerspectiveCamera
        makeDefault
        fov={s.panoFov}
        near={0.01}
        far={220}
        position={[0, 0, 0.01]}
      />
      {texture && (
        <mesh>
          <sphereGeometry args={[100, 64, 32]} />
          <meshBasicMaterial
            map={texture}
            side={THREE.BackSide}
            toneMapped={false}
          />
        </mesh>
      )}
      <OrbitControls
        target={[0, 0, 0]}
        enableZoom={false}
        enablePan={false}
        rotateSpeed={-0.45}
        enableDamping={false}
        onChange={() => {
          const v = camera.getWorldDirection(new THREE.Vector3());
          s.look.current = {
            yaw: Math.atan2(-v.x, -v.z),
            pitch: Math.asin(THREE.MathUtils.clamp(v.y, -1, 1)),
          };
        }}
      />
      {pano?.links.map((link, i) => {
        const to = s.panoramas.find((p) => p.id === link.target);
        return (
          to && (
            <SceneLabel
              key={i}
              text={"Go to " + to.name}
              point={[
                -Math.sin(link.yaw) * Math.cos(link.pitch) * 12,
                Math.sin(link.pitch) * 12,
                -Math.cos(link.yaw) * Math.cos(link.pitch) * 12,
              ]}
              onClick={() => s.setPanorama(to.id)}
            />
          )
        );
      })}
    </>
  );
}
export function MappedEntrances() {
  const textures = useCampusTextures();
  const entrances = (
    campus as unknown as {
      entrances?: {
        id: string;
        kind: string;
        building_id: string;
        point: [number, number];
        angle: number;
      }[];
    }
  ).entrances;
  if (!entrances?.length) return null;
  return (
    <group name="mapped-entrances">
      {entrances.map((e) => {
        const isMain = e.kind === "main";
        const isStair = e.kind === "staircase";
        const w = isMain ? 0.62 : 0.42;
        return (
          <group
            key={e.id}
            position={[e.point[0], 0.15, e.point[1]]}
            rotation={[0, e.angle, 0]}
          >
            <mesh position={[0, -0.065, 0.12]} receiveShadow>
              <boxGeometry args={[w + 0.18, 0.17, 0.28]} />
              <meshStandardMaterial
                color="#d5cfc0"
                map={textures?.graniteMap}
                roughness={0.85}
              />
            </mesh>
            <mesh position={[0, 0.22, 0.03]} castShadow>
              <boxGeometry args={[w, 0.4, 0.07]} />
              <meshStandardMaterial color="#2c3538" roughness={0.45} metalness={0.4} />
            </mesh>
            <mesh position={[-w * 0.21, 0.22, 0.045]}>
              <boxGeometry args={[w * 0.38, 0.34, 0.06]} />
              <meshStandardMaterial
                color={isStair ? "#b8c6cc" : "#dcebf2"}
                map={textures?.windowMap}
                roughnessMap={textures?.windowRoughness}
                bumpMap={textures?.windowBump}
                bumpScale={0.01}
                emissive="#142d3b"
                emissiveIntensity={0.22}
                roughness={0.82}
                metalness={0.45}
                envMapIntensity={1.25}
              />
            </mesh>
            <mesh position={[w * 0.21, 0.22, 0.045]}>
              <boxGeometry args={[w * 0.38, 0.34, 0.06]} />
              <meshStandardMaterial
                color={isStair ? "#b8c6cc" : "#dcebf2"}
                map={textures?.windowMap}
                roughnessMap={textures?.windowRoughness}
                bumpMap={textures?.windowBump}
                bumpScale={0.01}
                emissive="#142d3b"
                emissiveIntensity={0.22}
                roughness={0.82}
                metalness={0.45}
                envMapIntensity={1.25}
              />
            </mesh>
            <mesh position={[0, 0.46, 0.16]} castShadow receiveShadow>
              <boxGeometry args={[w + 0.22, 0.045, 0.32]} />
              <meshStandardMaterial
                color={isMain ? "#6e8455" : "#c8c2b3"}
                roughness={0.62}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function CampusStreetscape({ dark = false }: { dark?: boolean }) {
  const textures = useCampusTextures();
  const geoData = campus as unknown as {
    street_lamps?: { id: string; point: [number, number]; mount: string }[];
    landmarks?: {
      id: string;
      kind: string;
      name: string;
      point: [number, number];
    }[];
    context_roads?: {
      id: string;
      name: string;
      points: [number, number][];
      width_units: number;
    }[];
    context_rivers?: {
      id: string;
      name: string;
      points: [number, number][];
    }[];
    context_pois?: {
      id: string;
      kind: string;
      name: string;
      point: [number, number];
    }[];
    context_metro?: {
      viaducts: { id: string; name: string; points: [number, number][] }[];
      stations: { id: string; name: string; point: [number, number] }[];
    };
    main_gate?: {
      point: [number, number];
      width: number;
      angle: number;
    } | null;
  };
  const lamps = geoData.street_lamps ?? [];
  const landmarks = geoData.landmarks ?? [];
  const pois = geoData.context_pois ?? [];
  const gate = geoData.main_gate;
  const benches = campus.green.filter(
    (g) => (g.tags as Record<string, string>)?.leisure === "outdoor_seating",
  );

  const { contextRoadGeom, contextRiverGeom, metroViaductGeom, metroPierGeom } = useMemo(() => {
    const roadChunks: THREE.BufferGeometry[] = [];
    const riverChunks: THREE.BufferGeometry[] = [];
    const viaductChunks: THREE.BufferGeometry[] = [];
    const pierChunks: THREE.BufferGeometry[] = [];

    for (const r of geoData.context_roads ?? []) {
      for (let i = 1; i < r.points.length; i++) {
        const [ax, az] = r.points[i - 1],
          [bx, bz] = r.points[i];
        const dx = bx - ax,
          dz = bz - az,
          len = Math.hypot(dx, dz);
        if (!len) continue;
        const g = new THREE.BoxGeometry(len, 0.03, r.width_units || 2.1);
        g.rotateY(-Math.atan2(dz, dx));
        g.translate((ax + bx) / 2, 0.03, (az + bz) / 2);
        roadChunks.push(g);
      }
    }
    for (const riv of geoData.context_rivers ?? []) {
      for (let i = 1; i < riv.points.length; i++) {
        const [ax, az] = riv.points[i - 1],
          [bx, bz] = riv.points[i];
        const dx = bx - ax,
          dz = bz - az,
          len = Math.hypot(dx, dz);
        if (!len || len > 35) continue;
        const g = new THREE.BoxGeometry(len, 0.025, 2.4);
        g.rotateY(-Math.atan2(dz, dx));
        g.translate((ax + bx) / 2, -0.02, (az + bz) / 2);
        riverChunks.push(g);
      }
    }
    for (const v of geoData.context_metro?.viaducts ?? []) {
      for (let i = 1; i < v.points.length; i++) {
        const [ax, az] = v.points[i - 1],
          [bx, bz] = v.points[i];
        const dx = bx - ax,
          dz = bz - az,
          len = Math.hypot(dx, dz);
        if (!len) continue;
        const g = new THREE.BoxGeometry(len + 0.1, 0.28, 1.15);
        g.rotateY(-Math.atan2(dz, dx));
        g.translate((ax + bx) / 2, 2.55, (az + bz) / 2);
        viaductChunks.push(g);
        if (i % 2 === 1) {
          const p = new THREE.CylinderGeometry(0.18, 0.24, 2.5, 10);
          p.translate(ax, 1.25, az);
          pierChunks.push(p);
        }
      }
    }

    const contextRoadGeom = roadChunks.length ? mergeGeometries(roadChunks) : null;
    if (contextRoadGeom) applyWorldPlanarUVs(contextRoadGeom, 1.5);
    const contextRiverGeom = riverChunks.length ? mergeGeometries(riverChunks) : null;
    const metroViaductGeom = viaductChunks.length ? mergeGeometries(viaductChunks) : null;
    const metroPierGeom = pierChunks.length ? mergeGeometries(pierChunks) : null;
    roadChunks.forEach((g) => g.dispose());
    riverChunks.forEach((g) => g.dispose());
    viaductChunks.forEach((g) => g.dispose());
    pierChunks.forEach((g) => g.dispose());
    return { contextRoadGeom, contextRiverGeom, metroViaductGeom, metroPierGeom };
  }, []);

  useEffect(
    () => () => {
      contextRoadGeom?.dispose();
      contextRiverGeom?.dispose();
      metroViaductGeom?.dispose();
      metroPierGeom?.dispose();
    },
    [contextRoadGeom, contextRiverGeom, metroViaductGeom, metroPierGeom],
  );

  return (
    <group name="campus-streetscape">
      {contextRiverGeom && (
        <mesh geometry={contextRiverGeom} receiveShadow>
          <meshStandardMaterial
            color={dark ? "#2c4c57" : "#4b7f8c"}
            roughness={0.22}
            metalness={0.35}
          />
        </mesh>
      )}
      {contextRoadGeom && (
        <mesh geometry={contextRoadGeom} receiveShadow>
          <meshStandardMaterial
            color={dark ? "#545b61" : "#6c747a"}
            map={textures?.asphaltMap}
            bumpMap={textures?.asphaltBump}
            bumpScale={0.012}
            roughness={0.86}
          />
        </mesh>
      )}
      {metroViaductGeom && (
        <mesh geometry={metroViaductGeom} castShadow receiveShadow>
          <meshStandardMaterial color="#b9bec2" roughness={0.78} />
        </mesh>
      )}
      {metroPierGeom && (
        <mesh geometry={metroPierGeom} castShadow receiveShadow>
          <meshStandardMaterial color="#a4aaae" roughness={0.82} />
        </mesh>
      )}
      {(geoData.context_metro?.stations ?? []).map((st) => (
        <group key={st.id} position={[st.point[0], 2.7, st.point[1]]} rotation={[0, 0.77, 0]}>
          <mesh position={[0, 0.35, 0]} castShadow>
            <boxGeometry args={[4.4, 0.55, 1.85]} />
            <meshStandardMaterial color="#d9dfe3" roughness={0.55} />
          </mesh>
          <mesh position={[0, 0.72, 0]} castShadow>
            <boxGeometry args={[4.6, 0.14, 2.05]} />
            <meshStandardMaterial color="#67b2b8" roughness={0.38} metalness={0.25} />
          </mesh>
          <mesh position={[0, 0.14, 0.94]}>
            <boxGeometry args={[4.4, 0.14, 0.05]} />
            <meshStandardMaterial color="#6b2887" roughness={0.45} />
          </mesh>
          <FasciaSign
            title="PATTANAGERE STATION"
            subtitle="NAMMA METRO · PURPLE LINE"
            position={[0, 0.42, 0.96]}
            width={2.6}
            height={0.34}
            bg="#5b2278"
            accent="#f0d9ff"
          />
        </group>
      ))}
      {pois.map((poi) => {
        if (poi.kind === "bus_stop") {
          return (
            <group key={poi.id} position={[poi.point[0], 0.06, poi.point[1]]} rotation={[0, 0.77, 0]}>
              <mesh position={[0, 0.36, 0]} castShadow>
                <boxGeometry args={[1.05, 0.05, 0.45]} />
                <meshStandardMaterial color="#1f4c7a" roughness={0.5} />
              </mesh>
              <mesh position={[0, 0.18, -0.18]} castShadow>
                <boxGeometry args={[0.98, 0.34, 0.04]} />
                <meshStandardMaterial color="#3c4856" roughness={0.65} />
              </mesh>
              <FasciaSign
                title="BMTC · RV COLLEGE"
                position={[0, 0.39, 0.22]}
                width={0.95}
                height={0.14}
                bg="#1d4470"
                accent="#fde047"
              />
            </group>
          );
        }
        if (poi.kind === "clinic") {
          return (
            <group key={poi.id} position={[poi.point[0], 0.12, poi.point[1]]}>
              <mesh position={[0, 0.28, 0]} castShadow>
                <boxGeometry args={[0.55, 0.48, 0.45]} />
                <meshStandardMaterial color="#f5f3ef" roughness={0.7} />
              </mesh>
              <mesh position={[0, 0.56, 0]} castShadow>
                <boxGeometry args={[0.62, 0.06, 0.52]} />
                <meshStandardMaterial color="#c94438" roughness={0.6} />
              </mesh>
              <FasciaSign
                title="MEDICAL CENTRE 24/7"
                position={[0, 0.42, 0.24]}
                width={0.72}
                height={0.14}
                bg="#991b1b"
                accent="#ffffff"
              />
            </group>
          );
        }
        if (poi.kind === "post_office") {
          return (
            <mesh key={poi.id} position={[poi.point[0], 0.26, poi.point[1]]} castShadow>
              <cylinderGeometry args={[0.07, 0.07, 0.24, 10]} />
              <meshStandardMaterial color="#c8231c" roughness={0.45} />
            </mesh>
          );
        }
        if (poi.kind === "atm") {
          return (
            <group key={poi.id} position={[poi.point[0], 0.14, poi.point[1]]}>
              <FasciaSign
                title="KOTAK BANK & POST"
                subtitle="RVCE BRANCH · ATM"
                position={[0, 0.56, 0]}
                width={1.1}
                height={0.18}
                bg="#b91c1c"
                accent="#ffffff"
              />
            </group>
          );
        }
        return null;
      })}
      {gate && (
        <group
          name="rvce-main-gate"
          position={[gate.point[0], 0.12, gate.point[1]]}
          rotation={[0, gate.angle, 0]}
        >
          {/* Cantilevered dark-charcoal concrete entrance canopy spanning both lanes */}
          <mesh position={[0, 1.04, 0]} rotation={[0.04, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={[gate.width * 1.95, 0.14, 0.85]} />
            <meshStandardMaterial color="#30363c" roughness={0.62} metalness={0.18} />
          </mesh>
          {/* Twin charcoal concrete support columns */}
          {[-gate.width * 0.72, gate.width * 0.72].map((ox, idx) => (
            <mesh key={idx} position={[ox, 0.5, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[0.11, 0.13, 1.0, 12]} />
              <meshStandardMaterial color="#373e45" roughness={0.68} metalness={0.12} />
            </mesh>
          ))}
          {/* Angled mid-grey wing wall & raised college signboard */}
          <mesh position={[-gate.width * 1.18, 0.42, -0.08]} rotation={[0, 0.25, 0]} castShadow>
            <boxGeometry args={[1.35, 0.78, 0.16]} />
            <meshStandardMaterial color="#8c9297" roughness={0.76} />
          </mesh>
          <FasciaSign
            title="R.V. COLLEGE OF ENGINEERING"
            subtitle="MYSORE ROAD · BENGALURU"
            position={[-gate.width * 1.18, 0.48, -0.18]}
            rotation={[0, Math.PI - 0.25, 0]}
            width={1.25}
            height={0.34}
            bg="#2b3238"
            accent="#eab308"
          />
          <FasciaSign
            title="R.V. COLLEGE OF ENGINEERING"
            subtitle="WELCOME TO RVCE CAMPUS"
            position={[0, 1.06, -0.44]}
            rotation={[0, Math.PI, 0]}
            width={2.1}
            height={0.28}
            bg="#262c31"
            accent="#f0c746"
          />
          {/* Central charcoal security gatehouse & framed booth window */}
          <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.36, 0.52, 0.54]} />
            <meshStandardMaterial color="#384047" roughness={0.68} />
          </mesh>
          <mesh position={[0, 0.34, 0]}>
            <boxGeometry args={[0.39, 0.22, 0.34]} />
            <meshStandardMaterial
              color="#dceaf0"
              map={textures?.windowMap}
              roughnessMap={textures?.windowRoughness}
              metalness={0.45}
              envMapIntensity={1.2}
            />
          </mesh>
          {/* Yellow-and-black striped road divider island curbs */}
          {[-0.65, -0.45, -0.25, 0.25, 0.45, 0.65].map((oz, idx) => (
            <mesh key={oz} position={[0, 0.04, oz]}>
              <boxGeometry args={[0.16, 0.08, 0.18]} />
              <meshStandardMaterial
                color={idx % 2 === 0 ? "#eab308" : "#1f2428"}
                roughness={0.75}
              />
            </mesh>
          ))}
        </group>
      )}
      {lamps.map((l) => (
        <group key={l.id} position={[l.point[0], 0.12, l.point[1]]}>
          <mesh position={[0, 0.45, 0]} castShadow>
            <cylinderGeometry args={[0.025, 0.038, 0.9, 8]} />
            <meshStandardMaterial color="#3c4944" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0.08, 0.88, 0]} rotation={[0, 0, -0.35]}>
            <cylinderGeometry args={[0.015, 0.018, 0.22, 6]} />
            <meshStandardMaterial color="#3c4944" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0.16, 0.91, 0]}>
            <boxGeometry args={[0.1, 0.03, 0.06]} />
            <meshStandardMaterial
              color="#fff4d1"
              emissive="#ffe39f"
              emissiveIntensity={dark ? 1.4 : 0.4}
              roughness={0.25}
            />
          </mesh>
        </group>
      ))}
      {benches.map((b) => (
        <group key={b.id} position={[b.centroid[0], 0.14, b.centroid[1]]}>
          <mesh position={[0, 0.08, 0]} castShadow>
            <boxGeometry args={[0.38, 0.04, 0.24]} />
            <meshStandardMaterial color="#9e7453" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.04, 0]}>
            <boxGeometry args={[0.32, 0.08, 0.16]} />
            <meshStandardMaterial color="#555e5a" roughness={0.8} />
          </mesh>
        </group>
      ))}
      {landmarks.map((lm) => {
        if (lm.kind === "artwork") {
          return (
            <group key={lm.id} position={[lm.point[0], 0.1, lm.point[1]]}>
              <mesh position={[0, 0.05, 0]} receiveShadow>
                <cylinderGeometry args={[0.82, 0.86, 0.1, 20]} />
                <meshStandardMaterial color="#5c824b" map={textures?.grassMap} roughness={0.88} />
              </mesh>
              <mesh position={[0, 0.14, 0]} castShadow receiveShadow>
                <cylinderGeometry args={[0.45, 0.5, 0.14, 18]} />
                <meshStandardMaterial color="#b5afa1" map={textures?.graniteMap} roughness={0.8} />
              </mesh>
              <mesh position={[0, 0.34, 0]} castShadow>
                <cylinderGeometry args={[0.09, 0.16, 0.34, 10]} />
                <meshStandardMaterial color="#7d8488" roughness={0.65} metalness={0.25} />
              </mesh>
              <group position={[0, 0.55, 0]} rotation={[-0.28, -0.55, 0]}>
                <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
                  <cylinderGeometry args={[0.045, 0.085, 0.92, 10]} />
                  <meshStandardMaterial color="#c4ccd2" metalness={0.65} roughness={0.28} />
                </mesh>
                <mesh position={[0, 0.04, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
                  <capsuleGeometry args={[0.04, 0.18, 4, 8]} />
                  <meshStandardMaterial color="#233c4d" metalness={0.6} roughness={0.15} />
                </mesh>
                <mesh position={[0, 0, -0.05]} castShadow>
                  <boxGeometry args={[0.88, 0.025, 0.32]} />
                  <meshStandardMaterial color="#b7c1c8" metalness={0.6} roughness={0.32} />
                </mesh>
                <mesh position={[0, 0.12, -0.34]} rotation={[-0.35, 0, 0]} castShadow>
                  <boxGeometry args={[0.025, 0.24, 0.16]} />
                  <meshStandardMaterial color="#9fa9b0" metalness={0.6} roughness={0.32} />
                </mesh>
              </group>
            </group>
          );
        }
        if (lm.kind === "memorial") {
          return (
            <group key={lm.id} position={[lm.point[0], 0.15, lm.point[1]]}>
              <mesh position={[0, 0.05, 0]} castShadow receiveShadow>
                <boxGeometry args={[0.75, 0.1, 0.75]} />
                <meshStandardMaterial color="#8f8b80" map={textures?.graniteMap} roughness={0.85} />
              </mesh>
              <mesh position={[0, 0.28, 0]} castShadow>
                <cylinderGeometry args={[0.16, 0.22, 0.36, 4]} />
                <meshStandardMaterial color="#7b786f" map={textures?.graniteMap} roughness={0.82} />
              </mesh>
              <mesh position={[0, 0.51, 0]} castShadow>
                <cylinderGeometry args={[0.075, 0.11, 0.14, 10]} />
                <meshStandardMaterial color="#7c5634" metalness={0.62} roughness={0.35} />
              </mesh>
              <mesh position={[0, 0.62, 0]} castShadow>
                <sphereGeometry args={[0.068, 12, 12]} />
                <meshStandardMaterial color="#8c6239" metalness={0.65} roughness={0.32} />
              </mesh>
            </group>
          );
        }
        return (
          <group key={lm.id} position={[lm.point[0], 0.15, lm.point[1]]}>
            <mesh position={[0, 0.05, 0]} castShadow>
              <boxGeometry args={[0.75, 0.1, 0.75]} />
              <meshStandardMaterial color="#d9c6a5" roughness={0.8} />
            </mesh>
            <mesh position={[0, 0.28, 0]} castShadow>
              <boxGeometry args={[0.52, 0.36, 0.52]} />
              <meshStandardMaterial color="#e8dcc5" roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.58, 0]} castShadow>
              <coneGeometry args={[0.38, 0.3, 4]} />
              <meshStandardMaterial color="#cf8a57" roughness={0.65} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

export function LandmarkDetails() {
  const textures = useCampusTextures();
  const geoEntrances =
    (
      campus as unknown as {
        entrances?: {
          kind: string;
          building_id: string;
          point: [number, number];
          angle: number;
        }[];
      }
    ).entrances ?? [];
  const solarTargetIds = new Set([
    "cse",
    "admin",
    "ece",
    "library",
    "eee",
    "civil",
    "osm-133053079",
  ]);
  const targets = campus.buildings.filter((b) =>
    [
      "admin",
      "cse",
      "library",
      "osm-133117221",
      "osm-133052568",
      "osm-133052565",
      "osm-581289525",
      "osm-133053079",
      "ece",
      "eee",
      "civil",
      "food-court",
      "osm-1327820775",
    ].includes(b.id),
  );
  return (
    <>
      {targets.map((b) => {
        const edges = b.points
          .slice(1)
          .map((p, i) => ({
            a: b.points[i],
            b: p,
            length: Math.hypot(p[0] - b.points[i][0], p[1] - b.points[i][1]),
          }))
          .sort((x, y) => y.length - x.length);
        const edge = edges[0],
          cx = (edge.a[0] + edge.b[0]) / 2,
          cz = (edge.a[1] + edge.b[1]) / 2;
        let angle = -Math.atan2(edge.b[1] - edge.a[1], edge.b[0] - edge.a[0]);
        if (
          inside(
            [cx + Math.sin(angle) * 0.25, cz + Math.cos(angle) * 0.25],
            b.points,
          )
        ) {
          angle += Math.PI;
        }
        const ent =
          geoEntrances.find(
            (e) => e.building_id === b.id && e.kind === "main",
          ) ?? geoEntrances.find((e) => e.building_id === b.id);
        const entX = ent ? ent.point[0] : cx;
        const entZ = ent ? ent.point[1] : cz;
        const entAngle = ent ? ent.angle : angle;
        const roofY = b.height_units + 0.17;
        return (
          <group key={b.id}>
            <mesh
              position={[b.centroid[0], roofY + 0.14, b.centroid[1]]}
              rotation={[0, angle, 0]}
              castShadow
              receiveShadow
            >
              <boxGeometry args={[0.72, 0.28, 0.56]} />
              <meshStandardMaterial color="#dad6ca" roughness={0.72} />
            </mesh>
            {solarTargetIds.has(b.id) && (
              <group
                position={[b.centroid[0], roofY + 0.08, b.centroid[1]]}
                rotation={[0, angle, 0]}
              >
                {[-1.1, 0, 1.1].map((offset) => (
                  <group key={offset} position={[offset, 0, 0.9]}>
                    <mesh rotation={[-0.25, 0, 0]} castShadow>
                      <boxGeometry args={[0.82, 0.03, 0.52]} />
                      <meshStandardMaterial
                        color="#e6eef7"
                        map={textures?.solarMap}
                        metalness={0.5}
                        roughness={0.22}
                        envMapIntensity={1.2}
                      />
                    </mesh>
                  </group>
                ))}
              </group>
            )}
            {/* Split-AC outdoor condensers near academic block plinths */}
            {["cse", "ece", "civil", "eee", "admin"].includes(b.id) && (
              <group position={[cx, 0.26, cz]} rotation={[0, angle, 0]}>
                {[-edge.length * 0.34, edge.length * 0.34].map((ox) => (
                  <mesh key={ox} position={[ox, 0, 0.05]} castShadow>
                    <boxGeometry args={[0.16, 0.12, 0.08]} />
                    <meshStandardMaterial color="#dcdad2" roughness={0.6} />
                  </mesh>
                ))}
              </group>
            )}
            {b.id === "osm-133117221" && (
              <group position={[cx, 0.15, cz]} rotation={[0, angle, 0]}>
                {/* Ground stilt structural columns matching Sir M V Hostel (Hostel1.JPG) */}
                {[-edge.length * 0.36, -edge.length * 0.12, edge.length * 0.12, edge.length * 0.36].map((sx) => (
                  <mesh key={sx} position={[sx, 0.22, 0.1]} castShadow>
                    <boxGeometry args={[0.14, 0.44, 0.16]} />
                    <meshStandardMaterial color="#e6dfd1" roughness={0.82} />
                  </mesh>
                ))}
                {/* 4 upper residential balcony floors above stilt level */}
                {[1, 2, 3, 4].map((floorIdx) => {
                  const yPos = 0.46 + (floorIdx - 0.5) * (3.2 / 6);
                  return (
                    <group key={floorIdx} position={[0, yPos, 0]}>
                      {[-edge.length * 0.33, 0, edge.length * 0.31].map((bx, bi) => (
                        <group key={bi} position={[bx, 0, 0.09]}>
                          <mesh castShadow>
                            <boxGeometry args={[edge.length * 0.22, 0.14, 0.2]} />
                            <meshStandardMaterial
                              color="#c9b69a"
                              map={textures?.terracottaMap}
                              roughness={0.78}
                            />
                          </mesh>
                          <mesh position={[0, 0.1, 0.08]}>
                            <boxGeometry args={[edge.length * 0.21, 0.025, 0.025]} />
                            <meshStandardMaterial color="#272c30" metalness={0.55} />
                          </mesh>
                        </group>
                      ))}
                    </group>
                  );
                })}
                {/* Dual tall teal-slate glazed vertical staircase shafts */}
                {[-edge.length * 0.18, edge.length * 0.18].map((sx) => (
                  <mesh
                    key={sx}
                    position={[sx, b.height_units / 2 + 0.08, 0.14]}
                  >
                    <boxGeometry args={[0.42, b.height_units + 0.16, 0.12]} />
                    <meshStandardMaterial
                      color="#6fa7b8"
                      map={textures?.windowMap}
                      roughnessMap={textures?.windowRoughness}
                      emissive="#123a48"
                      emissiveIntensity={0.25}
                      metalness={0.55}
                      roughness={0.35}
                      envMapIntensity={1.3}
                    />
                  </mesh>
                ))}
                {/* Terracotta pitched entrance porch canopy */}
                <mesh position={[edge.length * 0.38, 0.34, 0.24]} castShadow>
                  <coneGeometry args={[0.32, 0.2, 4]} />
                  <meshStandardMaterial color="#b4593d" roughness={0.75} />
                </mesh>
                <FasciaSign
                  title="SIR M. VISVESVARAYA HOSTEL"
                  position={[0, 0.56, 0.18]}
                  width={1.6}
                  height={0.2}
                  bg="#342c24"
                  accent="#eab308"
                />
              </group>
            )}
            {b.id === "osm-133052568" && (
              <group position={[cx, 0.15, cz]} rotation={[0, angle, 0]}>
                {/* Diamond Jubilee Girls Hostel slotted cream louver towers & rooftop pergola */}
                {[-edge.length * 0.25, edge.length * 0.25].map((lx) => (
                  <mesh key={lx} position={[lx, b.height_units / 2, 0.08]} castShadow>
                    <boxGeometry args={[0.36, b.height_units + 0.08, 0.14]} />
                    <meshStandardMaterial color="#efe8dc" roughness={0.72} />
                  </mesh>
                ))}
                <mesh position={[0, b.height_units + 0.12, 0]} castShadow>
                  <boxGeometry args={[1.4, 0.04, 0.8]} />
                  <meshStandardMaterial color="#736e66" metalness={0.35} roughness={0.6} />
                </mesh>
                <mesh position={[0, 0.36, 0.28]} castShadow>
                  <boxGeometry args={[1.6, 0.09, 0.52]} />
                  <meshStandardMaterial color="#b6563b" roughness={0.76} />
                </mesh>
                <FasciaSign
                  title="DIAMOND JUBILEE"
                  subtitle="GIRLS HOSTEL BLOCK"
                  position={[0, 0.42, 0.54]}
                  width={1.35}
                  height={0.18}
                  bg="#8b3722"
                  accent="#fde047"
                />
              </group>
            )}
            {b.id === "osm-133052565" && (
              <group position={[cx, 0.15, cz]} rotation={[0, angle, 0]}>
                {/* Chamundi Hostel warm terracotta-infill panels & yellow portico fascia */}
                {[0.38, 0.88, 1.38].map((ry) => (
                  <mesh key={ry} position={[0, ry, 0.05]}>
                    <boxGeometry args={[edge.length * 0.85, 0.16, 0.06]} />
                    <meshStandardMaterial color="#a6432b" map={textures?.terracottaMap} roughness={0.82} />
                  </mesh>
                ))}
                <FasciaSign
                  title="CHAMUNDI HOSTEL"
                  position={[0, 0.48, 0.22]}
                  width={1.35}
                  height={0.18}
                  bg="#2a2d30"
                  accent="#facc15"
                />
              </group>
            )}
            {b.id === "osm-581289525" && (
              <group position={[cx, 0.15, cz]} rotation={[0, angle, 0]}>
                {/* Cauvery Block central smoked-glass stairwell & terracotta accent panels */}
                <mesh position={[0, b.height_units / 2 + 0.08, 0.14]} castShadow>
                  <boxGeometry args={[0.62, b.height_units + 0.16, 0.16]} />
                  <meshStandardMaterial
                    color="#483b36"
                    map={textures?.windowMap}
                    emissive="#1a120e"
                    emissiveIntensity={0.2}
                    metalness={0.58}
                    roughness={0.32}
                  />
                </mesh>
                <mesh position={[edge.length * 0.22, b.height_units * 0.65, 0.08]} castShadow>
                  <boxGeometry args={[edge.length * 0.26, b.height_units * 0.55, 0.08]} />
                  <meshStandardMaterial color="#9e4c36" map={textures?.terracottaMap} roughness={0.84} />
                </mesh>
                <FasciaSign
                  title="CAUVERY BLOCK"
                  subtitle="BOYS HOSTEL & COMMON MESS"
                  position={[0, 0.45, 0.24]}
                  width={1.45}
                  height={0.19}
                  bg="#322723"
                  accent="#f59e0b"
                />
              </group>
            )}
            {b.id === "osm-1327820775" && (
              <group position={[cx, roofY + 0.06, cz]} rotation={[0, angle, 0]}>
                {/* Gymnatorium clear-span curved steel roof trusses (78m arena hall) */}
                {Array.from({ length: 6 }, (_, ti) => (
                  <mesh
                    key={ti}
                    position={[-edge.length * 0.38 + ti * (edge.length * 0.15), 0.18, 0]}
                    castShadow
                  >
                    <boxGeometry args={[0.16, 0.34, edge.length * 0.46]} />
                    <meshStandardMaterial color="#9ea9af" metalness={0.45} roughness={0.45} />
                  </mesh>
                ))}
              </group>
            )}
            {b.id === "admin" && (
              <>
                <group position={[cx, 0.15, cz]} rotation={[0, angle, 0]}>
                  {Array.from(
                    { length: Math.max(2, Math.floor(edge.length / 0.68)) },
                    (_, i) => (
                      <mesh
                        key={i}
                        position={[
                          -edge.length / 2 + (i + 0.5) * 0.68,
                          b.height_units / 2,
                          0.06,
                        ]}
                        castShadow
                      >
                        <boxGeometry args={[0.085, b.height_units + 0.1, 0.17]} />
                        <meshStandardMaterial color="#677e4e" roughness={0.7} />
                      </mesh>
                    ),
                  )}
                </group>
                <group position={[entX, 0.15, entZ]} rotation={[0, entAngle, 0]}>
                  {/* Portico overhang canopy, stone-clad columns, broad entry stairs & flagpole */}
                  <mesh position={[0, 0.65, 0.44]} castShadow receiveShadow>
                    <boxGeometry args={[2.15, 0.12, 0.88]} />
                    <meshStandardMaterial color="#6d8355" roughness={0.62} />
                  </mesh>
                  {[-0.92, 0.92].map((ox) => (
                    <mesh key={ox} position={[ox, 0.25, 0.78]} castShadow>
                      <boxGeometry args={[0.16, 0.8, 0.16]} />
                      <meshStandardMaterial
                        color="#686b66"
                        map={textures?.graniteMap}
                        roughness={0.8}
                      />
                    </mesh>
                  ))}
                  {[0, 1, 2].map((step) => (
                    <mesh
                      key={step}
                      position={[0, -0.02 - step * 0.035, 0.74 + step * 0.14]}
                      receiveShadow
                    >
                      <boxGeometry args={[1.65, 0.04, 0.16]} />
                      <meshStandardMaterial color="#a6a49a" map={textures?.graniteMap} roughness={0.88} />
                    </mesh>
                  ))}
                  <mesh position={[-1.08, 0.65, 0.92]}>
                    <cylinderGeometry args={[0.015, 0.022, 1.45, 8]} />
                    <meshStandardMaterial color="#d8dde0" metalness={0.65} roughness={0.35} />
                  </mesh>
                  <mesh position={[-0.78, 0.24, 0.2]} castShadow>
                    <boxGeometry args={[0.28, 0.78, 0.08]} />
                    <meshStandardMaterial color="#dad6c8" roughness={0.8} />
                  </mesh>
                  <FasciaSign
                    title="ADMINISTRATIVE BLOCK"
                    subtitle="R.V. COLLEGE OF ENGINEERING"
                    position={[0, 0.67, 0.9]}
                    width={1.5}
                    height={0.22}
                    bg="#556b40"
                    accent="#e8e4c8"
                  />
                </group>
              </>
            )}
            {b.id === "cse" && (
              <group position={[entX, 0.15, entZ]} rotation={[0, entAngle, 0]}>
                {/* Signature charcoal atrium lobby & yellow entrance portal frame */}
                <mesh position={[0, 0.36, 0.14]} castShadow receiveShadow>
                  <boxGeometry args={[1.65, 0.72, 0.26]} />
                  <meshStandardMaterial color="#2c3338" roughness={0.55} />
                </mesh>
                <mesh position={[0, 0.36, 0.28]}>
                  <boxGeometry args={[1.44, 0.54, 0.04]} />
                  <meshStandardMaterial
                    color="#d8ecf4"
                    map={textures?.windowMap}
                    roughnessMap={textures?.windowRoughness}
                    metalness={0.48}
                    envMapIntensity={1.25}
                  />
                </mesh>
                {/* Bright yellow architectural entrance arch */}
                <mesh position={[-0.36, 0.25, 0.31]} castShadow>
                  <boxGeometry args={[0.06, 0.5, 0.06]} />
                  <meshStandardMaterial color="#eab308" roughness={0.45} />
                </mesh>
                <mesh position={[0.36, 0.25, 0.31]} castShadow>
                  <boxGeometry args={[0.06, 0.5, 0.06]} />
                  <meshStandardMaterial color="#eab308" roughness={0.45} />
                </mesh>
                <mesh position={[0, 0.5, 0.31]} castShadow>
                  <boxGeometry args={[0.78, 0.06, 0.06]} />
                  <meshStandardMaterial color="#eab308" roughness={0.45} />
                </mesh>
                {/* Accessible entrance ramp */}
                <mesh position={[-0.58, -0.05, 0.36]} rotation={[0.14, 0, 0]} receiveShadow>
                  <boxGeometry args={[0.4, 0.12, 0.45]} />
                  <meshStandardMaterial color="#c4bfb2" map={textures?.paverMap} roughness={0.85} />
                </mesh>
                <FasciaSign
                  title="COMPUTER SCIENCE & ENGG."
                  position={[0, 0.78, 0.29]}
                  width={1.5}
                  height={0.22}
                  bg="#252c31"
                  accent="#eab308"
                />
              </group>
            )}
            {b.id === "eee" && (
              <>
                <group position={[cx, 0.15, cz]} rotation={[0, angle, 0]}>
                  {/* Terracotta brick-red ground-floor cladding & cream brise-soleil bay centered along main facade */}
                  <mesh position={[0, b.height_units * 0.17, 0.03]} receiveShadow>
                    <boxGeometry args={[edge.length * 0.85, b.height_units * 0.34, 0.08]} />
                    <meshStandardMaterial
                      color="#c46a52"
                      map={textures?.terracottaMap}
                      bumpMap={textures?.terracottaBump}
                      bumpScale={0.02}
                      roughness={0.82}
                    />
                  </mesh>
                  <group position={[edge.length * 0.28, b.height_units * 0.58, 0.12]}>
                    <mesh castShadow>
                      <boxGeometry args={[0.72, b.height_units * 0.6, 0.16]} />
                      <meshStandardMaterial color="#c7ccd0" roughness={0.75} />
                    </mesh>
                    {[-0.22, -0.11, 0, 0.11, 0.22].map((ly) => (
                      <mesh key={ly} position={[0, ly, 0.09]}>
                        <boxGeometry args={[0.68, 0.025, 0.05]} />
                        <meshStandardMaterial color="#f0ece1" roughness={0.6} />
                      </mesh>
                    ))}
                  </group>
                </group>
                <group position={[entX, 0.15, entZ]} rotation={[0, entAngle, 0]}>
                  <FasciaSign
                    title="ELECTRICAL & ELECTRONICS"
                    position={[0, 0.54, 0.12]}
                    width={1.45}
                    height={0.2}
                    bg="#7a3225"
                    accent="#f3ebd8"
                  />
                </group>
              </>
            )}
            {b.id === "osm-133053079" && (
              <group position={[cx, 0.15, cz]} rotation={[0, angle, 0]}>
                {Array.from(
                  { length: Math.max(2, Math.floor(edge.length / 0.85)) },
                  (_, i) => (
                    <mesh
                      key={i}
                      position={[
                        -edge.length / 2 + (i + 0.5) * 0.85,
                        b.height_units / 2,
                        0.05,
                      ]}
                      castShadow
                    >
                      <boxGeometry args={[0.09, b.height_units, 0.14]} />
                      <meshStandardMaterial color="#7e9468" roughness={0.72} />
                    </mesh>
                  ),
                )}
                <FasciaSign
                  title="MECHANICAL ENGINEERING"
                  position={[0, 0.58, 0.14]}
                  width={1.45}
                  height={0.2}
                />
              </group>
            )}
            {b.id === "library" && (
              <group position={[entX, 0.15, entZ]} rotation={[0, entAngle, 0]}>
                {/* Glazed rotunda pavilion + concrete perimeter ring beams + crimson interior columns */}
                <mesh position={[0, b.height_units * 0.45, 0.1]}>
                  <cylinderGeometry args={[0.56, 0.56, b.height_units * 0.86, 20]} />
                  <meshStandardMaterial
                    color="#d8eef6"
                    map={textures?.windowMap}
                    roughnessMap={textures?.windowRoughness}
                    emissive="#183e4e"
                    emissiveIntensity={0.25}
                    metalness={0.48}
                    roughness={0.82}
                    envMapIntensity={1.25}
                    transparent
                    opacity={0.84}
                  />
                </mesh>
                {[-0.24, 0.24].map((ox) => (
                  <mesh key={ox} position={[ox, b.height_units * 0.45, 0.26]}>
                    <cylinderGeometry args={[0.045, 0.045, b.height_units * 0.84, 8]} />
                    <meshStandardMaterial color="#b91c1c" roughness={0.5} />
                  </mesh>
                ))}
                <mesh position={[0, -0.06, 0.1]} receiveShadow>
                  <cylinderGeometry args={[0.61, 0.62, 0.18, 20]} />
                  <meshStandardMaterial
                    color="#7f8179"
                    map={textures?.graniteMap}
                    roughness={0.86}
                  />
                </mesh>
                {[0.04, b.height_units * 0.45, b.height_units * 0.88].map((ry, idx) => (
                  <mesh key={idx} position={[0, ry, 0.1]} castShadow>
                    <cylinderGeometry args={[0.6, 0.6, 0.065, 20]} />
                    <meshStandardMaterial color="#e5e7e6" roughness={0.62} />
                  </mesh>
                ))}
                <mesh position={[0, b.height_units * 0.96, 0.1]} castShadow>
                  <coneGeometry args={[0.61, 0.18, 20]} />
                  <meshStandardMaterial color="#cfd5d8" roughness={0.6} />
                </mesh>
                <FasciaSign
                  title="CENTRAL LIBRARY"
                  subtitle="LEARNING RESOURCE CENTRE"
                  position={[0, 0.72, 0.72]}
                  width={1.35}
                  height={0.22}
                  bg="#1d2f3a"
                  accent="#eab308"
                />
              </group>
            )}
            {b.id === "food-court" && (
              <group position={[entX, 0.15, entZ]} rotation={[0, entAngle, 0]}>
                <FasciaSign
                  title="BIG MINGOS · FOOD COURT"
                  position={[0, 0.56, 0.16]}
                  width={1.35}
                  height={0.2}
                  bg="#3b2b20"
                  accent="#f59e0b"
                />
                <group position={[0.45, 0, 0.45]}>
                  {[
                    [-0.14, "#15803d"],
                    [0, "#1d4ed8"],
                    [0.14, "#b91c1c"],
                  ].map(([ox, col]) => (
                    <mesh
                      key={String(col)}
                      position={[Number(ox), 0.12, 0]}
                      castShadow
                    >
                      <boxGeometry args={[0.1, 0.24, 0.1]} />
                      <meshStandardMaterial color={String(col)} roughness={0.55} />
                    </mesh>
                  ))}
                </group>
              </group>
            )}
          </group>
        );
      })}
    </>
  );
}
