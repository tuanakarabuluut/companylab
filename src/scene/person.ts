import { CapsuleGeometry, Group, Mesh } from 'three';
import { paint } from './palette';
import { ball, box } from './shapes';

export interface Look {
  skin: number;
  hair: number;
  clothes: number;
  hairstyle: 'short' | 'bun' | 'cap' | 'bald';
}

/** An employee whose head and arms show whether they are working. */
export class Person {
  readonly object = new Group();
  private readonly head = new Group();
  private readonly arms: Group[];
  private effort = 0;
  private phase = Math.random() * 10;

  constructor(look: Look) {
    const body = new Mesh(new CapsuleGeometry(0.3, 0.55, 6, 16), paint(look.clothes));
    body.position.y = 0.95;
    body.castShadow = true;

    this.head.position.y = 1.72;
    this.head.add(ball(0.27, look.skin, [0, 0, 0]));
    this.head.add(ball(0.035, 0x23297a, [-0.1, 0.02, 0.25]));
    this.head.add(ball(0.035, 0x23297a, [0.1, 0.02, 0.25]));
    this.head.add(...createHair(look));

    this.arms = [-1, 1].map((side) => {
      const arm = new Group();
      arm.position.set(side * 0.34, 1.25, 0.05);
      const sleeve = new Mesh(new CapsuleGeometry(0.09, 0.42, 4, 10), paint(look.clothes));
      sleeve.position.set(0, -0.08, 0.26);
      sleeve.rotation.x = Math.PI / 2.3;
      arm.add(sleeve, ball(0.1, look.skin, [0, -0.02, 0.55]));
      return arm;
    });
    this.object.add(body, this.head, ...this.arms);
  }

  update(isWorking: boolean, seconds: number): void {
    this.phase += seconds;
    this.effort += ((isWorking ? 1 : 0) - this.effort) * Math.min(1, seconds * 5);

    // Working: look down and move the hands in turn. Idle: glance around the room.
    this.head.rotation.x = this.effort * 0.35;
    this.head.rotation.y = Math.sin(this.phase * 0.6) * 0.6 * (1 - this.effort);
    this.arms.forEach((arm, side) => {
      arm.rotation.x = -Math.abs(Math.sin(this.phase * 5 + side * 1.6)) * 0.35 * this.effort;
    });
  }
}

function createHair({ hairstyle, hair }: Look): Mesh[] {
  if (hairstyle === 'bald') return [box(0.36, 0.06, 0.05, hair, [0, -0.13, 0.25])];
  const top = ball(0.285, hair, [0, 0.07, -0.05]);
  top.scale.y = 0.9;
  if (hairstyle === 'bun') return [top, ball(0.14, hair, [0, 0.28, -0.14])];
  if (hairstyle === 'cap') return [top, box(0.36, 0.04, 0.28, hair, [0, 0.12, 0.3])];
  return [top];
}
