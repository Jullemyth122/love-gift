import type * as THREE from "three";

export interface DioramaProps {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
  showBase?: boolean;
}

export interface DioramaInstance {
  object: THREE.Group;
  update(t: number): void;
  dispose?(): void;
  ready?: Promise<void>;
}

export function applyDioramaTransform(group: THREE.Group, props: DioramaProps = {}) {
  if (props.position) group.position.set(...props.position);
  if (props.rotation) group.rotation.set(...props.rotation);
  if (props.scale !== undefined) group.scale.setScalar(props.scale);
}
