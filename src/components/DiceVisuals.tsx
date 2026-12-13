import React from 'react';

interface TriangularDieProps {
  value: number | null;
  rolling?: boolean;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}

export const TriangularDieSvg: React.FC<TriangularDieProps> = ({
  value,
  rolling = false,
  size = 'md',
  label,
}) => {
  const dim = size === 'sm' ? 40 : size === 'lg' ? 64 : 50;
  return (
    <div className="inline-flex flex-col items-center">
      <svg
        width={dim}
        height={dim}
        viewBox="0 0 64 64"
        aria-label={label ?? (value ? `Triangular die showing ${value}` : 'Triangular die')}
        className={rolling ? 'animate-die-tumble' : 'transition-transform duration-150'}
      >
        <polygon
          points="32,5 59,55 5,55"
          fill={value ? '#F59E0B' : '#E2E8F0'}
          stroke="#0F172A"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <polygon
          points="32,14 50,49 14,49"
          fill={value ? '#FFFBEB' : '#FFFFFF'}
          stroke={value ? '#B45309' : '#94A3B8'}
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <text
          x="32"
          y="43"
          textAnchor="middle"
          fill={value ? '#0F172A' : '#64748B'}
          fontSize="21"
          fontWeight="800"
          fontFamily="JetBrains Mono, monospace"
        >
          {value ?? '?'}
        </text>
      </svg>
    </div>
  );
};

interface CubeDieProps {
  value: number;
  bonus?: boolean;
  rolling?: boolean;
  size?: 'sm' | 'md';
}

const PIP_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[32, 32]],
  2: [
    [20, 20],
    [44, 44],
  ],
  3: [
    [20, 20],
    [32, 32],
    [44, 44],
  ],
  4: [
    [20, 20],
    [44, 20],
    [20, 44],
    [44, 44],
  ],
  5: [
    [20, 20],
    [44, 20],
    [32, 32],
    [20, 44],
    [44, 44],
  ],
  6: [
    [20, 18],
    [44, 18],
    [20, 32],
    [44, 32],
    [20, 46],
    [44, 46],
  ],
};

export const CubeDieSvg: React.FC<CubeDieProps> = ({
  value,
  bonus = false,
  rolling = false,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 38 : 48;
  const clamped = Math.max(1, Math.min(6, Math.round(value)));
  const pips = PIP_POSITIONS[clamped] ?? PIP_POSITIONS[1];

  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 64 64"
      aria-label={bonus ? `Bonus re-spin cube die showing ${clamped}` : `Cube die showing ${clamped}`}
      className={rolling ? 'animate-die-tumble' : 'transition-transform duration-150'}
    >
      <rect
        x="4"
        y="4"
        width="56"
        height="56"
        rx="12"
        fill={bonus ? '#FEF3C7' : '#FFFFFF'}
        stroke={bonus ? '#D97706' : '#0F172A'}
        strokeWidth="3"
      />
      {pips.map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r="5"
          fill={bonus ? '#92400E' : clamped === 6 ? '#DC2626' : '#0F172A'}
        />
      ))}
    </svg>
  );
};

interface OctaDieProps {
  value: number;
  bonus?: boolean;
  rolling?: boolean;
  size?: 'sm' | 'md';
}

/**
 * 8-Sided Octa Dice (D8) — faceted sapphire-indigo octahedron diamond die (1–8)
 */
export const OctaDieSvg: React.FC<OctaDieProps> = ({
  value,
  bonus = false,
  rolling = false,
  size = 'md',
}) => {
  const dim = size === 'sm' ? 42 : 52;
  const clamped = Math.max(1, Math.min(8, Math.round(value)));
  const isMax = clamped === 8;

  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 64 64"
      aria-label={bonus ? `Bonus Octa D8 die showing ${clamped}` : `Octa D8 die showing ${clamped}`}
      className={rolling ? 'animate-die-tumble' : 'transition-transform duration-150'}
    >
      {/* Outer faceted octahedron diamond silhouette */}
      <polygon
        points="32,3 59,32 32,61 5,32"
        fill={bonus ? '#6366F1' : isMax ? '#4338CA' : '#312E81'}
        stroke="#0F172A"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
      {/* Upper bevel facets */}
      <polygon
        points="32,3 59,32 45,38 32,15"
        fill="#4F46E5"
        opacity="0.72"
      />
      <polygon
        points="32,3 5,32 19,38 32,15"
        fill="#818CF8"
        opacity="0.48"
      />
      {/* Central upward-pointing octahedron triangle face */}
      <polygon
        points="32,13 50,42 14,42"
        fill={bonus ? '#EEF2FF' : '#E0E7FF'}
        stroke="#3730A3"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {/* Bold 1–8 value */}
      <text
        x="32"
        y="37"
        textAnchor="middle"
        fill={isMax ? '#B91C1C' : '#1E1B4B'}
        fontSize="19"
        fontWeight="900"
        fontFamily="JetBrains Mono, monospace"
      >
        {clamped}
      </text>
      {/* Subtle D8 stamp */}
      <text
        x="32"
        y="54"
        textAnchor="middle"
        fill="#C7D2FE"
        fontSize="8.5"
        fontWeight="800"
        fontFamily="JetBrains Mono, monospace"
      >
        D8
      </text>
    </svg>
  );
};
