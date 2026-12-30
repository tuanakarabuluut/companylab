import { BoxGeometry, Group, Mesh, Vector3 } from 'three';
import type { Simulation } from '../simulation/simulation';
import { WORKERS, type Place, type PurchaseCase, type Worker } from '../simulation/types';
import { COLORS, DOCUMENT_COLOR, paint } from './palette';
import type { Room } from './building';

const FLIGHT_SECONDS = 0.9;
const SHEET = { width: 0.5, thickness: 0.055, depth: 0.66 } as const;
const PILE_HEIGHT = 20;

interface Sheet {
  mesh: Mesh;
  place: Place;
  from: Vector3;
  target: Vector3;
  /** From 0 at take-off to 1 on landing. */
  progress: number;
}

interface Options {
  rooms: Record<Worker, Room>;
  entrance: Vector3;
  supplierPallet: Vector3;
  archive: Vector3;
  isMotionReduced: boolean;
  onDelivery: () => void;
}

/** Shows every open purchase as a sheet of paper that lies on, or flies to, somebody's desk. */
export class Paperwork {
  readonly object = new Group();
  private readonly sheets = new Map<string, Sheet>();
  private readonly geometry = new BoxGeometry(SHEET.width, SHEET.thickness, SHEET.depth);
  private simulation: Simulation | null = null;

  constructor(private readonly options: Options) {}

  update(simulation: Simulation, selectedCase: string | null, seconds: number): void {
    if (simulation !== this.simulation) this.reset(simulation);

    const targets = this.findTargets(simulation);
    for (const [caseId, target] of targets) {
      const purchase = simulation.cases.get(caseId);
      if (purchase) this.direct(purchase, target);
    }
    for (const [caseId, sheet] of this.sheets) {
      const isArchived = !targets.has(caseId);
      if (isArchived && sheet.place !== 'archive') {
        const purchase = simulation.cases.get(caseId);
        if (purchase) this.direct(purchase, this.options.archive);
      }
      this.move(sheet, caseId === selectedCase, seconds);
      if (isArchived && sheet.progress === 1) this.remove(caseId, sheet);
    }
  }

  private reset(simulation: Simulation): void {
    for (const [caseId, sheet] of this.sheets) this.remove(caseId, sheet);
    this.simulation = simulation;
  }

  private findTargets(simulation: Simulation): Map<string, Vector3> {
    const targets = new Map<string, Vector3>();
    for (const worker of WORKERS) {
      const { queue, seats } = simulation.desks[worker];
      const { pile, workSpots } = this.options.rooms[worker];
      queue.forEach((task, index) => targets.set(task.caseId, stack(pile, index)));
      seats.forEach(({ active }, index) => {
        const spot = workSpots[index];
        if (active && spot) targets.set(active.caseId, spot);
      });
    }
    let outside = 0;
    for (const purchase of simulation.cases.values()) {
      if (purchase.closedAt === null && !targets.has(purchase.id)) {
        targets.set(purchase.id, stack(this.options.supplierPallet, outside++));
      }
    }
    return targets;
  }

  private direct(purchase: PurchaseCase, target: Vector3): void {
    const sheet = this.sheets.get(purchase.id) ?? this.add(purchase);
    sheet.mesh.material = paint(DOCUMENT_COLOR[purchase.lastActivity]);
    if (sheet.target.equals(target)) return;

    const changesPlace = sheet.place !== purchase.place;
    if (changesPlace && purchase.place === 'warehouse') this.options.onDelivery();
    sheet.place = purchase.place;
    sheet.target.copy(target);
    if (changesPlace) {
      sheet.from.copy(sheet.mesh.position);
      sheet.progress = this.options.isMotionReduced ? 1 : 0;
    }
  }

  private add(purchase: PurchaseCase): Sheet {
    const mesh = new Mesh(this.geometry, paint(DOCUMENT_COLOR[purchase.lastActivity]));
    mesh.castShadow = true;
    mesh.userData.caseId = purchase.id;
    mesh.position.copy(this.options.entrance);
    this.object.add(mesh);
    const sheet: Sheet = {
      mesh,
      place: 'supplier',
      from: this.options.entrance.clone(),
      target: new Vector3(NaN),
      progress: this.options.isMotionReduced ? 1 : 0,
    };
    this.sheets.set(purchase.id, sheet);
    return sheet;
  }

  private move(sheet: Sheet, isSelected: boolean, seconds: number): void {
    const { mesh, from, target } = sheet;
    if (sheet.progress < 1) {
      sheet.progress = Math.min(1, sheet.progress + seconds / FLIGHT_SECONDS);
      const eased = sheet.progress * sheet.progress * (3 - 2 * sheet.progress);
      const lift = Math.sin(eased * Math.PI);
      mesh.position.lerpVectors(from, target, eased);
      // Fly in front of the building, because the shortest way leads through walls.
      mesh.position.z += lift * 2.8;
      mesh.position.y += lift * 0.8;
      mesh.rotation.set(lift * 0.9, eased * Math.PI * 2, 0);
    } else {
      mesh.position.lerp(target, Math.min(1, seconds * 10));
      mesh.rotation.set(0, 0, 0);
    }
    mesh.scale.setScalar(isSelected ? 1.9 : 1);
    if (isSelected) mesh.material = paint(COLORS.red);
  }

  private remove(caseId: string, sheet: Sheet): void {
    this.object.remove(sheet.mesh);
    this.sheets.delete(caseId);
  }
}

/** Position of a sheet in a pile that starts a new column when it becomes too high. */
function stack(base: Vector3, index: number): Vector3 {
  const column = Math.floor(index / PILE_HEIGHT);
  const level = index % PILE_HEIGHT;
  const untidiness = Math.sin(index * 12.9) * 0.05;
  return new Vector3(
    base.x - (column % 2) * 0.56 + untidiness,
    base.y + (level + 0.5) * (SHEET.thickness + 0.012),
    base.z + Math.floor(column / 2) * 0.7 - untidiness,
  );
}
