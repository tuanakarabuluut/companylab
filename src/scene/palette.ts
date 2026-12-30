import { MeshLambertMaterial } from 'three';
import type { Activity } from '../simulation/types';

/** Taken from carbonless form sets, where every copy of a document has its own colour. */
export const COLORS = {
  field: 0xf3a9b8,
  ground: 0xec94a7,
  wall: 0xfffdfb,
  ink: 0x23297a,
  yellow: 0xffd23f,
  green: 0x45a884,
  blue: 0x4c7beb,
  red: 0xd92b3a,
  skin: [0xe9b48f, 0xc98d66, 0xf0c3a0, 0xd9a27a],
} as const;

const materials = new Map<number, MeshLambertMaterial>();

/** Shared material per colour, so that the scene stays cheap to draw. */
export function paint(color: number): MeshLambertMaterial {
  let material = materials.get(color);
  if (!material) {
    material = new MeshLambertMaterial({ color });
    materials.set(color, material);
  }
  return material;
}

export const DOCUMENT_COLOR: Record<Activity, number> = {
  requested: 0xffffff,
  approved: 0xffffff,
  budgetApproved: 0xffffff,
  rejected: 0xffffff,
  ordered: COLORS.yellow,
  orderCancelled: COLORS.yellow,
  received: COLORS.green,
  invoiced: COLORS.blue,
  queried: COLORS.blue,
  clarified: COLORS.blue,
  invoiceBlocked: COLORS.red,
  paid: COLORS.blue,
};
