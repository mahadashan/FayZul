// The two 3D scenes: the rosette behind the page, and the states that merge in
// the Syntax Analyzer. Motion moves plain numbers, and each scene is drawn again
// only when one of them changes, so a still page costs nothing.

import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  QuadraticBezierCurve3,
  Raycaster,
  Scene,
  ShadowMaterial,
  TubeGeometry,
  VSMShadowMap,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "/vendor/three.js";

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const themeColor = (name) =>
  new Color(getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim());
const mix = (from, to, amount) => from + (to - from) * amount;

const slowFrame = 34; // milliseconds

function createStage(canvas, draw) {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = VSMShadowMap;

  // If a slow computer can't keep up, the picture gets simpler, not jerkier.
  let quality = 2;
  let drawnAt = 0;
  let slowFrames = 0;
  function drawFrame() {
    const now = performance.now();
    const gap = now - drawnAt;
    drawnAt = now;
    draw();
    // A longer gap is a pause between animations.
    if (gap > 400 || quality === 0) return;
    slowFrames = gap > slowFrame ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames < 12) return;
    slowFrames = 0;
    quality -= 1;
    if (quality === 0) {
      renderer.shadowMap.enabled = false;
      renderer.shadowMap.needsUpdate = true;
    }
    fit();
  }
  let size = [1, 1];
  function fit(width = size[0], height = size[1]) {
    size = [width, height];
    renderer.setPixelRatio(Math.min(quality || 1, devicePixelRatio));
    renderer.setSize(width, height, false);
    draw();
  }

  const redraw = () => Motion.frame.render(drawFrame);
  canvas.addEventListener("webglcontextrestored", redraw);
  return {
    renderer,
    redraw,
    fit,
    // Springs numbers in `state` to new values, and draws along the way.
    move(state, values, options) {
      if (reducedMotion.matches) {
        for (const [name, value] of Object.entries(values)) {
          state[name] = Array.isArray(value) ? value.at(-1) : value;
        }
        redraw();
        return null;
      }
      return Motion.animate(state, values, {
        type: "spring",
        stiffness: 70,
        damping: 14,
        ...options,
        onUpdate: redraw,
      });
    },
  };
}

function addLights(scene, reach) {
  scene.add(new HemisphereLight(0xffffff, 0xb9c9bf, 1.9));
  const sun = new DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 2.5;
  sun.shadow.blurSamples = 10;
  sun.shadow.normalBias = 1;
  Object.assign(sun.shadow.camera, {
    left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: reach * 5,
  });
  scene.add(sun, sun.target);
  return sun;
}

/* ---------- The rosette ---------- */

// Turns an SVG path from the flat rosette into points, with y pointing up.
function pathPoints(path) {
  const numbers = (text) => text.match(/-?[\d.]+/g).map(Number);
  const closed = path.endsWith("Z");
  if (path.includes("A")) {
    const [radius] = numbers(path.slice(path.indexOf("A")));
    const points = Array.from({ length: 128 }, (_, index) => {
      const angle = (index / 128) * 2 * Math.PI;
      return [radius * Math.cos(angle), radius * Math.sin(angle)];
    });
    return { points, closed };
  }
  const pairs = [];
  const values = numbers(path);
  for (let i = 0; i < values.length; i += 2) pairs.push([values[i], -values[i + 1]]);
  if (!path.includes("C")) return { points: pairs, closed };
  const points = [pairs[0]];
  for (let i = 0; i + 3 < pairs.length; i += 3) {
    for (let step = 1; step <= 10; step += 1) {
      const t = step / 10;
      const weights = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
      points.push(
        [0, 1].map((axis) =>
          weights.reduce((sum, weight, n) => sum + weight * pairs[i + n][axis], 0),
        ),
      );
    }
  }
  return { points, closed };
}

// The cross-section of a carved bar: [across, up], the same from both sides.
const barProfile = [[-1, 0], [-0.4, 1], [0.4, 1], [1, 0], [0.4, -1], [-0.4, -1]];

// Carves a bar along a line, with mitred corners.
function addBar(vertices, { points, closed }, width, depth) {
  const count = points.length;
  const direction = (from, to) => {
    const x = points[to][0] - points[from][0];
    const y = points[to][1] - points[from][1];
    const length = Math.hypot(x, y);
    return [x / length, y / length];
  };
  const sections = points.map(([x, y], index) => {
    const before = closed || index > 0 ? direction((index + count - 1) % count, index) : null;
    const after = closed || index < count - 1 ? direction(index, (index + 1) % count) : null;
    const [ax, ay] = before ?? after;
    const [bx, by] = after ?? before;
    let nx = -(ay + by);
    let ny = ax + bx;
    const length = Math.hypot(nx, ny) || 1;
    nx /= length;
    ny /= length;
    // Sharp corners would reach too far, so they are cut short.
    const reach = Math.min(2.4, 1 / Math.max(0.01, -nx * ay + ny * ax));
    return barProfile.map(([across, up]) => [
      x + nx * reach * across * width * 0.5,
      y + ny * reach * across * width * 0.5,
      up * depth * 0.5,
    ]);
  });
  for (let i = 0; i < (closed ? count : count - 1); i += 1) {
    const from = sections[i];
    const to = sections[(i + 1) % count];
    for (let side = 0; side < barProfile.length; side += 1) {
      const next = (side + 1) % barProfile.length;
      vertices.push(
        ...from[side], ...to[side], ...to[next],
        ...from[side], ...to[next], ...from[next],
      );
    }
  }
}

// Cuts a filled shape as a gem: its outline, rising to a point on both sides.
function addGem(vertices, { points }, height) {
  const centre = [0, 1].map(
    (axis) => points.reduce((sum, point) => sum + point[axis], 0) / points.length,
  );
  points.forEach((point, index) => {
    const next = points[(index + 1) % points.length];
    for (const side of [height, -height]) {
      vertices.push(...point, 0, ...next, 0, ...centre, side);
    }
  });
}

function solid(vertices, material) {
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** The rosette as six carved rings around a medallion. See `createRosette`. */
export function createRosette3d(container, parts) {
  const canvas = document.createElement("canvas");
  canvas.className = "rosette-3d";
  container.prepend(canvas);
  const { renderer, redraw, fit, move } = createStage(canvas, draw);

  const scene = new Scene();
  const camera = new PerspectiveCamera(30, 1, 100, 8000);
  const distance = 1900;
  const sun = addLights(scene, 1000);
  const wheel = new Group();
  scene.add(wheel);

  const sheet = new Mesh(new PlaneGeometry(2600, 2600), new ShadowMaterial({ depthWrite: false }));
  sheet.position.z = -34;
  sheet.receiveShadow = true;
  wheel.add(sheet);

  const petalAngle = (2 * Math.PI) / 16;
  // The inner rings turn right over. The outer ones would sweep across the
  // words, so they only rock.
  const turnsOver = (index) => index <= 3;
  const paint = (roughness) => {
    const material = new MeshStandardMaterial({ roughness, side: DoubleSide });
    return { material, from: new Color(), to: new Color() };
  };
  const rings = parts.map(([, lines, fills], index) => {
    const bars = [];
    const gems = [];
    for (const line of lines) addBar(bars, pathPoints(line), index === 0 ? 5 : 3.6, 10);
    for (const fill of fills) addGem(gems, pathPoints(fill), index === 0 ? 11 : 8);
    const line = paint(0.62);
    const gem = paint(0.34);
    const spinner = new Group();
    spinner.add(solid(bars, line.material));
    if (gems.length) spinner.add(solid(gems, gem.material));
    const flipper = new Group();
    flipper.add(spinner);
    wheel.add(flipper);
    return {
      flipper, spinner, line, gem,
      goal: { flip: 0, spin: 0 },
      state: { flip: 0, rock: 0, spin: 0, height: 0, scale: 1, tone: 1 },
    };
  });

  /* The nine dots that show what a phase does to the program. */

  const figure = new Group();
  wheel.add(figure);
  const dotPaint = { keyword: paint(0.4), accent: paint(0.34) };
  const linePaint = { faded: paint(0.7), operator: paint(0.6) };
  const dots = Array.from({ length: 9 }, (_, index) => {
    const mesh = new Mesh(
      new OctahedronGeometry(16),
      dotPaint[index % 3 === 2 ? "accent" : "keyword"].material,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    figure.add(mesh);
    return { mesh, state: { x: 0, y: 0, z: 0 } };
  });
  let bonds = [];
  // The figure's own 480 by 270 space, centred, with a wave of depth.
  const placeOf = ([x, y]) => ({
    x: (x - 240) * 0.8,
    y: (135 - y) * 0.8,
    z: 50 + 16 * Math.sin(x / 41 + y / 57),
  });

  function bond(curve, name, delay) {
    const mesh = new Mesh(new TubeGeometry(curve, 24, 2.6, 8), linePaint[name].material);
    mesh.castShadow = true;
    const state = { drawn: 0 };
    move(state, { drawn: 1 }, { type: "tween", duration: 0.6, delay, ease: "easeInOut" });
    figure.add(mesh);
    return { mesh, state };
  }

  /* Where everything is */

  const view = { work: 1, sway: 0, leanX: 0, leanY: 0, open: 0 };
  let width = 1;
  let height = 1;
  let swaying = null;

  function spot(atWork) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    if (width <= 46 * rem) {
      return atWork
        ? { x: width, y: height * 0.7, size: 0.46 * 1.12 }
        : { x: width * 0.5, y: 21.5 * rem, size: 0.46 };
    }
    const size = Math.min(62 * rem, height * 1.25) / 1328;
    return atWork
      ? { x: width * 0.94, y: height * 0.62, size: size * 1.08 }
      : { x: width * 0.77, y: height * 0.58, size: size * 0.94 };
  }

  function draw() {
    const rest = spot(false);
    const work = spot(true);
    const size = mix(rest.size, work.size, view.work);
    wheel.position.set(
      mix(rest.x, work.x, view.work) - width / 2,
      height / 2 - mix(rest.y, work.y, view.work),
      0,
    );
    wheel.scale.setScalar(size);
    wheel.rotation.set(
      mix(-0.42, -0.5, view.work) + view.leanY * 0.1,
      mix(-0.3, -0.42, view.work) + view.leanX * 0.14,
      0,
    );
    sun.target.position.copy(wheel.position);
    sun.position.copy(wheel.position).add(new Vector3(-700, 900, 1500));

    rings.forEach((ring, index) => {
      const { flip, rock, spin, height: lift, scale, tone } = ring.state;
      // Neighbours turn about different lines, like the rings of a gyroscope.
      const axis = (index * Math.PI) / 4;
      ring.flipper.quaternion.setFromAxisAngle(new Vector3(Math.cos(axis), Math.sin(axis), 0), flip + rock);
      ring.flipper.position.z = lift;
      ring.flipper.scale.setScalar(Math.max(0.001, index ? scale : scale * (1 - view.open)));
      ring.spinner.rotation.z = spin;
      for (const { material, from, to } of [ring.line, ring.gem]) {
        material.color.lerpColors(from, to, Math.min(1, Math.max(0, tone)));
      }
    });
    rings[0].flipper.visible = view.open < 0.995;

    figure.visible = view.open > 0.005;
    figure.scale.setScalar(Math.max(0.001, mix(0.3, 1, view.open)));
    // Turned half-way back towards the reader, so its shape stays clear.
    figure.rotation.set(0.24 + view.leanY * 0.15, 0.2 + view.sway * 0.4 + view.leanX * 0.2, 0);
    for (const { mesh, state } of dots) {
      mesh.position.set(state.x, state.y, state.z);
      mesh.rotation.y = state.x / 60 + view.sway;
    }
    for (const { mesh, state } of bonds) {
      const triangles = Math.round((mesh.geometry.index.count / 3) * state.drawn);
      mesh.geometry.setDrawRange(0, triangles * 3);
    }
    renderer.render(scene, camera);
  }

  function resize() {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    camera.aspect = width / height;
    camera.fov = (2 * Math.atan(height / 2 / distance) * 180) / Math.PI;
    camera.position.set(0, 0, distance);
    camera.updateProjectionMatrix();
    fit(width, height);
  }

  let lit = [0, -1];
  function recolor({ fade = true } = {}) {
    const [complete, blocked] = lit;
    rings.forEach((ring, index) => {
      const isLit = index === 0 || index <= complete;
      const isBlocked = index === blocked;
      const names = isBlocked
        ? ["error", "error"]
        : isLit ? ["ring", "accent"] : ["lattice", "lattice"];
      [ring.line, ring.gem].forEach((target, place) => {
        target.from.copy(target.material.color);
        target.to.copy(themeColor(names[place]));
        if (!fade) target.from.copy(target.to);
      });
      if (fade) move(ring.state, { tone: [0, 1] }, { type: "tween", duration: 0.7, delay: index * 0.06 });
    });
    for (const [name, { material }] of Object.entries({ ...dotPaint, ...linePaint })) {
      material.color.copy(themeColor(name));
    }
    const dark = document.documentElement.dataset.theme === "dark";
    sheet.material.opacity = dark ? 0.42 : 0.17;
    redraw();
  }

  recolor({ fade: false });
  // The rings fall into place from the outside in.
  rings.forEach(({ state }, index) =>
    move(
      state,
      { rock: [(turnsOver(index) ? Math.PI : 0.7) * (index % 2 ? 1 : -1), 0], scale: [0.55, 1] },
      { stiffness: 46, damping: 11, delay: (rings.length - index) * 0.07 },
    ),
  );
  new ResizeObserver(resize).observe(container);
  resize();

  if (matchMedia("(hover: hover)").matches) {
    addEventListener(
      "pointermove",
      ({ clientX, clientY }) => {
        if (reducedMotion.matches || document.body.classList.contains("in-syntax")) return;
        move(
          view,
          { leanX: (clientX / width) * 2 - 1, leanY: (clientY / height) * 2 - 1 },
          { stiffness: 45, damping: 15 },
        );
      },
      { passive: true },
    );
  }

  return {
    dial(direction) {
      rings.forEach(({ goal, state }, index) => {
        const turn = direction * (index % 2 ? -1 : 1);
        goal.spin -= turn * petalAngle * (1 + (index % 3));
        move(state, { spin: goal.spin }, { stiffness: 44, damping: 10.5, delay: index * 0.05 });
        if (turnsOver(index)) {
          goal.flip += turn * Math.PI;
          move(state, { flip: goal.flip }, { stiffness: 44, damping: 10.5, delay: index * 0.05 });
        } else {
          move(
            state,
            { rock: [null, turn * 0.2, 0] },
            { type: "tween", duration: 1.5, ease: "easeInOut" },
          );
        }
      });
    },
    tick(direction) {
      rings[1].goal.spin -= direction * petalAngle;
      move(rings[1].state, { spin: rings[1].goal.spin }, { stiffness: 120, damping: 13 });
    },
    light(complete, blocked) {
      if (complete === lit[0] && blocked === lit[1]) return;
      lit = [complete, blocked];
      // Finished rings rise into a dome, the earliest phase highest.
      rings.forEach(({ state }, index) =>
        move(
          state,
          { height: index <= complete ? 16 + (complete - index) * 24 : 0 },
          { stiffness: 80, damping: 9, delay: index * 0.09 },
        ),
      );
      recolor();
    },
    place(atWork) {
      move(view, { work: atWork ? 1 : 0 }, { stiffness: 38, damping: 12 });
      move(view, { open: atWork ? 0 : 1 }, { stiffness: 60, damping: 13 });
      if (!atWork && !swaying && !reducedMotion.matches) {
        swaying = move(
          view,
          { sway: [0, 1, 0, -1, 0] },
          { type: "tween", duration: 14, ease: "easeInOut", repeat: Infinity },
        );
      } else if (atWork && swaying) {
        swaying.stop();
        swaying = null;
      }
    },
    showFigure({ dots: places, lines, links = [] }, start) {
      for (const { mesh } of bonds) {
        figure.remove(mesh);
        mesh.geometry.dispose();
      }
      places.forEach((place, index) => {
        const to = placeOf(place);
        const from = start && placeOf(start[index]);
        move(
          dots[index].state,
          from ? { x: [from.x, to.x], y: [from.y, to.y], z: [from.z, to.z] } : to,
          { stiffness: 75, damping: 11, delay: index * 0.03 },
        );
      });
      const vector = (place) => {
        const { x, y, z } = placeOf(place);
        return new Vector3(x, y, z);
      };
      bonds = lines
        .filter(([from, to]) => String(places[from]) !== String(places[to]))
        .map(([from, to]) => {
          const [a, b] = [vector(places[from]), vector(places[to])];
          return bond(new QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5), b), "faded", 0.55);
        });
      // Links leave the plane of the tree and come back down to it.
      for (const link of links) {
        const [a, b] = [vector(link[0]), vector(link.at(-1))];
        const middle = a.clone().lerp(b, 0.5).add(new Vector3(0, -60, 90));
        bonds.push(bond(new QuadraticBezierCurve3(a, middle, b), "operator", 1));
      }
      redraw();
    },
    recolor,
  };
}

/* ---------- The states that merge ---------- */

const tileSize = 15;
const tileHeight = 7;
const levelHeight = 9; // leaves a gap, so the tiles in a pile can be counted
const flight = 34;
const elevation = (43 * Math.PI) / 180;
const tumble = new Matrix4();
const settle = Motion.cubicBezier(0.3, 1.25, 0.5, 1);

/**
 * Every CLR(1) state is a tile. The tiles whose items match fly onto one pile,
 * and each pile is a state of the LALR(1) table.
 */
export function createMergeScene(holder, { onHover, onPick }) {
  const canvas = document.createElement("canvas");
  holder.prepend(canvas);
  const labels = document.createElement("div");
  labels.className = "merge-labels";
  holder.append(labels);
  const { renderer, redraw, fit, move } = createStage(canvas, draw);

  const scene = new Scene();
  const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 6000);
  const away = new Vector3(0, Math.sin(elevation), Math.cos(elevation)).multiplyScalar(2500);
  camera.position.copy(away);
  camera.lookAt(0, 0, 0);
  const sun = addLights(scene, 600);
  const floor = new Mesh(new PlaneGeometry(6000, 6000), new ShadowMaterial({ depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Four sides make the cylinder a nuqta, the dot of the Urdu script.
  const shape = new CylinderGeometry(tileSize * 0.88, tileSize, tileHeight, 4).toNonIndexed();
  shape.computeVertexNormals();
  const material = new MeshStandardMaterial({ roughness: 0.5 });

  let tiles = null; // the instanced mesh
  let places = []; // for each tile: where it starts, where it lands, and when
  let piles = [];
  let extents = [];
  let run = null;
  let width = 1;
  let height = 1;
  let hovered = null;
  let plain = new Color();
  let merged = new Color();
  const state = { time: 1, lift: 0 };

  function grid(count, pitch, rowPitch, tallest) {
    // As many columns as it takes to fill the canvas at this angle.
    const flat = Math.sin(elevation);
    const columns =
      count <= 12 && width > 560
        ? count
        : Math.min(count, Math.ceil(Math.sqrt((count * flat * rowPitch * width) / (pitch * height))));
    const rows = Math.ceil(count / columns);
    return {
      width: columns * pitch + tileSize,
      height: ((rows - 1) * rowPitch + tileSize * 2) * flat + (tallest + flight) * Math.cos(elevation),
      // The piles rise from the floor, so the middle of the picture is higher.
      middle: tallest / 2,
      at: (index) => [
        ((index % columns) - (columns - 1) / 2) * pitch,
        (Math.floor(index / columns) - (rows - 1) / 2) * rowPitch,
      ],
    };
  }

  function arrange() {
    const count = places.length;
    const tallest = Math.max(...piles.map(({ members }) => members.length)) * levelHeight;
    const before = grid(count, tileSize * 2.3, tileSize * 2.3, tileHeight);
    before.middle += flight / 2;
    const after = grid(piles.length, tileSize * 2.5, tileSize * 3.6, tallest);
    extents = [before, after];
    piles.forEach(({ members }, pile) => {
      members.forEach((member, level) => {
        Object.assign(places[member], {
          from: before.at(member), to: after.at(pile), pile, level, members: members.length,
          delay: (pile / piles.length) * 0.5 + level * 0.012,
        });
      });
    });
    const reach = (Math.max(before.width, after.width) / 2) * 1.15;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, far: 4000 });
    sun.shadow.camera.updateProjectionMatrix();
    sun.position.set(-500, 1100, 500);
  }

  function draw() {
    if (!tiles) return;
    const { time, lift } = state;
    const colour = new Color();
    const corner = new Vector3();
    const zooms = extents.map((extent) => Math.min(3.6, (width / extent.width) * 0.95, (height / extent.height) * 0.95));
    camera.zoom = mix(zooms[0], zooms[1], Motion.easeInOut(time));
    camera.updateProjectionMatrix();
    camera.position.copy(away);
    camera.position.y += mix(extents[0].middle, extents[1].middle, Motion.easeInOut(time));
    camera.updateMatrixWorld();
    places.forEach((place, index) => {
      const own = Math.min(1, Math.max(0, (time - place.delay) / 0.42));
      const moved = Motion.easeInOut(own);
      const landed = settle(own);
      const joins = place.members > 1;
      const raised = place.pile === hovered ? lift * 9 : 0;
      const x = mix(place.from[0], place.to[0], moved);
      const z = mix(place.from[1], place.to[1], moved);
      const y =
        tileHeight / 2 + levelHeight * place.level * landed + raised +
        Math.sin(own * Math.PI) * (joins ? flight : 4);
      // Tiles that join a pile turn over once on the way.
      tumble.makeRotationX(joins ? moved * 2 * Math.PI : 0).setPosition(x, y, z);
      tiles.setMatrixAt(index, tumble);
      tiles.setColorAt(index, colour.lerpColors(plain, merged, joins ? moved : 0));
      const label = labels.children[index];
      if (!label) return;
      const top = place.level === place.members - 1;
      const done = own > 0.8;
      label.hidden = done && !top;
      label.textContent = done ? `I${piles[place.pile].name}` : `I${index}`;
      corner.set(x, y + tileHeight / 2, z).project(camera);
      label.style.transform = `translate(${((corner.x + 1) / 2) * width}px, ${((1 - corner.y) / 2) * height}px) translate(-50%, -50%)`;
    });
    tiles.instanceMatrix.needsUpdate = true;
    tiles.instanceColor.needsUpdate = true;
    renderer.render(scene, camera);
  }

  function resize() {
    width = Math.max(1, holder.clientWidth);
    height = Math.max(1, holder.clientHeight);
    Object.assign(camera, { left: -width / 2, right: width / 2, top: height / 2, bottom: -height / 2 });
    if (places.length) arrange();
    fit(width, height);
  }

  function recolor() {
    plain = themeColor("ring");
    merged = themeColor("accent");
    floor.material.opacity = document.documentElement.dataset.theme === "dark" ? 0.4 : 0.16;
    redraw();
  }

  function play() {
    run?.stop();
    hover(null);
    run = move(state, { time: [0, 1] }, {
      type: "tween", delay: 0.35, ease: "linear", duration: places.length > 12 ? 3.4 : 2.6,
    });
  }

  function hover(pile) {
    if (pile === hovered) return;
    hovered = pile;
    canvas.style.cursor = pile === null ? "" : "pointer";
    if (pile !== null) move(state, { lift: [0, 1] }, { stiffness: 260, damping: 14 });
    onHover(pile === null ? null : piles[pile]);
    redraw();
  }

  const caster = new Raycaster();
  function pileAt({ clientX, clientY }) {
    if (state.time < 1) return null;
    const box = canvas.getBoundingClientRect();
    caster.setFromCamera(
      new Vector2(
        ((clientX - box.left) / box.width) * 2 - 1,
        1 - ((clientY - box.top) / box.height) * 2,
      ),
      camera,
    );
    tiles.computeBoundingSphere();
    const [hit] = caster.intersectObject(tiles);
    return hit ? places[hit.instanceId].pile : null;
  }
  canvas.addEventListener("pointermove", (event) => hover(pileAt(event)));
  canvas.addEventListener("pointerleave", () => hover(null));
  canvas.addEventListener("click", (event) => {
    const pile = pileAt(event);
    hover(pile);
    if (pile !== null) onPick(piles[pile]);
  });

  new ResizeObserver(resize).observe(holder);
  recolor();

  return {
    /** Shows `count` CLR(1) states, and the LALR(1) states they become. */
    show(count, states) {
      if (tiles) {
        scene.remove(tiles);
        tiles.dispose();
      }
      piles = states;
      places = Array.from({ length: count }, () => ({}));
      tiles = new InstancedMesh(shape, material, count);
      tiles.castShadow = true;
      tiles.receiveShadow = true;
      tiles.frustumCulled = false;
      scene.add(tiles);
      labels.replaceChildren(
        ...(count > 12 ? [] : places.map(() => document.createElement("span"))),
      );
      resize();
      play();
    },
    play,
    recolor,
  };
}
