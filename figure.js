// The paper cut-out person from the app, doing pushups. A copy of PushupFigure.swift.
// Everything is measured in widths of the drawing, from the bottom left corner with y going up.
const WIDTH = 1000;
const HEIGHT = 420;
const SECONDS = 2.6;
const DEPTHS = [0, 0, 1, 1, 0];

const HEAD = [
  [-0.052, 0.012], [-0.03, 0.05], [0.012, 0.056], [0.046, 0.03], [0.05, -0.014],
  [0.022, -0.048], [-0.022, -0.05], [-0.05, -0.024],
];
const BODY = [
  [-0.055, 0.026], [0.02, 0.052], [0.13, 0.05], [0.26, 0.036], [0.36, 0.05], [0.44, 0.036],
  [0.55, 0.024], [0.7, 0.02], [0.705, -0.016], [0.55, -0.03], [0.42, -0.042], [0.3, -0.044],
  [0.16, -0.058], [0.05, -0.058], [-0.03, -0.024],
];
const SHORTS = [
  [0.262, 0.042], [0.36, 0.056], [0.452, 0.04], [0.47, -0.044], [0.36, -0.048], [0.272, -0.05],
];
const ARM_HALF_WIDTHS = [0.036, 0.029, 0.02, -0.02, -0.026, -0.032];

/** The paths of the figure. Depth is 0 with straight arms, 1 with the chest near the floor. */
function pose(depth) {
  const [ankleX, ankleY, bodyLength] = [0.93, 0.06, 0.7];
  const [handX, wristY, upperArm, forearm] = [0.27, 0.022, 0.155, 0.145];

  // The body turns around the ankle as the shoulder goes down.
  const shoulderY = 0.315 + (0.125 - 0.315) * depth;
  const angle = Math.asin((shoulderY - ankleY) / bodyLength);
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const shoulderX = ankleX - bodyLength * cos;
  const along = (shape) => outline(shape.map(([distance, above]) => [
    shoulderX + distance * cos + above * sin,
    shoulderY - distance * sin + above * cos,
  ]));

  const headX = shoulderX - cos * 0.084;
  const headY = shoulderY + sin * 0.084 + 0.016;

  // The elbow is where the upper arm and the forearm meet, bent towards the feet.
  const [armX, armY] = [shoulderX + 0.016, shoulderY - 0.008];
  const reach = Math.min(Math.hypot(handX - armX, wristY - armY), upperArm + forearm - 0.001);
  const toHand = Math.atan2(wristY - armY, handX - armX);
  const bend = Math.acos(Math.max(-1, Math.min(1,
    (upperArm ** 2 + reach ** 2 - forearm ** 2) / (2 * upperArm * reach))));
  const elbow = [
    armX + upperArm * Math.cos(toHand + bend), armY + upperArm * Math.sin(toHand + bend),
  ];
  return {
    foot: outline([
      [ankleX - 0.012, 0.085], [ankleX + 0.03, 0.07], [ankleX + 0.036, 0], [ankleX - 0.006, 0],
    ]),
    head: outline(HEAD.map(([x, y]) => [headX + x, headY + y])),
    body: along(BODY),
    shorts: along(SHORTS),
    arm: arm([armX, armY], elbow, [handX, wristY]),
    hand: outline([
      [handX + 0.026, 0.03], [handX + 0.03, 0], [handX - 0.056, 0], [handX - 0.03, 0.024],
    ]),
  };
}

/** A bent arm that gets thinner towards the hand. */
function arm(shoulder, elbow, wrist) {
  const across = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2;
  const upper = across(shoulder, elbow);
  const lower = across(elbow, wrist);
  const middle = (upper + lower) / 2;
  const points = [shoulder, elbow, wrist, wrist, elbow, shoulder];
  const directions = [upper, middle, lower, lower, middle, upper];
  return outline(points.map(([x, y], i) => [
    x + Math.cos(directions[i]) * ARM_HALF_WIDTHS[i],
    y + Math.sin(directions[i]) * ARM_HALF_WIDTHS[i],
  ]));
}

/** Joins the points, with slightly soft corners like scissors make them. */
function outline(points) {
  const corners = points.map(([x, y]) => [x * WIDTH, HEIGHT - y * WIDTH]);
  const radius = WIDTH * 0.012;
  const step = (a, b) => {
    const part = Math.min(0.5, radius / Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), 0.001));
    return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
  };
  const text = (point) => point.map((n) => n.toFixed(1)).join(" ");
  return corners.map((corner, i) => {
    const before = corners[(i + corners.length - 1) % corners.length];
    const after = corners[(i + 1) % corners.length];
    const start = step(corner, before);
    return `${i ? "L" : "M"}${text(start)}Q${text(corner)} ${text(step(corner, after))}`;
  }).join("") + "Z";
}

/** How far down the body is, with progress from 0 to 1 for one pushup. */
function depthAt(progress) {
  // Slow at the start and the end.
  const eased = ((1 - Math.cos(progress * Math.PI)) / 2) * (DEPTHS.length - 1);
  const i = Math.min(Math.floor(eased), DEPTHS.length - 2);
  return DEPTHS[i] + (DEPTHS[i + 1] - DEPTHS[i]) * (eased - i);
}

/** Lets the figure do pushups, and counts them like the app does. */
function start(stage) {
  const parts = Object.fromEntries(
    [...stage.querySelectorAll("[data-part]")].map((path) => [path.dataset.part, path]));
  const count = stage.querySelector("[data-count]");
  const noun = stage.querySelector("[data-noun]");
  const minutes = stage.querySelector("[data-minutes]");
  const button = stage.querySelector("button");
  const counter = stage.querySelector("[data-counter]");
  let elapsed = 0;
  let last = null;
  let next = 0;
  let isResting = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const show = () => {
    const pushups = Math.floor(elapsed / SECONDS);
    if (count.textContent !== String(pushups)) {
      count.textContent = pushups;
      noun.textContent = pushups === 1 ? "pushup" : "pushups";
      minutes.textContent = `+${pushups} min`;
    }
    const paths = pose(depthAt((elapsed / SECONDS) % 1));
    for (const name in paths) parts[name].setAttribute("d", paths[name]);
    button.textContent = isResting ? "Keep going" : "Rest";
    button.setAttribute("aria-label", isResting
      ? "Keep going: start the moving figure" : "Rest: stop the moving figure");
  };
  const frame = (now) => {
    if (isResting) return;
    // Pages in the background get no frames, so don't jump ahead after that.
    if (last !== null) elapsed += Math.min((now - last) / 1000, 0.1);
    last = now;
    show();
    next = requestAnimationFrame(frame);
  };
  button.addEventListener("click", () => {
    isResting = !isResting;
    last = null;
    show();
    cancelAnimationFrame(next);
    next = requestAnimationFrame(frame);
  });
  counter.hidden = false;
  show();
  next = requestAnimationFrame(frame);
}

if (typeof document !== "undefined") {
  document.querySelectorAll("[data-stage]").forEach(start);
}
