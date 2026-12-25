// Turning a phone moves the view, as if the valley stood in a box behind the glass. How the phone is held when the
// valley opens is the middle. The middle only moves along when the phone turns past the side, so turning back always
// answers at once, and the same tilt always gives the same view.
import * as THREE from 'three/webgpu';

const RANGE = (20 * Math.PI) / 180; // from the middle to the side

let refused = false; // for the whole visit, also when the valley is made again

/** @param stage  the element whose taps ask for the motion sensors, until the visitor has answered */
export function createTilt(stage, signal) {
  const now = { x: 0, y: 0, at: -9 };
  const [held, middle, turn] = Array.from({ length: 3 }, () => new THREE.Quaternion());
  const euler = new THREE.Euler();
  let started = false;
  let mouse = -9;
  const rad = THREE.MathUtils.degToRad;
  const seconds = () => performance.now() / 1000;
  const follow = ({ alpha, beta, gamma }) => {
    if (beta === null || gamma === null) return;
    // The whole turn, not single angles. Single angles jump when a phone is held upright.
    held.setFromEuler(euler.set(rad(beta), rad(gamma), rad(alpha ?? 0), 'ZXY'));
    if (!started) middle.copy(held);
    started = true;
    now.at = seconds();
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
  };
  const listen = () => {
    window.removeEventListener('deviceorientation', follow);
    window.addEventListener('deviceorientation', follow, { signal });
  };
  const { DeviceOrientationEvent: Sensor } = window;
  if (Sensor && window.isSecureContext) {
    listen();
    window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') mouse = seconds(); }, { passive: true, signal });
    document.addEventListener('visibilitychange', () => { if (document.hidden) started = false; }, { signal });
    if (typeof Sensor.requestPermission === 'function' && !refused) {
      let granted = false;
      stage.addEventListener('click', (e) => {
        if (started || granted || refused) return;
        // These open the file window or another page, which would cover the question.
        if (e.target.closest('a, input, .jk-btn-ink, .jk-quick')) return;
        Sensor.requestPermission().then((answer) => {
          granted ||= answer === 'granted';
          refused ||= answer === 'denied';
          if (granted && !signal.aborted) listen();
        }, () => {});
      }, { signal });
    }
  }
  return {
    /** Where the phone is turned, from -1 to 1 each way. A phone that is held still sends nothing, and stays turned.
     *  Null without sensors, and while a mouse moves and the sensors are silent. */
    read: () => (started && mouse - now.at < 1 ? now : null)
  };
}
