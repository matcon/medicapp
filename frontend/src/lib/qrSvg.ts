import { encodeQrMatrix, generateQrSvgString } from './qrCore.mjs';

export interface QrMatrixResult {
  version: number;
  size: number;
  modules: number[][];
}

export function buildQrMatrix(text: string): QrMatrixResult {
  return encodeQrMatrix(text) as QrMatrixResult;
}

export function buildQrSvg(
  text: string,
  options?: { quietZone?: number; fg?: string; bg?: string }
): string {
  return generateQrSvgString(text, options);
}
