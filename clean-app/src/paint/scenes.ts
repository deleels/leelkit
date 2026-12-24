import type { CategoryId } from '../types/tool';
import autumn from '../assets/art/autumn.webp';
import autumnRegions from '../assets/art/autumn-regions.webp';
import dawn from '../assets/art/dawn.webp';
import dawnRegions from '../assets/art/dawn-regions.webp';
import images from '../assets/art/images.webp';
import imagesRegions from '../assets/art/images-regions.webp';
import night from '../assets/art/night.webp';
import nightRegions from '../assets/art/night-regions.webp';
import pdf from '../assets/art/pdf.webp';
import pdfRegions from '../assets/art/pdf-regions.webp';
import winter from '../assets/art/winter.webp';
import winterRegions from '../assets/art/winter-regions.webp';
import shapes from '../assets/art/scenes.json';

/** The home page landscape at four times. The visitor picks one and the page repaints itself. */
export const SEASONS = ['dawn', 'night', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];
export type SceneName = CategoryId | Season;

export interface SceneArt {
  art: string;
  /** Red: sky. Red with blue: sun or moon. Green: fields and water. Black: land that stays still. */
  regions: string;
  aspect: number;
  sun: number[];
  crater: number[];
}

export const SCENES: Record<SceneName, SceneArt> = {
  dawn: { art: dawn, regions: dawnRegions, ...shapes.dawn },
  night: { art: night, regions: nightRegions, ...shapes.night },
  autumn: { art: autumn, regions: autumnRegions, ...shapes.autumn },
  winter: { art: winter, regions: winterRegions, ...shapes.winter },
  pdf: { art: pdf, regions: pdfRegions, ...shapes.pdf },
  images: { art: images, regions: imagesRegions, ...shapes.images }
};

const loaded = new Map<string, Promise<HTMLImageElement>>();
export function loadImage(src: string): Promise<HTMLImageElement> {
  let image = loaded.get(src);
  if (!image) {
    const el = new Image();
    el.src = src;
    image = el.decode().then(() => el);
    image.catch(() => loaded.delete(src));
    loaded.set(src, image);
  }
  return image;
}

/** The part of a picture that `object-fit: cover` shows, in shares of the picture. */
export interface Crop { x: number; y: number; w: number; h: number }
export function coverCrop(aspect: number, width: number, height: number, focusY: number): Crop {
  const box = width / height;
  const w = Math.min(1, box / aspect);
  const h = Math.min(1, aspect / box);
  return { w, h, x: (1 - w) / 2, y: (1 - h) * focusY };
}

export const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
