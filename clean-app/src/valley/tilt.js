// Turning a phone moves the view, as if the valley stood in a box behind the glass. How the phone is held when the
// valley opens is the middle. The middle only moves along when the phone turns past the side, so turning back always
// answers at once, and the same tilt always gives the same view.
import * as THREE from 'three/webgpu';

const RANGE = (20 * Math.PI) / 180; // from the middle to the side

/** @param stage  the element whose first tap asks an iPhone for its motion sensors */
export function createTilt(stage, signal) {
  const now = { x: 0, y: 0, at: -9 };
  const [held, middle, turn] = Array.from({ length: 3 }, () => new THREE.Quaternion());
  const euler = new THREE.Euler();
  let started = false;
  const rad = THREE.MathUtils.degToRad;
  const listen = () => window.addEventListener('deviceorientation', ({ alpha, beta, gamma }) => {
    if (beta === null || gamma === null) return;
    const time = performance.now() / 1000;
    // The whole turn, not single angles. Single angles jump when a phone is held upright.
    held.setFromEuler(euler.set(rad(beta), rad(gamma), rad(alpha ?? 0), 'ZXY'));
    if (!started || time - now.at > 1) middle.copy(held);
    started = true;
    now.at = time;
    turn.copy(middle).invert().multiply(held);
    if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
    // Turns about the short and the long side of the screen, in radians. Spinning it flat on the glass does nothing.
    const [up, side] = [2 * Math.atan2(turn.x, turn.w), 2 * Math.atan2(turn.y, turn.w)];
    const over = Math.max(Math.abs(up), Math.abs(side)) / RANGE;
    if (over > 1) middle.slerp(held, 1 - 1 / over);
    const angle = rad(screen.orientation?.angle ?? window.orientation ?? 0);
    const [x, y] = [-side / RANGE, up / RANGE];
    // Turning the right edge away shows more of the left side, as with a real box.
    now.x = Math.max(-1, Math.min(1, x * Math.cos(angle) + y * Math.sin(angle)));
    now.y = Math.max(-1, Math.min(1, y * Math.cos(angle) - x * Math.sin(angle)));
  }, { signal });
  const { DeviceOrientationEvent: Sensor } = window;
  if (Sensor && window.isSecureContext) {
    if (typeof Sensor.requestPermission !== 'function') listen();
    else {
      stage.addEventListener('click', (e) => {
        if (e.target.closest('button, a, input, .jk-drop-sheet')) return;
        Sensor.requestPermission().then((answer) => { if (answer === 'granted' && !signal.aborted) listen(); }, () => {});
      }, { once: true, signal });
    }
  }
  return {
    /** Where the phone is turned, from -1 to 1 each way. Null if it has no sensors or they are off. */
    read: () => (performance.now() / 1000 - now.at < 1 ? now : null)
  };
}
