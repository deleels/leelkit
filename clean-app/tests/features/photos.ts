import { createCanvas } from '@napi-rs/canvas';
import type { Picture } from './pixels';

const [WIDTH, HEIGHT] = [160, 96];
export const PLACE = 'GPS Secret Street 5';

export function upright(): Picture {
  const canvas = createCanvas(WIDTH, HEIGHT);
  const context = canvas.getContext('2d');
  for (const [colour, x, y, width, height] of [['#ffffff', 0, 0, 160, 96], ['#dd0000', 0, 0, 64, 32], ['#009900', 128, 0, 32, 64], ['#0000dd', 0, 64, 32, 32], ['#ee9900', 96, 80, 64, 16]] as const) {
    context.fillStyle = colour;
    context.fillRect(x, y, width, height);
  }
  return canvas;
}

const FIRST_ROW_AND_COLUMN: [row: 'top' | 'bottom' | 'left' | 'right', column: 'top' | 'bottom' | 'left' | 'right'][] = [
  ['top', 'left'], ['top', 'right'], ['bottom', 'right'], ['bottom', 'left'], ['left', 'top'], ['right', 'top'], ['right', 'bottom'], ['left', 'bottom']
];

function asStored(orientation: number): Picture {
  const seen = upright();
  const [row, column] = FIRST_ROW_AND_COLUMN[orientation - 1];
  const sideways = row === 'left' || row === 'right';
  const canvas = createCanvas(sideways ? HEIGHT : WIDTH, sideways ? WIDTH : HEIGHT);
  const context = canvas.getContext('2d');
  for (let y = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++) {
      const place = { x: 0, y: 0 };
      const put = (side: 'top' | 'bottom' | 'left' | 'right', far: number) => {
        if (side === 'top') place.y = far;
        if (side === 'bottom') place.y = HEIGHT - 1 - far;
        if (side === 'left') place.x = far;
        if (side === 'right') place.x = WIDTH - 1 - far;
      };
      put(row, y);
      put(column, x);
      context.putImageData(seen.getContext('2d').getImageData(place.x, place.y, 1, 1), x, y);
    }
  }
  return canvas;
}

const segment = (marker: number, content: Buffer) => Buffer.concat([Buffer.from([0xff, marker, (content.length + 2) >> 8, (content.length + 2) & 255]), content]);

export function exif(orientation: number, little = true) {
  const tiff = Buffer.alloc(50);
  const [short, long] = little ? [tiff.writeUInt16LE.bind(tiff), tiff.writeUInt32LE.bind(tiff)] : [tiff.writeUInt16BE.bind(tiff), tiff.writeUInt32BE.bind(tiff)];
  tiff.write(little ? 'II' : 'MM', 0);
  short(42, 2);
  long(8, 4);
  short(2, 8);
  short(0x010f, 10);
  short(2, 12);
  long(4, 14);
  tiff.write('Cam', 18);
  short(0x0112, 22);
  short(3, 24);
  long(1, 26);
  short(orientation, 30);
  return Buffer.concat([tiff, Buffer.from(PLACE)]);
}

export function photo(orientation: number, little?: boolean): Buffer {
  const plain = asStored(orientation).toBuffer('image/jpeg', 95);
  return Buffer.concat([
    plain.subarray(0, 2),
    segment(0xe1, Buffer.concat([Buffer.from('Exif\0\0'), exif(orientation, little)])),
    segment(0xe2, Buffer.from('ICC_PROFILE\0\x01\x01colours')),
    segment(0xe2, Buffer.from(`MPF\0${PLACE}`)),
    segment(0xe1, Buffer.from(`http://ns.adobe.com/xap/1.0/\0${PLACE}`)),
    segment(0xe0, Buffer.from(`JFXX\0${PLACE}`)),
    segment(0xee, Buffer.from('Adobe\0d\0\0\0\0\x01')),
    plain.subarray(2),
    Buffer.from(PLACE)
  ]);
}
