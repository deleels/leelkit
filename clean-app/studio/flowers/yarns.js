import { HEATHER, YARN } from '../../src/valley/colours.js';

export const YARNS = {
  green: ['#5fa23f', '#7cb84a', '#478c48'],
  green_dark: ['#3a7d47', '#4a8f4a', '#2d6a48'],
  green_light: ['#9cc64a', '#b7d458', '#7fb248'],
  green_blue: ['#4a9a7c', '#5fae88', '#3a8574'],
  cream: ['#fff3e0', '#fffaf0', '#f8e3cc'],
  cream_low: ['#f6d3b4', '#fbe0c4', '#eec3a4'],
  gold: ['#ffc22e', '#ffd04c', '#f7a81f'],
  gold_low: ['#f79a22', '#ffab2e', '#ec8420'],
  brown: ['#7a4432', '#8d5238', '#643628'],
  brown_low: ['#5a3038', '#6a3a3c', '#4a2734'],
  coral: ['#ff7358', '#ff8768', '#f05c4c'],
  coral_low: ['#e04848', '#ec5648', '#cf3a48'],
  plum: ['#5b3560', '#6d4270', '#482a52'],
  pink: ['#ff93ae', '#ffa9bd', '#f47c9e'],
  pink_low: ['#e8608e', '#f0709a', '#d84f84'],
  rose: ['#f56a92', '#ff80a0', '#e2557f'],
  rose_low: ['#d1436f', '#de5079', '#bd3767'],
  violet: ['#a884e4', '#bd9cf0', '#9270d4'],
  violet_low: ['#7352ae', '#8260bc', '#64469e'],
  blue: ['#5aa0f4', '#74b2fa', '#4a8ce8'],
  blue_low: ['#3c70d4', '#4a80de', '#3262c4']
};

/** Puts more yarns beside the ones of the valley. A name that is taken stops the studio. */
export function addYarns(yarns) {
  const taken = Object.keys(yarns).filter((name) => Object.hasOwn(YARN, name));
  if (taken.length) throw new Error(`The valley already has a yarn with this name: ${taken.join(', ')}. Give the new yarn another name.`);
  for (const [name, colours] of Object.entries(yarns)) YARN[name] = [HEATHER, ...colours, 3];
}
addYarns(YARNS);
export const IDS = Object.keys(YARNS);
