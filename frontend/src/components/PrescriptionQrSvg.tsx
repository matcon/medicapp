'use client';

import { useMemo } from 'react';
import { buildQrMatrix } from '@/lib/qrSvg';

export function PrescriptionQrSvg({
  value,
  sizePx = 156,
  label = 'Código QR de verificación criptográfica de Receta Electrónica',
}: {
  value: string;
  sizePx?: number;
  label?: string;
}) {
  const { total, pathData } = useMemo(() => {
    const quietZone = 4;
    const { size, modules } = buildQrMatrix(value);
    const cmds: string[] = [];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (modules[r][c] === 1) {
          cmds.push(`M${c + quietZone},${r + quietZone}h1v1h-1z`);
        }
      }
    }
    return { total: size + quietZone * 2, pathData: cmds.join('') };
  }, [value]);

  return (
    <svg
      role="img"
      aria-label={label}
      width={sizePx}
      height={sizePx}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      className="rounded border border-slate-200 bg-white p-1.5 shadow-xs"
    >
      <rect width={total} height={total} fill="#FFFFFF" />
      <path d={pathData} fill="#0F172A" />
    </svg>
  );
}
