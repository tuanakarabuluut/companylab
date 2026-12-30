import {
  BoxGeometry,
  CylinderGeometry,
  Mesh,
  SphereGeometry,
  type BufferGeometry,
  type Object3D,
} from 'three';
import { paint } from './palette';

type Position = readonly [x: number, y: number, z: number];

function shape(geometry: BufferGeometry, color: number, [x, y, z]: Position): Mesh {
  const mesh = new Mesh(geometry, paint(color));
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Box placed by the centre of its base, which is how furniture stands on a floor. */
export function box(width: number, height: number, depth: number, color: number, at: Position) {
  const geometry = new BoxGeometry(width, height, depth).translate(0, height / 2, 0);
  return shape(geometry, color, at);
}

export function cylinder(top: number, bottom: number, height: number, color: number, at: Position) {
  const geometry = new CylinderGeometry(top, bottom, height, 20).translate(0, height / 2, 0);
  return shape(geometry, color, at);
}

export function ball(radius: number, color: number, at: Position) {
  return shape(new SphereGeometry(radius, 20, 14), color, at);
}

export function place<T extends Object3D>(object: T, [x, y, z]: Position, turn = 0): T {
  object.position.set(x, y, z);
  object.rotation.y = turn;
  return object;
}
