// Litchi CSV columns. Source and evidence: docs/research/LITCHI_CSV_SPEC.md (third-party documentation, not confirmed by Litchi).
import type { ActionType } from '../core/types.ts';
export const MAX_ACTIONS = 15;
export const HEADER = ['latitude', 'longitude', 'altitude(m)', 'heading(deg)', 'curvesize(m)', 'rotationdir', 'gimbalmode', 'gimbalpitchangle',
  ...Array.from({ length: MAX_ACTIONS }, (_, i) => [`actiontype${i + 1}`, `actionparam${i + 1}`]).flat(),
  'altitudemode', 'speed(m/s)', 'poi_latitude', 'poi_longitude', 'poi_altitude(m)', 'poi_altitudemode', 'photo_timeinterval', 'photo_distinterval'];
export const ACTION_CODE: Record<ActionType, number> = { stay: 0, photo: 1, recordStart: 2, recordStop: 3, rotate: 4, tilt: 5 };
export const LIMITS = { legMin: 0.6, legMax: 1999, waypoints: 10000, stayS: 32, altMin: -200, altMax: 500, speed: 15, interval: 100, curveMin: 0.2 };
