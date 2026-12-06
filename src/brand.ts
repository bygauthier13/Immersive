/**
 * Brand layer: name, line, campaign, copy and the core palette (mirrored as
 * CSS custom properties in styles/base.css — change both together). Each
 * edition has its own (src/editions/).
 */
import { EDITION } from './edition';

export type { Brand } from './editions/types';
export const BRAND = EDITION.brand;
