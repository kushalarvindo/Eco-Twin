import { useStudio } from "./CampusStudio";
import {
  SurfacePicker,
  ProposalObjects,
  ComparisonRender,
  MeasurementObjects,
  SunLight,
  WalkCamera,
  ExactReportPins,
  PanoramaScene,
  LandmarkDetails,
  CampusSky,
  MappedEntrances,
  CampusStreetscape,
} from "./StudioScene";
import { inside, surfaceHeightAt, walkable } from "./studio-math";
import type { Hotspots } from "./hotspots";
import { usePreferences } from "./preferences";
import ScenePalette from "./ScenePalette";
import {
  CampusTextureContext,
  applyShapeWorldUVs,
  applyWorldPlanarUVs,
  createCampusEnvironment,
  createCampusTextureSet,
  useCampusTextures,
} from "./campus-textures";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as Controls } from "three-stdlib";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import * as THREE from "three";
import data from "./campus-geographic.json";
import type { Report } from "./types";
import {
  campusInfrastructure,
  type InfrastructureAsset,
} from "./campus-features";
type Feature = (typeof data.buildings)[number];
function Diagnostics() {
  const frames = useRef(0);
  useFrame(({ gl,camera }) => {
    gl.domElement.dataset.cameraPosition=JSON.stringify(camera.position.toArray());
    gl.domElement.dataset.cameraType=camera.type;
    gl.domElement.dataset.renderFrames = String(++frames.current);
    gl.domElement.dataset.drawCalls = String(gl.info.render.calls);
    gl.domElement.dataset.triangles = String(gl.info.render.triangles);
  });
  return null;
}
function shape(points: number[][], holes?: number[][][]) {
  const s = new THREE.Shape();
  points.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  if (holes?.length) {
    holes.forEach((ring) => {
      if (ring.length < 3) return;
      const h = new THREE.Path();
      ring.forEach(([x, z], i) => (i ? h.lineTo(x, -z) : h.moveTo(x, -z)));
      h.closePath();
      s.holes.push(h);
    });
  }
  return s;
}
function BuildingName({
  name,
  position,
}: {
  name: string;
  position: [number, number, number];
}) {
  const { accent } = usePreferences();
  const labelBackground = accent === "ocean" ? "#132a3af0" : accent === "clay" ? "#322119f0" : "#152219f0";
  const labelBorder = accent === "ocean" ? "#72b8df" : accent === "clay" ? "#dca58a" : "#4d7a55";
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 140;
    const ctx = canvas.getContext("2d")!;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(14, 14, 996, 112, 56);
      ctx.fillStyle = labelBackground;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = labelBorder;
      ctx.stroke();
    } else {
      ctx.fillStyle = labelBackground;
      ctx.fillRect(14, 14, 996, 112);
    }
    ctx.fillStyle = "#f2f7ef";
    ctx.font = "bold 42px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(name, 512, 70, 920);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [name, labelBackground, labelBorder]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite
      position={position}
      scale={[26, 3.4, 1]}
      renderOrder={100}
      raycast={() => {}}
    >
      <spriteMaterial map={texture} depthTest={false} depthWrite={false} />
    </sprite>
  );
}

function IssuePinBadge({
  count,
  position,
  onClick,
}: {
  count: number;
  position: [number, number, number];
  onClick: (e: any) => void;
}) {
  const [hovered, setHovered] = useState(false);

  // Gradient colors based on count:
  // 1-2: Warning amber / gold
  // 3-5: High activity vivid orange
  // 6+: Critical crimson red
  const { bgGradient, ringColor, emissiveColor } = useMemo(() => {
    if (count >= 6) {
      return {
        bgGradient: ["#dc2626", "#991b1b"],
        ringColor: "#ef4444",
        emissiveColor: "#b91c1c",
      };
    } else if (count >= 3) {
      return {
        bgGradient: ["#ea580c", "#c2410c"],
        ringColor: "#f97316",
        emissiveColor: "#c2410c",
      };
    } else {
      return {
        bgGradient: ["#eab308", "#ca8a04"],
        ringColor: "#fde047",
        emissiveColor: "#ca8a04",
      };
    }
  }, [count]);

  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d")!;

    ctx.clearRect(0, 0, 256, 256);

    // Drop shadow for high-contrast visibility against any roof
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 6;

    // Outer white halo / ring
    ctx.beginPath();
    ctx.arc(128, 128, 98, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    // Reset shadow
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;

    // Gradient circle
    const grad = ctx.createLinearGradient(128, 30, 128, 226);
    grad.addColorStop(0, bgGradient[0]);
    grad.addColorStop(1, bgGradient[1]);
    ctx.beginPath();
    ctx.arc(128, 128, 86, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle inner stroke
    ctx.lineWidth = 4;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.stroke();

    // Center bold number
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const fontSize = count > 99 ? 80 : count > 9 ? 94 : 110;
    ctx.font = `bold ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    ctx.fillText(String(count), 128, 134);

    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [count, bgGradient]);

  useEffect(() => () => texture.dispose(), [texture]);

  const [x, y, z] = position;

  return (
    <group
      position={[x, y, z]}
      onClick={onClick}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHovered(false);
        document.body.style.cursor = "auto";
      }}
    >
      {/* Roof surface contact ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
        <ringGeometry args={[0.35, 0.65, 24]} />
        <meshBasicMaterial
          color={ringColor}
          transparent
          opacity={hovered ? 0.95 : 0.7}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Sleek metallic pin stalk */}
      <mesh position={[0, 0.9, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.03, 1.8, 12]} />
        <meshStandardMaterial
          color="#334155"
          metalness={0.85}
          roughness={0.2}
        />
      </mesh>

      {/* Base collar bead */}
      <mesh position={[0, 1.8, 0]} castShadow>
        <sphereGeometry args={[0.22, 16, 16]} />
        <meshStandardMaterial
          color={ringColor}
          emissive={emissiveColor}
          emissiveIntensity={0.6}
          roughness={0.3}
          metalness={0.2}
        />
      </mesh>

      {/* 3D Billboard Number Badge */}
      <sprite
        position={[0, 2.7, 0]}
        scale={hovered ? [4.6, 4.6, 1] : [3.8, 3.8, 1]}
        renderOrder={250}
      >
        <spriteMaterial map={texture} depthTest={false} depthWrite={false} />
      </sprite>
    </group>
  );
}

function wallStuccoColor(p: Feature) {
  if (p.tags.building === "construction") return "#d6c8b0";
  if (p.id === "admin") return "#e6ebe6";
  if (p.id === "library" || p.name.toLowerCase().includes("library")) return "#efede7";
  if (p.id === "food-court" || p.name.toLowerCase().includes("food")) return "#ebd9c0";
  if (p.id === "osm-133052568") return "#ebd1b9";
  if (p.id === "osm-133052565") return "#ece3d3";
  if (
    p.id === "osm-133117221" ||
    p.name.toLowerCase().includes("hostel") ||
    p.id === "osm-581289525"
  )
    return "#ebe0cf";
  if (p.id === "osm-133053079" || p.id === "civil" || p.id === "cse") return "#eae4d5";
  return "#e2dfd4";
}

function Footprint({
  metric,
  p,
  selected,
  onSelect,
  green,
  reportsForZone = [],
  onReport,
  scenarioReduction,
  isHeatmap = false,
}: {
  metric?: { color: string; label: string };
  p: Feature;
  selected: string;
  onSelect: (s: string) => void;
  green: boolean;
  reportsForZone?: Report[];
  onReport: (r: Report) => void;
  scenarioReduction?: number | null;
  isHeatmap?: boolean;
}) {
  const studio = useStudio();
  const textures = useCampusTextures();
  const holes = (p as { holes?: number[][][] }).holes;
  const isRoof = p.tags.building === "roof";
  const cut = studio?.mode === "cutaway" && p.id === selected && !isRoof;
  const level = Math.max(
    1,
    Math.min(studio?.floor ?? 1, Math.ceil((p.height_m - 0.01) / 3.2)),
  );
  const clip = useMemo(
    () =>
      cut
        ? [
            new THREE.Plane(
              new THREE.Vector3(0, -1, 0),
              (level * 3.2) / 6 + 0.15,
            ),
          ]
        : [],
    [cut, level],
  );
  const slab = useMemo(
    () =>
      new THREE.ExtrudeGeometry(shape(p.points, holes), {
        depth: 0.035,
        bevelEnabled: false,
      }),
    [p, holes],
  );
  const plinthGeom = useMemo(
    () =>
      isRoof
        ? null
        : new THREE.ExtrudeGeometry(shape(p.points, holes), {
            depth: 0.19,
            bevelEnabled: false,
          }),
    [p, holes, isRoof],
  );
  useEffect(
    () => () => {
      slab.dispose();
      plinthGeom?.dispose();
    },
    [slab, plinthGeom],
  );
  const [hover, setHover] = useState(false);
  const active = p.id === selected;
  const geometry = useMemo(
    () =>
      new THREE.ExtrudeGeometry(shape(p.points, holes), {
        depth: isRoof ? 0.14 : p.height_units,
        bevelEnabled: false,
      }),
    [p, holes, isRoof],
  );
  const roof = useMemo(
    () => new THREE.ShapeGeometry(shape(p.points, holes)),
    [p, holes],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      roof.dispose();
    },
    [geometry, roof],
  );
  const canopyColumns = useMemo(() => {
    if (!isRoof) return [];
    const step = Math.max(1, Math.floor(p.points.length / 8));
    const cols: [number, number][] = [];
    for (let i = 0; i < p.points.length - 1; i += step) {
      cols.push([p.points[i][0], p.points[i][1]]);
    }
    return cols;
  }, [isRoof, p.points]);
  const construction = p.tags.building === "construction";
  const roofMicroOffset = (Math.abs(Number(p.osm_id) || 0) % 11) * 0.0018;
  return (
    <group
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setHover(false);
        document.body.style.cursor = "auto";
      }}
    >
      {(hover || active) && (
        <BuildingName
          name={
            metric
              ? p.name + " · " + metric.label
              : p.name + " · ≈ " + p.height_m.toFixed(1) + " m"
          }
          position={[
            p.centroid[0],
            cut ? (level * 3.2) / 6 + 1 : p.height_units + 3,
            p.centroid[1],
          ]}
        />
      )}
      {/* Heatmap ground thermal halo */}
      {isHeatmap && reportsForZone.length > 0 && (
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[p.centroid[0], 0.04, p.centroid[1]]}
        >
          <circleGeometry
            args={[4 + Math.min(reportsForZone.length * 1.5, 14), 32]}
          />
          <meshBasicMaterial
            color={
              reportsForZone.length >= 6
                ? "#dc2626"
                : reportsForZone.length >= 3
                  ? "#ea580c"
                  : "#eab308"
            }
            transparent
            opacity={0.32}
            depthWrite={false}
          />
        </mesh>
      )}
      {/* Ground contact shadow plinth */}
      <mesh
        geometry={roof}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[-p.centroid[0] * 0.015, 0.02, -p.centroid[1] * 0.015]}
        scale={[1.015, 1.015, 1]}
      >
        <meshBasicMaterial
          color="#000000"
          opacity={0.14}
          transparent
          depthWrite={false}
        />
      </mesh>
      {/* Granite architectural skirting base plinth */}
      {plinthGeom && !cut && (
        <mesh
          geometry={plinthGeom}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[-p.centroid[0] * 0.004, 0, -p.centroid[1] * 0.004]}
          scale={[1.004, 1.004, 1]}
          receiveShadow
        >
          <meshStandardMaterial
            color="#888981"
            map={textures?.graniteMap}
            roughness={0.86}
          />
        </mesh>
      )}
      {/* Open pavilion support columns for building=roof structures */}
      {isRoof &&
        canopyColumns.map(([cx, cz], i) => (
          <mesh
            key={i}
            position={[cx, (p.height_units + 0.1) / 2 + 0.06, cz]}
            castShadow
            receiveShadow
          >
            <cylinderGeometry args={[0.055, 0.075, p.height_units, 8]} />
            <meshStandardMaterial color="#676f6b" roughness={0.65} metalness={0.25} />
          </mesh>
        ))}
      {/* Extruded building walls (or elevated canopy slab for building=roof) */}
      <mesh
        userData={{ campusSurface: true }}
        geometry={geometry}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, isRoof ? p.height_units + 0.04 : 0.15, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          if (e.delta > 5) return;
          e.stopPropagation();
          if (studio?.mode !== "walk") onSelect(p.id);
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHover(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          setHover(false);
          document.body.style.cursor = "auto";
        }}
      >
        {metric ? (
          <meshStandardMaterial
            clippingPlanes={clip}
            color={metric.color}
            emissive={
              isHeatmap && reportsForZone.length > 0
                ? reportsForZone.length >= 6
                  ? "#991b1b"
                  : reportsForZone.length >= 3
                    ? "#c2410c"
                    : "#ca8a04"
                : "#000000"
            }
            emissiveIntensity={
              isHeatmap && reportsForZone.length > 0 ? 0.35 : 0
            }
            roughness={0.65}
            metalness={0.08}
          />
        ) : (
          <meshStandardMaterial
            clippingPlanes={clip}
            color={
              active && (studio?.mode !== "walk" || Boolean(scenarioReduction))
                ? scenarioReduction
                  ? new THREE.Color("#b4c6a8").lerp(
                      new THREE.Color("#467442"),
                      scenarioReduction / 100,
                    )
                  : "#9ac29a"
                : hover
                  ? "#decaa2"
                  : green
                    ? "#d5d9cb"
                    : wallStuccoColor(p)
            }
            map={textures?.stuccoMap}
            bumpMap={textures?.stuccoBump}
            bumpScale={0.018}
            roughness={0.8}
            metalness={0.04}
            envMapIntensity={0.35}
            transparent={construction}
            opacity={construction ? 0.68 : 1}
          />
        )}
      </mesh>
      {/* Building roof surface */}
      <mesh
        visible={!cut}
        userData={{ campusSurface: true }}
        geometry={roof}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, p.height_units + (isRoof ? 0.19 : 0.16) + roofMicroOffset, 0]}
        receiveShadow
        onClick={(e) => {
          if (e.delta > 5) return;
          e.stopPropagation();
          if (studio?.mode !== "walk") onSelect(p.id);
        }}
      >
        {metric ? (
          <meshStandardMaterial
            color={metric.color}
            emissive={
              isHeatmap && reportsForZone.length > 0
                ? reportsForZone.length >= 6
                  ? "#dc2626"
                  : reportsForZone.length >= 3
                    ? "#ea580c"
                    : "#eab308"
                : "#000000"
            }
            emissiveIntensity={
              isHeatmap && reportsForZone.length > 0 ? 0.25 : 0
            }
            roughness={0.55}
            metalness={0.08}
            polygonOffset
            polygonOffsetFactor={-1}
            side={THREE.DoubleSide}
          />
        ) : (
          <meshStandardMaterial
            color={
              active && studio?.mode !== "walk"
                ? "#d2e3c2"
                : construction
                  ? "#b5aa93"
                  : isRoof
                    ? "#cfd6cc"
                    : "#ece8dd"
            }
            map={isRoof ? textures?.stuccoMap : textures?.roofMap}
            bumpMap={isRoof ? textures?.stuccoBump : textures?.roofBump}
            bumpScale={0.014}
            roughness={0.68}
            metalness={0.06}
            polygonOffset
            polygonOffsetFactor={-1}
            side={THREE.DoubleSide}
          />
        )}
      </mesh>
      {/* Architectural roof coping parapet edge */}
      <lineSegments
        visible={!cut}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, p.height_units + (isRoof ? 0.2 : 0.175) + roofMicroOffset, 0]}
      >
        <edgesGeometry args={[roof]} />
        <lineBasicMaterial color={active ? "#3e6d38" : "#afa998"} />
      </lineSegments>
      {cut &&
        Array.from({ length: level }, (_, i) => (
          <mesh
            key={i}
            geometry={slab}
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, 0.18 + (i * 3.2) / 6, 0]}
          >
            <meshStandardMaterial
              color={i === level - 1 ? "#e1bb78" : "#b2c7c2"}
              side={THREE.DoubleSide}
            />
          </mesh>
        ))}
      {active && (
        <lineSegments rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.15, 0]}>
          <edgesGeometry args={[geometry]} />
          <lineBasicMaterial color="#355e2f" />
        </lineSegments>
      )}
      {reportsForZone.length > 0 && (
        <IssuePinBadge
          count={reportsForZone.length}
          position={[p.centroid[0], p.height_units + 0.16, p.centroid[1]]}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(p.id);
            onReport(reportsForZone[0]);
          }}
        />
      )}
    </group>
  );
}
function Roads({ layer }: { layer?: string }) {
  const display = usePreferences();
  const textures = useCampusTextures();
  const { walkwaysGeom, curbsGeom, serviceGeom, parkingGeom } = useMemo(() => {
    const walkChunks: THREE.BufferGeometry[] = [];
    const curbChunks: THREE.BufferGeometry[] = [];
    const serviceChunks: THREE.BufferGeometry[] = [];
    const parkingChunks: THREE.BufferGeometry[] = [];
    for (const road of data.roads) {
      const isWalkway = ["footway", "pedestrian", "path", "steps"].includes(
        road.tags.highway || "",
      );
      const target = isWalkway ? walkChunks : serviceChunks;
      for (let i = 1; i < road.points.length; i++) {
        const [ax, az] = road.points[i - 1],
          [bx, bz] = road.points[i];
        const dx = bx - ax,
          dz = bz - az;
        const length = Math.hypot(dx, dz);
        if (!length) continue;
        const angle = -Math.atan2(dz, dx);
        const mx = (ax + bx) / 2,
          mz = (az + bz) / 2;
        const g = new THREE.BoxGeometry(length, 0.025, road.width_units);
        g.rotateY(angle);
        g.translate(mx, 0.12, mz);
        target.push(g);

        const curb = new THREE.BoxGeometry(
          length,
          0.02,
          road.width_units + 0.08,
        );
        curb.rotateY(angle);
        curb.translate(mx, 0.105, mz);
        curbChunks.push(curb);
      }
    }
    const rawParking = (
      data as unknown as {
        parking_areas?: { id: string; points: number[][] }[];
      }
    ).parking_areas;
    if (rawParking) {
      for (const p of rawParking) {
        if (p.points.length < 3) continue;
        const g = new THREE.ShapeGeometry(shape(p.points));
        g.rotateX(-Math.PI / 2);
        g.translate(0, 0.095, 0);
        parkingChunks.push(g);
      }
    }
    const walkwaysGeom = walkChunks.length ? mergeGeometries(walkChunks) : null;
    if (walkwaysGeom) applyWorldPlanarUVs(walkwaysGeom, 0.55);
    const curbsGeom = curbChunks.length ? mergeGeometries(curbChunks) : null;
    if (curbsGeom) applyWorldPlanarUVs(curbsGeom, 0.45);
    const serviceGeom = serviceChunks.length
      ? mergeGeometries(serviceChunks)
      : null;
    if (serviceGeom) applyWorldPlanarUVs(serviceGeom, 1.25);
    const parkingGeom = parkingChunks.length
      ? mergeGeometries(parkingChunks)
      : null;
    if (parkingGeom) applyWorldPlanarUVs(parkingGeom, 1.25);
    walkChunks.forEach((g) => g.dispose());
    curbChunks.forEach((g) => g.dispose());
    serviceChunks.forEach((g) => g.dispose());
    parkingChunks.forEach((g) => g.dispose());
    return { walkwaysGeom, curbsGeom, serviceGeom, parkingGeom };
  }, []);

  useEffect(
    () => () => {
      walkwaysGeom?.dispose();
      curbsGeom?.dispose();
      serviceGeom?.dispose();
      parkingGeom?.dispose();
    },
    [walkwaysGeom, curbsGeom, serviceGeom, parkingGeom],
  );

  return (
    <>
      {parkingGeom && (
        <mesh geometry={parkingGeom} receiveShadow>
          <meshStandardMaterial
            color={display.dark ? "#636a6e" : "#9da4a8"}
            map={textures?.asphaltMap}
            bumpMap={textures?.asphaltBump}
            bumpScale={0.015}
            roughness={0.86}
            metalness={0.04}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}
      {curbsGeom && (
        <mesh geometry={curbsGeom} receiveShadow>
          <meshStandardMaterial
            color={display.dark ? "#8b877d" : "#dcd8cc"}
            map={textures?.curbMap}
            roughness={0.86}
            metalness={0.02}
          />
        </mesh>
      )}
      {walkwaysGeom && (
        <mesh geometry={walkwaysGeom} receiveShadow>
          <meshStandardMaterial
            color={
              layer === "walkways"
                ? "#448151"
                : display.dark
                  ? "#9b968a"
                  : "#e3dcd0"
            }
            map={layer === "walkways" ? null : textures?.paverMap}
            bumpMap={layer === "walkways" ? null : textures?.paverBump}
            bumpScale={0.018}
            roughness={0.82}
            metalness={0.02}
          />
        </mesh>
      )}
      {serviceGeom && (
        <mesh geometry={serviceGeom} receiveShadow>
          <meshStandardMaterial
            color={
              layer === "walkways"
                ? "#7c776b"
                : display.dark
                  ? "#666e73"
                  : "#969ea4"
            }
            map={layer === "walkways" ? null : textures?.asphaltMap}
            bumpMap={layer === "walkways" ? null : textures?.asphaltBump}
            bumpScale={0.014}
            roughness={0.8}
            metalness={0.05}
          />
        </mesh>
      )}
    </>
  );
}

function WalkRouteLine({ route }: { route?: { points: number[][] } | null }) {
  const lineObj = useMemo(() => {
    if (!route) return null;
    const geom = new THREE.BufferGeometry().setFromPoints(
      route.points.map(([x, z]) => new THREE.Vector3(x, 0.35, z)),
    );
    const mat = new THREE.LineBasicMaterial({
      color: 0x2d7742,
    });
    return new THREE.Line(geom, mat);
  }, [route]);

  useEffect(
    () => () => {
      lineObj?.geometry.dispose();
      (lineObj?.material as THREE.Material)?.dispose();
    },
    [lineObj],
  );

  if (!lineObj) return null;
  return <primitive object={lineObj} />;
}

function InfrastructurePins({
  onSelectAsset,
}: {
  onSelectAsset?: (asset: InfrastructureAsset) => void;
}) {
  return (
    <group>
      {campusInfrastructure.map((asset) => (
        <group
          key={asset.id}
          position={asset.position}
          onClick={(e) => {
            e.stopPropagation();
            onSelectAsset?.(asset);
          }}
          onPointerOver={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "auto";
          }}
        >
          {/* Ground Contact Shadow */}
          <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.55, 12]} />
            <meshBasicMaterial
              color="#000000"
              opacity={0.2}
              transparent
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 0.75, 0]} castShadow>
            <sphereGeometry args={[0.65, 16, 16]} />
            <meshStandardMaterial
              color={
                asset.category === "Energy"
                  ? "#d67c29"
                  : asset.category === "Water"
                    ? "#3577a3"
                    : "#358a52"
              }
              emissive={
                asset.category === "Energy"
                  ? "#784210"
                  : asset.category === "Water"
                    ? "#144566"
                    : "#154d2a"
              }
              roughness={0.3}
              metalness={0.4}
            />
          </mesh>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.07, 0.12, 0.4, 8]} />
            <meshStandardMaterial
              color="#303830"
              roughness={0.7}
              metalness={0.2}
            />
          </mesh>
          <BuildingName name={asset.name} position={[0, 2.2, 0]} />
        </group>
      ))}
    </group>
  );
}
function ArchitecturalFacades({ exclude }: { exclude?: string }) {
  const { invalidate } = useThree();
  const textures = useCampusTextures();
  const { glassTransforms, trimTransforms, bandTransforms } = useMemo(() => {
    const glassTransforms: THREE.Matrix4[] = [];
    const trimTransforms: THREE.Matrix4[] = [];
    const bandTransforms: THREE.Matrix4[] = [];
    const obj = new THREE.Object3D();

    const addMatrix = (
      list: THREE.Matrix4[],
      px: number,
      py: number,
      pz: number,
      rotY: number,
      sx = 1,
      sy = 1,
      sz = 1,
    ) => {
      obj.position.set(px, py, pz);
      obj.rotation.set(0, rotY, 0);
      obj.scale.set(sx, sy, sz);
      obj.updateMatrix();
      list.push(obj.matrix.clone());
    };

    for (const p of data.buildings) {
      if (
        p.tags.building === "construction" ||
        p.tags.building === "roof" ||
        p.id === exclude
      )
        continue;
      const mappedLevels = Number(p.tags["building:levels"]);
      const floors = Math.max(
        1,
        Math.min(
          50,
          Number.isFinite(mappedLevels) && mappedLevels > 0
            ? Math.round(mappedLevels)
            : Math.round(p.height_m / 3.2),
        ),
      );
      const floorHeight = p.height_units / floors;
      const holes = (p as { holes?: number[][][] }).holes ?? [];
      const rings = [p.points, ...holes];

      const inSolid = (x: number, z: number) =>
        inside([x, z], p.points) && !holes.some((h) => inside([x, z], h));

      for (const ring of rings) {
        for (let e = 1; e < ring.length; e++) {
          const [ax, az] = ring[e - 1],
            [bx, bz] = ring[e],
            dx = bx - ax,
            dz = bz - az,
            len = Math.hypot(dx, dz);
          if (len < 0.75) continue;

          const angle = -Math.atan2(dz, dx);
          let nx = -dz / len,
            nz = dx / len;
          const mx = (ax + bx) / 2,
            mz = (az + bz) / 2;
          if (inSolid(mx + nx * 0.1, mz + nz * 0.1)) {
            nx = -nx;
            nz = -nz;
          }

          // Continuous horizontal floor slab / lintel bands on long facades
          if (len >= 1.2) {
            for (let floor = 1; floor <= floors; floor++) {
              addMatrix(
                bandTransforms,
                mx + nx * 0.02,
                0.15 + floor * floorHeight,
                mz + nz * 0.02,
                angle,
                len,
                0.055,
                0.045,
              );
            }
          }

          const count = Math.floor(len / 0.65);
          for (let j = 1; j <= count; j++) {
            const t = j / (count + 1);
            const wx = ax + dx * t;
            const wz = az + dz * t;

            // Vertical structural column pilasters every 2 window bays
            if (j % 2 === 1 && len > 1.3) {
              addMatrix(
                bandTransforms,
                ax + dx * ((j - 0.5) / (count + 1)) + nx * 0.022,
                0.15 + p.height_units / 2,
                az + dz * ((j - 0.5) / (count + 1)) + nz * 0.022,
                angle,
                0.075,
                p.height_units,
                0.05,
              );
            }

            for (let floor = 0; floor < floors; floor++) {
              const wy = 0.15 + (floor + 0.54) * floorHeight;
              // Tinted sky-reflective window pane
              addMatrix(
                glassTransforms,
                wx + nx * 0.014,
                wy,
                wz + nz * 0.014,
                angle,
                0.22,
                0.22,
                0.022,
              );
              // Concrete window surround trim
              addMatrix(
                trimTransforms,
                wx + nx * 0.008,
                wy,
                wz + nz * 0.008,
                angle,
                0.27,
                0.26,
                0.02,
              );
              // Projecting sunshade concrete chajja above each window
              addMatrix(
                trimTransforms,
                wx + nx * 0.045,
                wy + 0.135,
                wz + nz * 0.045,
                angle,
                0.31,
                0.036,
                0.095,
              );
            }
          }
        }
      }
    }
    return { glassTransforms, trimTransforms, bandTransforms };
  }, [exclude]);

  const glassRef = useRef<THREE.InstancedMesh>(null);
  const trimRef = useRef<THREE.InstancedMesh>(null);
  const bandRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const syncMesh = (
      ref: React.RefObject<THREE.InstancedMesh | null>,
      list: THREE.Matrix4[],
    ) => {
      if (!ref.current || list.length === 0) return;
      list.forEach((m, i) => ref.current!.setMatrixAt(i, m));
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    };
    syncMesh(glassRef, glassTransforms);
    syncMesh(trimRef, trimTransforms);
    syncMesh(bandRef, bandTransforms);
    invalidate();
  }, [glassTransforms, trimTransforms, bandTransforms, invalidate]);

  return (
    <>
      {glassTransforms.length > 0 && (
        <instancedMesh
          key={`g-${glassTransforms.length}`}
          ref={glassRef}
          args={[undefined, undefined, glassTransforms.length]}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color="#e8eff2"
            map={textures?.windowMap}
            roughnessMap={textures?.windowRoughness}
            bumpMap={textures?.windowBump}
            bumpScale={0.015}
            emissive="#122733"
            emissiveIntensity={0.22}
            roughness={0.88}
            metalness={0.48}
            envMapIntensity={1.25}
          />
        </instancedMesh>
      )}
      {trimTransforms.length > 0 && (
        <instancedMesh
          key={`t-${trimTransforms.length}`}
          ref={trimRef}
          args={[undefined, undefined, trimTransforms.length]}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color="#e2dcd0"
            bumpMap={textures?.stuccoBump}
            bumpScale={0.01}
            roughness={0.78}
            metalness={0.04}
          />
        </instancedMesh>
      )}
      {bandTransforms.length > 0 && (
        <instancedMesh
          key={`b-${bandTransforms.length}`}
          ref={bandRef}
          args={[undefined, undefined, bandTransforms.length]}
        >
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color="#d0c9b9"
            bumpMap={textures?.stuccoBump}
            bumpScale={0.012}
            roughness={0.82}
            metalness={0.03}
          />
        </instancedMesh>
      )}
    </>
  );
}

const campusTrees: [number, number][] = [
  [-13.5, -6.9],
  [-43.1, 7.6],
  [-46.5, 4.45],
  [-31.66, 15.37],
  [-12.46, 3.64],
  [1.69, -17.49],
  [0.07, -7.34],
  [3.6, -5.14],
  [9.29, 21.89],
  [-12.0, 3.5],
  [-28.7, -15.0],
  [-25.7, -11.9],
  [-31.7, -18.1],
  [-38.3, -11.4],
  [-39.9, -12.9],
  [-43.4, -6.2],
  [8.7, 21.1],
  [11.1, 22.5],
  [6.4, 19.7],
  [-17.2, 5.2],
];

const cricketPitchCenter =
  data.green.find((g) => g.id === "parking")?.centroid ?? [-16.07, -36.98];

function Ground() {
  const textures = useCampusTextures();
  const geom = useMemo(() => {
    const g = new THREE.ShapeGeometry(shape(data.boundary));
    applyShapeWorldUVs(g, 1.3);
    return g;
  }, []);
  const greens = useMemo(
    () =>
      data.green.map((p) => {
        const g = new THREE.ShapeGeometry(shape(p.points));
        applyShapeWorldUVs(g, 1.1);
        return {
          id: p.id,
          geom: g,
        };
      }),
    [],
  );
  const validTrees = useMemo(
    () => campusTrees.filter(([x, z]) => walkable(x, z)),
    [],
  );
  const display = usePreferences();
  useEffect(
    () => () => {
      geom.dispose();
      greens.forEach((g) => g.geom.dispose());
    },
    [geom, greens],
  );
  return (
    <>
      {/* Expansive Horizon Ground Base */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.05, 0]}
        receiveShadow
      >
        <planeGeometry args={[500, 500]} />
        <meshStandardMaterial
          color={display.dark ? "#596a66" : "#d8e3d3"}
          roughness={0.95}
          metalness={0.02}
        />
      </mesh>
      {/* Campus Boundary Terrain */}
      <mesh
        userData={{ campusSurface: true }}
        rotation={[-Math.PI / 2, 0, 0]}
        geometry={geom}
        receiveShadow
      >
        <meshStandardMaterial
          color={display.dark ? "#7d9179" : "#dce5cd"}
          map={textures?.grassMap}
          bumpMap={textures?.grassBump}
          bumpScale={0.015}
          roughness={0.92}
          metalness={0.02}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* Green Quadrangles & Lawns */}
      {greens.map((g) => (
        <mesh
          key={g.id}
          geometry={g.geom}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.08, 0]}
          receiveShadow
        >
          <meshStandardMaterial
            color={display.dark ? "#698f5c" : "#9dc17f"}
            map={textures?.grassMap}
            bumpMap={textures?.grassBump}
            bumpScale={0.016}
            roughness={0.88}
            metalness={0.02}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
      {/* Cricket & CS Sports Ground pitch strip & boundary ring */}
      <group position={[cricketPitchCenter[0], 0.086, cricketPitchCenter[1]]} rotation={[0, -0.78, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[0.55, 3.3]} />
          <meshStandardMaterial color="#cbb389" roughness={0.94} />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
          <ringGeometry args={[4.4, 4.52, 48]} />
          <meshBasicMaterial color="#eff4e8" transparent opacity={0.55} />
        </mesh>
      </group>
      {/* Varied Bengaluru Campus Trees: Royal Palms, Columnar Ashokas & Shade Canopies */}
      {validTrees.map(([x, z], i) => {
        const species = i % 3; // 0 = broad shade tree, 1 = palm, 2 = columnar ashoka
        const baseY = surfaceHeightAt(x, z);
        return (
          <group key={i} position={[x, baseY, z]}>
            <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[species === 2 ? 0.38 : 0.62, 12]} />
              <meshBasicMaterial
                color="#000000"
                opacity={0.14}
                transparent
                depthWrite={false}
              />
            </mesh>
            {species === 1 ? (
              <>
                <mesh position={[0, 0.86, 0]} rotation={[0.04, i, 0]} castShadow>
                  <cylinderGeometry args={[0.036, 0.075, 1.72, 6]} />
                  <meshStandardMaterial color="#6e5a47" roughness={0.9} />
                </mesh>
                <mesh position={[0, 1.74, 0]} castShadow>
                  <dodecahedronGeometry args={[0.16, 0]} />
                  <meshStandardMaterial color="#3c662e" roughness={0.8} />
                </mesh>
                {[0, 1, 2, 3, 4, 5, 6, 7].map((f) => {
                  const angle = (f * Math.PI * 2) / 8 + (i % 3) * 0.25;
                  return (
                    <group key={f} position={[0, 1.72, 0]} rotation={[0, angle, 0]}>
                      <mesh position={[0, 0.05, 0.24]} rotation={[-0.22, 0, 0]} castShadow>
                        <boxGeometry args={[0.2, 0.025, 0.48]} />
                        <meshStandardMaterial color="#4b7b39" roughness={0.78} />
                      </mesh>
                      <mesh position={[0, -0.02, 0.62]} rotation={[0.38, 0, 0]} castShadow>
                        <boxGeometry args={[0.14, 0.022, 0.42]} />
                        <meshStandardMaterial color="#3f6e30" roughness={0.8} />
                      </mesh>
                    </group>
                  );
                })}
              </>
            ) : species === 2 ? (
              <>
                <mesh position={[0, 0.35, 0]} castShadow>
                  <cylinderGeometry args={[0.05, 0.075, 0.7, 6]} />
                  <meshStandardMaterial color="#584637" roughness={0.92} />
                </mesh>
                <mesh position={[0, 1.05, 0]} castShadow>
                  <coneGeometry args={[0.32, 1.35, 8]} />
                  <meshStandardMaterial color="#3c6b35" roughness={0.82} />
                </mesh>
              </>
            ) : (
              <>
                <mesh position={[0, 0.14, 0]} castShadow>
                  <cylinderGeometry args={[0.085, 0.1, 0.28, 7]} />
                  <meshStandardMaterial color="#ece9e0" roughness={0.92} />
                </mesh>
                <mesh position={[0, 0.31, 0]} castShadow>
                  <cylinderGeometry args={[0.083, 0.085, 0.07, 7]} />
                  <meshStandardMaterial color="#b3392e" roughness={0.88} />
                </mesh>
                <mesh position={[0, 0.56, 0]} castShadow>
                  <cylinderGeometry args={[0.068, 0.082, 0.44, 7]} />
                  <meshStandardMaterial color="#584636" roughness={0.92} />
                </mesh>
                <mesh position={[0, 0.98, 0]} castShadow>
                  <dodecahedronGeometry args={[0.56, 1]} />
                  <meshStandardMaterial color="#426e37" roughness={0.82} />
                </mesh>
                <mesh position={[-0.22, 1.18, 0.14]} castShadow>
                  <dodecahedronGeometry args={[0.38, 1]} />
                  <meshStandardMaterial color="#518144" roughness={0.8} />
                </mesh>
                <mesh position={[0.2, 1.24, -0.12]} castShadow>
                  <dodecahedronGeometry args={[0.36, 1]} />
                  <meshStandardMaterial color="#5c8e4d" roughness={0.78} />
                </mesh>
              </>
            )}
          </group>
        );
      })}
    </>
  );
}
function Camera({
  command,
}: {
  command: {
    type: string;
    tick: number;
    position?: [number, number, number];
    target?: [number, number, number];
    zoom?: number;
  };
}) {
  const ref = useRef<Controls>(null);
  const { camera, size, invalidate, gl } = useThree();
  useEffect(() => {
    camera.zoom = Math.max(2.6, Math.min(10, size.width / 95));
    camera.updateProjectionMatrix();
    invalidate();
  }, [size.width, camera, invalidate]);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    if (command.type === "viewpoint" && command.position && command.target) {
      camera.position.set(...command.position);
      c.target.set(...command.target);
      if (command.zoom) camera.zoom = command.zoom;
    } else if (command.type === "reset") {
      camera.position.set(65, 65, 80);
      camera.zoom = Math.max(2.6, Math.min(10, size.width / 95));
      c.target.set(0, 0, 0);
    } else if (command.type === "top") {
      camera.position.set(0, 110, 0.1);
      c.target.set(0, 0, 0);
    } else {
      camera.zoom = THREE.MathUtils.clamp(
        camera.zoom * (command.type === "in" ? 1.2 : 1 / 1.2),
        2,
        25,
      );
    }
    camera.updateProjectionMatrix();
    c.update();
    invalidate();
  }, [command, camera, invalidate, size.width]);
  useEffect(() => {
    gl.domElement.dataset.renderer = "threejs-geographic";
    const raf = requestAnimationFrame(() => invalidate());
    const t = window.setTimeout(() => invalidate(), 60);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(t);
      document.body.style.cursor = "auto";
    };
  }, [gl, invalidate]);
  return (
    <OrbitControls
      ref={ref}
      makeDefault
      minZoom={2}
      maxZoom={30}
      maxPolarAngle={Math.PI / 2.5}
      enableDamping={true}
      dampingFactor={0.06}
    />
  );
}
function CampusLightingEnvironment({ dark }: { dark: boolean }) {
  const { gl, scene, invalidate } = useThree();
  useEffect(() => {
    const env = createCampusEnvironment(gl, dark);
    scene.environment = env;
    scene.environmentIntensity = dark ? 0.55 : 0.78;
    invalidate();
    const raf = requestAnimationFrame(() => invalidate());
    return () => {
      cancelAnimationFrame(raf);
      if (scene.environment === env) scene.environment = null;
      env.dispose();
    };
  }, [gl, scene, dark, invalidate]);
  return null;
}

function CampusTextureProvider({ children }: { children: ReactNode }) {
  const { gl, invalidate } = useThree();
  const textures = useMemo(
    () => createCampusTextureSet(gl.capabilities.getMaxAnisotropy()),
    [gl],
  );
  useEffect(() => {
    const raf = requestAnimationFrame(() => invalidate());
    return () => {
      cancelAnimationFrame(raf);
      textures.dispose();
    };
  }, [textures, invalidate]);
  return (
    <CampusTextureContext.Provider value={textures}>
      {children}
    </CampusTextureContext.Provider>
  );
}

function ContextLossGuard({ onLost }: { onLost: () => void }) {
  const { gl } = useThree();
  useEffect(() => {
    let alive = true;
    const handleLost = () => {
      if (alive) onLost();
    };
    gl.domElement.addEventListener("webglcontextlost", handleLost);
    return () => {
      alive = false;
      gl.domElement.removeEventListener("webglcontextlost", handleLost);
    };
  }, [gl, onLost]);
  return null;
}

export default function GeographicScene({
  heat,
  selected,
  onSelect,
  layer,
  command,
  reports,
  onReport,
  scenarioReduction,
  walkRoute,
  onSelectAsset,
}: {
  selected: string;
  onSelect: (s: string) => void;
  layer: string;
  command: {
    type: string;
    tick: number;
    position?: [number, number, number];
    target?: [number, number, number];
    zoom?: number;
  };
  heat?: Hotspots;
  reports: Report[];
  onReport: (r: Report) => void;
  scenarioReduction?: number | null;
  walkRoute?: { points: number[][] } | null;
  onSelectAsset?: (asset: InfrastructureAsset) => void;
}) {
  const studio = useStudio();
  const [lost, setLost] = useState(false);
  const display = usePreferences();
  const reportsByZone = useMemo(() => {
    const map = new Map<string, Report[]>();
    for (const r of reports) {
      if (r.status !== "Rejected" && r.status !== "Resolved") {
        const list = map.get(r.zone) || [];
        list.push(r);
        map.set(r.zone, list);
      }
    }
    return map;
  }, [reports]);
  if (lost)
    return (
      <div className="loading">
        3D graphics are unavailable. Select “2D map” to keep exploring.
      </div>
    );
  const isPano =
    studio?.mode === "panorama" &&
    studio.panoramas.some((p) => p.id === studio.panorama);
  return (
    <Canvas
      key="campus"
      shadows="soft"
      orthographic
      camera={{ position: [65, 65, 80], zoom: 8, near: 0.1, far: 450 }}
      frameloop="demand"
      dpr={display.quality === "low" ? 1 : [1, 2]}
      gl={{
        antialias: true,
        powerPreference: "high-performance",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: display.dark ? 1.06 : 1.08,
      }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
        gl.setClearColor(display.dark ? "#879d9d" : "#eaf0e9");
        gl.shadowMap.enabled = true;
        gl.shadowMap.type = THREE.PCFSoftShadowMap;
      }}
    >
      <ContextLossGuard onLost={() => setLost(true)} />
      <Diagnostics />
      {isPano ? (
        <PanoramaScene />
      ) : (
        <>
          <ScenePalette />
          <CampusSky dark={display.dark} />
          <CampusLightingEnvironment dark={display.dark} />
          <fog
            attach="fog"
            args={[display.dark ? "#6d8484" : "#dde9e9", 135, 375]}
          />
          <hemisphereLight
            color={display.dark ? "#dce8fb" : "#f0f5ff"}
            groundColor={display.dark ? "#a6ae92" : "#cbd8c0"}
            intensity={studio?.mode === "sun" ? 0.22 : display.dark ? 1.5 : 1.25}
          />
          <directionalLight
            position={[-42, 68, 38]}
            intensity={studio?.mode === "sun" ? 0 : display.dark ? 1.8 : 2.3}
            color={display.dark ? "#d6e5d3" : "#fffcf2"}
            castShadow
            shadow-mapSize={[2048, 2048]}
            shadow-camera-near={10}
            shadow-camera-far={240}
            shadow-camera-left={-85}
            shadow-camera-right={85}
            shadow-camera-top={85}
            shadow-camera-bottom={-85}
            shadow-bias={-0.0003}
            shadow-normalBias={0.02}
          />
          <directionalLight
            position={[45, 30, -35]}
            intensity={studio?.mode === "sun" ? 0 : display.dark ? 0.35 : 0.55}
            color="#c2d5e5"
          />
          <CampusTextureProvider>
            <Ground />
            <Roads layer={layer} />
            <CampusStreetscape dark={display.dark} />
            <WalkRouteLine route={walkRoute} />
            {(layer === "infrastructure" || layer === "green") && (
              <InfrastructurePins onSelectAsset={onSelectAsset} />
            )}
            {data.buildings.map((p) => (
              <Footprint
                metric={heat?.byId.get(p.id)}
                key={p.osm_id}
                p={p}
                selected={selected}
                onSelect={onSelect}
                green={layer === "green"}
                isHeatmap={layer === "heatmap"}
                scenarioReduction={scenarioReduction}
                reportsForZone={reportsByZone.get(p.id) || []}
                onReport={onReport}
              />
            ))}
            <ArchitecturalFacades
              exclude={studio?.mode === "cutaway" ? selected : undefined}
            />
            {studio?.mode !== "cutaway" && <LandmarkDetails />}
            {studio?.mode !== "cutaway" && <MappedEntrances />}
            <SurfacePicker />
            <ProposalObjects />
            <MeasurementObjects />
            <ExactReportPins reports={reports} onReport={onReport} />
            {studio?.mode === "edit" && studio.compare && <ComparisonRender />}
            {studio?.mode === "sun" && <SunLight />}
          </CampusTextureProvider>
          {studio?.mode === "walk" ? (
            <WalkCamera selected={selected} />
          ) : (
            <Camera command={command} />
          )}
        </>
      )}
    </Canvas>
  );
}
