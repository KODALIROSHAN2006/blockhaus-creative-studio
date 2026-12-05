import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { PALETTE, type ToyMat, type ToyShape } from '../utils/math';

export type ToyGeoMap = Record<ToyShape, THREE.BufferGeometry>;
export type ToyMatMap = Record<ToyMat, THREE.MeshPhysicalMaterial>;

const S = 1.0;

export function createToyGeometries(): ToyGeoMap {
  const pebble = new THREE.SphereGeometry(0.74 * S, 48, 32);
  pebble.scale(1, 0.64, 0.88);
  return {
    cube: new RoundedBoxGeometry(1.15 * S, 1.15 * S, 1.15 * S, 6, 0.3 * S),
    brick: new RoundedBoxGeometry(2.3 * S, 1.15 * S, 1.15 * S, 6, 0.3 * S),
    ring: new THREE.TorusGeometry(0.62 * S, 0.3 * S, 28, 64),
    capsule: new THREE.CapsuleGeometry(0.44 * S, 1.15 * S, 12, 28),
    pebble,
  };
}

export function disposeToyGeometries(geo: ToyGeoMap): void {
  for (const key of Object.keys(geo) as ToyShape[]) {
    geo[key].dispose();
  }
}

export const COL: Record<ToyShape, Array<[number, number, number, number]>> = {
  cube: [[0, 0, 0, 0.66]],
  brick: [
    [-0.58, 0, 0, 0.6],
    [0.58, 0, 0, 0.6],
  ],
  ring: Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    return [Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0, 0.33] as [number, number, number, number];
  }),
  capsule: [
    [0, -0.58, 0, 0.46],
    [0, 0, 0, 0.46],
    [0, 0.58, 0, 0.46],
  ],
  pebble: [[0, 0, 0, 0.6]],
};

export const BR: Record<ToyShape, number> = {
  cube: 1.0,
  brick: 1.35,
  ring: 0.98,
  capsule: 1.08,
  pebble: 0.76,
};

export const MASS: Record<ToyShape, number> = {
  cube: 1.2,
  brick: 1.9,
  ring: 0.9,
  capsule: 1.05,
  pebble: 0.85,
};

export function createToyMaterials(env: THREE.Texture): ToyMatMap {
  return {
    orange: new THREE.MeshPhysicalMaterial({
      color: PALETTE.orange,
      roughness: 0.38,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
      envMap: env,
      envMapIntensity: 0.55,
    }),
    bone: new THREE.MeshPhysicalMaterial({
      color: PALETTE.bone,
      roughness: 0.55,
      clearcoat: 0.4,
      clearcoatRoughness: 0.25,
      envMap: env,
      envMapIntensity: 0.6,
    }),
    graphite: new THREE.MeshPhysicalMaterial({
      color: PALETTE.graphite,
      roughness: 0.82,
      envMap: env,
      envMapIntensity: 0.5,
    }),
    black: new THREE.MeshPhysicalMaterial({
      color: PALETTE.black,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      envMap: env,
      envMapIntensity: 1.2,
    }),
    lilac: new THREE.MeshPhysicalMaterial({
      color: 0x9d88ff,
      roughness: 0.6,
      sheen: 0.8,
      sheenColor: new THREE.Color(0xd9ceff),
      sheenRoughness: 0.45,
      envMap: env,
      envMapIntensity: 0.5,
    }),
  };
}

export function disposeToyMaterials(mats: ToyMatMap): void {
  for (const key of Object.keys(mats) as ToyMat[]) {
    mats[key].dispose();
  }
}

export const MAT_MIX: ToyMat[] = [
  'orange', 'orange', 'orange',
  'bone', 'bone', 'bone',
  'graphite', 'graphite',
  'black', 'black', 'black',
  'lilac',
];

export const SHAPE_MIX: ToyShape[] = [
  'cube', 'cube', 'brick', 'ring', 'ring', 'capsule', 'capsule', 'pebble',
];
