import {
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  ShadowMaterial,
  SRGBColorSpace,
  Vector3,
} from 'three';
import type { Worker } from '../simulation/types';
import { COLORS } from './palette';
import { Person, type Look } from './person';
import { ball, box, cylinder, place } from './shapes';

const ROOM = { width: 7.4, height: 3.7, depth: 4.6 } as const;
const HALF = ROOM.width / 2;
const DESK_HEIGHT = 1.02;

interface RoomPlan {
  column: -1 | 1;
  floor: 0 | 1;
  floorColor: number;
  look: Look;
}

const ROOMS: Record<Worker, RoomPlan> = {
  buyer: {
    column: -1,
    floor: 1,
    floorColor: COLORS.yellow,
    look: { skin: COLORS.skin[0], hair: 0x4a2b20, clothes: COLORS.green, hairstyle: 'bun' },
  },
  manager: {
    column: 1,
    floor: 1,
    floorColor: 0xc9d6fb,
    look: { skin: COLORS.skin[2], hair: 0x8d8f9c, clothes: COLORS.ink, hairstyle: 'short' },
  },
  warehouse: {
    column: -1,
    floor: 0,
    floorColor: 0xb9dfd0,
    look: { skin: COLORS.skin[1], hair: COLORS.yellow, clothes: COLORS.blue, hairstyle: 'cap' },
  },
  accountant: {
    column: 1,
    floor: 0,
    floorColor: 0xf9c7a8,
    look: { skin: COLORS.skin[3], hair: 0x2d2a35, clothes: COLORS.red, hairstyle: 'bald' },
  },
};

/** Later seats get a small desk of their own beside the main one. */
const SEATS = [0.5, 2.7, -2.8] as const;

const ADDED_LOOKS: readonly Look[] = [
  { skin: COLORS.skin[2], hair: 0x7a3f1d, clothes: COLORS.yellow, hairstyle: 'bun' },
  { skin: COLORS.skin[1], hair: 0x2d2a35, clothes: COLORS.wall, hairstyle: 'short' },
];

interface RoomState {
  /** 0 for an empty desk, 1 for a desk that cannot keep up. */
  strain: number;
  staffCount: number;
  isFirstAway: boolean;
  isBusy: readonly boolean[];
  isMotionReduced: boolean;
  seconds: number;
}

export class Room {
  readonly object = new Group();

  /** World positions used by the paper files. */
  readonly pile: Vector3;
  readonly workSpots: readonly Vector3[];
  readonly labelAnchor: Vector3;

  private readonly seats: { person: Person; object: Group }[];
  private readonly wall = new MeshLambertMaterial({ color: COLORS.wall });
  private readonly calm = new Color(COLORS.wall);
  private readonly strained = new Color(0xf4707b);

  constructor(readonly worker: Worker) {
    const { column, floor, floorColor, look } = ROOMS[worker];
    const x = column * (HALF + 0.1);
    const y = floor * (ROOM.height + 0.25);
    this.object.position.set(x, y, 0);
    this.object.userData.worker = worker;

    const back = new Mesh(new PlaneGeometry(ROOM.width, ROOM.height), this.wall);
    back.position.set(0, ROOM.height / 2, -ROOM.depth / 2 + 0.01);
    const rug = box(ROOM.width, 0.04, ROOM.depth, floorColor, [0, 0, 0]);

    this.seats = [look, ...ADDED_LOOKS].map((seatLook, index) => {
      const person = new Person(seatLook);
      person.object.add(cylinder(0.32, 0.38, 0.5, COLORS.ink, [0, 0, 0]));
      person.object.position.z = -0.75;
      const object = place(new Group(), [SEATS[index] ?? 0, 0, 0]);
      object.add(person.object);
      if (index > 0) object.add(...createSmallDesk());
      return { person, object };
    });

    this.object.add(back, rug, createWindow(-column * 1.9));
    this.object.add(...this.seats.map(({ object }) => object));
    this.object.add(...createDesk(), ...FURNITURE[worker]());

    this.pile = new Vector3(x - 1.05, y + DESK_HEIGHT, 0.2);
    this.workSpots = SEATS.map((seat) => new Vector3(x + seat, y + DESK_HEIGHT, 0.12));
    this.labelAnchor = new Vector3(x - HALF, y + ROOM.height + 0.12, ROOM.depth / 2);
  }

  update({ strain, staffCount, isFirstAway, isBusy, isMotionReduced, seconds }: RoomState): void {
    const target = this.calm.clone().lerp(this.strained, strain);
    this.wall.color.lerp(target, Math.min(1, seconds * 2));
    this.seats.forEach(({ person, object }, index) => {
      const isWorking = isBusy[index] === true;
      const isPresent = index < staffCount && !(index === 0 && isFirstAway);
      object.visible = isPresent || isWorking;
      person.update(isWorking && !isMotionReduced, seconds);
    });
  }
}

function createDesk() {
  return [
    box(3.4, 0.1, 1.3, COLORS.wall, [-0.2, DESK_HEIGHT - 0.1, 0.25]),
    box(0.12, DESK_HEIGHT - 0.1, 1.1, COLORS.ink, [-1.75, 0, 0.25]),
    box(0.12, DESK_HEIGHT - 0.1, 1.1, COLORS.ink, [1.35, 0, 0.25]),
    ...createTeaGlass([1.15, DESK_HEIGHT, 0.55]),
  ];
}

function createSmallDesk() {
  return [
    box(1.2, 0.1, 1.1, COLORS.wall, [0, DESK_HEIGHT - 0.1, 0.25]),
    box(0.1, DESK_HEIGHT - 0.1, 0.9, COLORS.ink, [-0.5, 0, 0.25]),
    box(0.1, DESK_HEIGHT - 0.1, 0.9, COLORS.ink, [0.5, 0, 0.25]),
  ];
}

function createTeaGlass([x, y, z]: [number, number, number]) {
  return [
    cylinder(0.14, 0.12, 0.03, COLORS.wall, [x, y, z]),
    cylinder(0.075, 0.055, 0.17, 0xb5412a, [x, y + 0.03, z]),
  ];
}

function createWindow(x: number) {
  const frame = new Group();
  const z = -ROOM.depth / 2 + 0.03;
  frame.add(
    box(1.7, 1.5, 0.05, COLORS.ink, [x, 1.45, z]),
    box(0.74, 1.34, 0.08, COLORS.field, [x - 0.41, 1.53, z]),
    box(0.74, 1.34, 0.08, COLORS.field, [x + 0.41, 1.53, z]),
  );
  return frame;
}

const FURNITURE: Record<Worker, () => Group[]> = {
  buyer: () => [place(createPlant(), [3, 0, -1.6]), place(createNoticeBoard(), [-1.7, 1.5, -2.2])],
  manager: () => [place(createPlant(), [-3, 0, -1.5]), place(createBookcase(), [2.5, 0, -1.9])],
  warehouse: () => [place(createShelves(), [-1.7, 0, -1.75])],
  accountant: () => [place(createSafe(), [1.95, 0, -1.6]), place(createCabinet(), [3.05, 0, -1.6])],
};

function createPlant(): Group {
  const plant = new Group();
  plant.add(cylinder(0.28, 0.2, 0.45, COLORS.ink, [0, 0, 0]));
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const leaf = ball(0.3, COLORS.green, [Math.cos(angle) * 0.25, 0.95, Math.sin(angle) * 0.25]);
    leaf.scale.set(0.45, 1.5, 0.45);
    leaf.rotation.set(Math.sin(angle) * 0.5, 0, -Math.cos(angle) * 0.5);
    plant.add(leaf);
  }
  return plant;
}

function createNoticeBoard(): Group {
  const board = new Group();
  board.add(box(2, 1.3, 0.06, COLORS.ink, [0, 0, 0]));
  const notes = [COLORS.yellow, COLORS.wall, COLORS.green, COLORS.wall, COLORS.blue, COLORS.yellow];
  notes.forEach((color, i) => {
    board.add(box(0.42, 0.42, 0.04, color, [-0.6 + (i % 3) * 0.6, i < 3 ? 0.7 : 0.15, 0.04]));
  });
  return board;
}

function createBookcase(): Group {
  const bookcase = new Group();
  bookcase.add(box(1.7, 2.5, 0.4, COLORS.ink, [0, 0, 0]));
  const spines = [COLORS.red, COLORS.yellow, COLORS.wall, COLORS.green, COLORS.blue, COLORS.wall];
  for (let shelf = 0; shelf < 3; shelf++) {
    spines.forEach((_, i) => {
      const color = spines[(i + shelf * 2) % spines.length] ?? COLORS.wall;
      const height = 0.48 + ((i * 7 + shelf) % 3) * 0.05;
      bookcase.add(box(0.2, height, 0.32, color, [-0.65 + i * 0.26, 0.15 + shelf * 0.78, 0.08]));
    });
  }
  return bookcase;
}

function createShelves(): Group {
  const shelves = new Group();
  const cartons = [0xd9a066, 0xe8b87d, COLORS.yellow, 0xd9a066, COLORS.blue];
  for (const x of [-1.6, 0, 1.6]) shelves.add(box(0.1, 2.9, 0.8, COLORS.ink, [x, 0, 0]));
  for (let level = 0; level < 3; level++) {
    const y = 0.15 + level * 0.95;
    shelves.add(box(3.3, 0.08, 0.8, COLORS.ink, [0, y, 0]));
    for (let i = 0; i < 4; i++) {
      const color = cartons[(i + level * 3) % cartons.length] ?? COLORS.yellow;
      const size = 0.5 + ((i + level) % 3) * 0.07;
      shelves.add(box(size, size, 0.55, color, [-1.2 + i * 0.8, y + 0.08, 0.05]));
    }
  }
  return shelves;
}

function createSafe(): Group {
  const safe = new Group();
  const dial = cylinder(0.17, 0.17, 0.08, COLORS.yellow, [0, 0.62, 0.45]);
  dial.rotation.x = Math.PI / 2;
  safe.add(box(1.05, 1.15, 0.9, COLORS.ink, [0, 0, 0]), dial);
  return safe;
}

function createCabinet(): Group {
  const cabinet = new Group();
  cabinet.add(box(0.85, 2, 0.8, COLORS.blue, [0, 0, 0]));
  for (let i = 0; i < 4; i++) {
    cabinet.add(box(0.72, 0.4, 0.06, COLORS.wall, [0, 0.1 + i * 0.48, 0.4]));
    cabinet.add(box(0.2, 0.05, 0.08, COLORS.ink, [0, 0.28 + i * 0.48, 0.43]));
  }
  return cabinet;
}

/** The parts of the building that are not rooms: slabs, walls, roof and sign. */
export function createShell(companyName: string): Group {
  const shell = new Group();
  const width = ROOM.width * 2 + 0.7;
  const height = ROOM.height * 2 + 0.5;
  for (const y of [-0.25, ROOM.height, ROOM.height * 2 + 0.25]) {
    shell.add(box(width, 0.25, ROOM.depth + 0.3, COLORS.wall, [0, y, 0]));
  }
  for (const x of [-width / 2 + 0.12, 0, width / 2 - 0.12]) {
    shell.add(box(0.22, height, ROOM.depth, COLORS.wall, [x, 0, 0]));
  }
  shell.add(box(width, height, 0.15, COLORS.wall, [0, 0, -ROOM.depth / 2 - 0.09]));

  const roof = ROOM.height * 2 + 0.5;
  shell.add(place(createSign(companyName), [-2.4, roof, 1.6]));
  shell.add(
    place(createSolarHeater(), [3.4, roof, -0.2]),
    place(createSolarHeater(), [5.6, roof, -0.2]),
  );
  return shell;
}

function createSign(text: string): Group {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 160;
  const context = canvas.getContext('2d') as CanvasRenderingContext2D;
  context.fillStyle = '#23297a';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#ffd23f';
  context.font = '700 112px "Familjen Grotesk", sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 6);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  const face = new Mesh(new PlaneGeometry(7, 1.09), new MeshBasicMaterial({ map: texture }));
  face.position.set(0, 0.85, 0.08);

  const sign = new Group();
  sign.add(box(7.1, 1.18, 0.12, COLORS.ink, [0, 0.26, 0]), face);
  for (const x of [-2.6, 2.6]) sign.add(box(0.12, 0.3, 0.12, COLORS.ink, [x, 0, 0]));
  return sign;
}

/** The solar water heater found on most roofs in Turkey. */
function createSolarHeater(): Group {
  const heater = new Group();
  const panel = box(1.5, 0.08, 1.6, COLORS.ink, [0, 0.45, 0.2]);
  panel.rotation.x = 0.6;
  const tank = cylinder(0.32, 0.32, 1.7, COLORS.wall, [0.85, 1.15, -0.65]);
  tank.rotation.z = Math.PI / 2;
  heater.add(panel, tank);
  for (const x of [-0.6, 0.6]) heater.add(box(0.07, 0.95, 0.07, COLORS.ink, [x, 0, -0.65]));
  return heater;
}

/** The delivery van outside. It drives in whenever goods arrive. */
export class Van {
  readonly object = new Group();
  private distance = 0;

  constructor(private readonly parkedAt: Vector3) {
    this.object.add(
      box(2.6, 1.6, 1.5, COLORS.wall, [-0.5, 0.4, 0]),
      box(1.1, 1.15, 1.45, COLORS.yellow, [1.35, 0.4, 0]),
      box(0.5, 0.5, 1.47, COLORS.ink, [1.55, 0.95, 0]),
      box(2.62, 0.25, 1.52, COLORS.yellow, [-0.5, 1, 0]),
    );
    for (const x of [-1.2, 1.2]) {
      for (const z of [-0.72, 0.72]) {
        const wheel = cylinder(0.36, 0.36, 0.2, COLORS.ink, [x, 0.36, z - 0.1]);
        wheel.rotation.x = Math.PI / 2;
        this.object.add(wheel);
      }
    }
  }

  arrive(): void {
    if (this.distance < 0.5) this.distance = 7;
  }

  update(seconds: number): void {
    this.distance *= Math.exp(-seconds * 3);
    this.object.position.copy(this.parkedAt);
    this.object.position.x -= this.distance;
  }
}

export function createGround(): Group {
  const ground = new Group();
  // Only the shadows are drawn, so the ground runs into the background without a horizon.
  const lawn = new Mesh(
    new PlaneGeometry(200, 200),
    new ShadowMaterial({ color: COLORS.ink, opacity: 0.2 }),
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.27;
  lawn.receiveShadow = true;
  ground.add(lawn, box(24, 0.06, 4.4, COLORS.ground, [-4.4, -0.27, 5.6]));
  for (const [x, z] of [
    [9.4, 1.5],
    [10.6, -0.8],
    [-9.6, -2],
  ] as const) {
    ground.add(cylinder(0.12, 0.16, 1.4, COLORS.ink, [x, -0.25, z]));
    const crown = ball(0.95, COLORS.green, [x, 2, z]);
    crown.scale.y = 1.35;
    ground.add(crown);
  }
  return ground;
}
