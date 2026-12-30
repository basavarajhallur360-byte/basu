import React from 'react';

interface TokenQrCodeProps {
  value: string;
  size?: number;
}

export const TokenQrCode: React.FC<TokenQrCodeProps> = ({
  value,
  size = 112,
}) => {
  const grid = 11;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const cells: boolean[][] = Array.from({ length: grid }, (_, r) =>
    Array.from({ length: grid }, (_, c) => {
      const inTopLeft = r < 4 && c < 4;
      const inTopRight = r < 4 && c >= grid - 4;
      const inBottomLeft = r >= grid - 4 && c < 4;

      if (inTopLeft || inTopRight || inBottomLeft) {
        const lr = r >= grid - 4 ? r - (grid - 4) : r;
        const lc = c >= grid - 4 ? c - (grid - 4) : c;
        if (lr === 3 || lc === 3) return false;
        if (lr === 0 || lr === 2 || lc === 0 || lc === 2) return true;
        return lr === 1 && lc === 1;
      }

      const bitIndex = (r * grid + c) % 31;
      const mixed = Math.imul(hash ^ (r * 37 + c * 17), 2654435761);
      return ((mixed >>> bitIndex) & 1) === 1;
    })
  );

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${grid} ${grid}`}
      role="img"
      aria-label={`Digital pass QR matrix for ${value}`}
      className="bg-white p-2 rounded-md border border-light-outline-variant shrink-0"
    >
      <rect width={grid} height={grid} fill="#FFFFFF" />
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c}
              y={r}
              width={0.92}
              height={0.92}
              fill="#191D17"
            />
          ) : null
        )
      )}
    </svg>
  );
};
