import {
  Color,
  DirectionalLight,
  HemisphereLight,
  PCFShadowMap,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Simulation } from '../simulation/simulation';
import { WORKERS, type Worker } from '../simulation/types';
import { box } from './shapes';
import { createGround, createShell, Room, Van } from './building';
import { COLORS } from './palette';
import { Paperwork } from './paperwork';

/** Queue length at which a room's wall is fully red. */
const FULL_STRAIN_QUEUE = 14;
const VIEW_CENTER = new Vector3(-1.2, 3.9, 0);
const VIEW_SIZE = { width: 22, height: 12.5 };
const LONGEST_CLICK_PIXELS = 6;

interface SceneOptions {
  companyName: string;
  onSelectCase: (caseId: string | null) => void;
}

/** Draws the company. It only reads the simulation and never changes it. */
export class CompanyScene {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 1, 120);
  private readonly renderer: WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly rooms: Record<Worker, Room>;
  private readonly van = new Van(new Vector3(-10.6, -0.2, 5.4));
  private readonly paperwork: Paperwork;
  private readonly resizeObserver: ResizeObserver;
  private readonly pointerStart = new Vector2();
  private readonly isMotionReduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly labels: Record<Worker, HTMLElement>,
    private readonly options: SceneOptions,
  ) {
    this.renderer = new WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.scene.background = new Color(COLORS.field);

    this.rooms = {
      manager: new Room('manager'),
      buyer: new Room('buyer'),
      warehouse: new Room('warehouse'),
      accountant: new Room('accountant'),
    };
    const pallet = new Vector3(-7.7, 0.35, 5);
    this.paperwork = new Paperwork({
      rooms: this.rooms,
      entrance: new Vector3(-3, 9.5, 6),
      supplierPallet: pallet,
      archive: new Vector3(6.85, 1.6, -0.9),
      isMotionReduced: this.isMotionReduced,
      onDelivery: () => this.van.arrive(),
    });

    this.scene.add(createGround(), createShell(options.companyName), this.van.object);
    for (const worker of WORKERS) this.scene.add(this.rooms[worker].object);
    this.scene.add(box(1.7, 0.55, 1, 0xd9a066, [pallet.x - 0.25, -0.22, pallet.z + 0.1]));
    this.scene.add(this.paperwork.object);
    this.addLights();

    this.controls = this.createControls();
    this.resizeObserver = new ResizeObserver(() => this.fit());
    this.resizeObserver.observe(canvas.parentElement ?? canvas);
    canvas.addEventListener('pointerdown', this.rememberPointer);
    canvas.addEventListener('pointerup', this.selectAtPointer);
    this.fit();
  }

  render(simulation: Simulation, selectedCase: string | null, seconds: number): void {
    for (const worker of WORKERS) {
      const { queue, seats } = simulation.desks[worker];
      const strain = Math.min(1, Math.max(0, queue.length - 3) / (FULL_STRAIN_QUEUE - 3));
      this.rooms[worker].update({
        strain,
        staffCount: simulation.policy.staff[worker],
        isFirstAway: worker === 'manager' && simulation.isManagerAway,
        isBusy: seats.map(({ active }) => active !== null),
        isMotionReduced: this.isMotionReduced,
        seconds,
      });
      this.positionLabel(worker);
    }
    this.van.update(seconds);
    this.paperwork.update(simulation, selectedCase, seconds);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.resizeObserver.disconnect();
    this.controls.dispose();
    this.canvas.removeEventListener('pointerdown', this.rememberPointer);
    this.canvas.removeEventListener('pointerup', this.selectAtPointer);
    this.renderer.dispose();
  }

  private addLights(): void {
    const sun = new DirectionalLight(0xfff3e0, 1.7);
    sun.position.set(-7, 15, 16);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 14, bottom: -10, far: 50 });
    // Without this second light the rooms would lie in the shadow of their own ceilings.
    const fill = new DirectionalLight(0xffffff, 1);
    fill.position.set(4, 5, 20);
    this.scene.add(sun, fill, new HemisphereLight(0xffffff, COLORS.field, 1.9));
  }

  private createControls(): OrbitControls {
    const controls = new OrbitControls(this.camera, this.canvas);
    // OrbitControls claims every touch. Vertical swipes should still scroll the page.
    this.canvas.style.touchAction = 'pan-y';
    controls.target.copy(VIEW_CENTER);
    controls.enablePan = false;
    controls.enableDamping = true;
    controls.minAzimuthAngle = -0.75;
    controls.maxAzimuthAngle = 0.75;
    controls.minPolarAngle = 1.0;
    controls.maxPolarAngle = 1.52;
    this.camera.position.set(-6, 9, 36);
    return controls;
  }

  /** Moves the camera back far enough to show the whole company at any aspect ratio. */
  private fit(): void {
    const { clientWidth, clientHeight } = this.canvas.parentElement ?? this.canvas;
    if (clientWidth === 0 || clientHeight === 0) return;
    this.renderer.setSize(clientWidth, clientHeight, false);
    this.camera.aspect = clientWidth / clientHeight;
    this.camera.updateProjectionMatrix();

    const halfHeight = Math.tan((this.camera.fov * Math.PI) / 360);
    const distance =
      Math.max(VIEW_SIZE.height, VIEW_SIZE.width / this.camera.aspect) / 2 / halfHeight + 2;
    this.controls.minDistance = distance * 0.4;
    this.controls.maxDistance = distance * 1.15;
    const direction = this.camera.position.clone().sub(VIEW_CENTER).normalize();
    this.camera.position.copy(VIEW_CENTER).addScaledVector(direction, distance);
  }

  private positionLabel(worker: Worker): void {
    const point = this.rooms[worker].labelAnchor.clone().project(this.camera);
    const { clientWidth, clientHeight } = this.canvas;
    const x = ((point.x + 1) / 2) * clientWidth;
    const y = ((1 - point.y) / 2) * clientHeight;
    this.labels[worker].style.transform =
      `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translateY(-50%)`;
  }

  private readonly rememberPointer = (event: PointerEvent): void => {
    this.pointerStart.set(event.clientX, event.clientY);
  };

  private readonly selectAtPointer = (event: PointerEvent): void => {
    const moved = this.pointerStart.distanceTo(new Vector2(event.clientX, event.clientY));
    if (moved > LONGEST_CLICK_PIXELS) return;

    const bounds = this.canvas.getBoundingClientRect();
    const pointer = new Vector2(
      ((event.clientX - bounds.left) / bounds.width) * 2 - 1,
      1 - ((event.clientY - bounds.top) / bounds.height) * 2,
    );
    const raycaster = new Raycaster();
    raycaster.setFromCamera(pointer, this.camera);
    const [hit] = raycaster.intersectObject(this.paperwork.object, true);
    this.options.onSelectCase((hit?.object.userData.caseId as string | undefined) ?? null);
  };
}
