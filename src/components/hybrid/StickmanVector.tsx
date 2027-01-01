import type { StickmanPose } from '../../types/episode.ts';

interface StickmanVectorProps {
  pose?: StickmanPose;
  color: string;
  accent: string;
  label?: string;
  size?: number;
}

export function StickmanVector({ pose = 'pointing', color, accent, label, size = 128 }: StickmanVectorProps) {
  const arms: Record<StickmanPose, { l: string; r: string }> = {
    neutral: { l: 'M 50 56 L 30 82', r: 'M 50 56 L 70 82' },
    thinking: { l: 'M 50 56 L 34 74 L 40 42', r: 'M 50 56 L 72 74' },
    pointing: { l: 'M 50 56 L 32 78', r: 'M 50 56 L 72 48 L 90 36' },
    running: { l: 'M 50 56 L 28 48', r: 'M 50 56 L 76 66' },
    celebrating: { l: 'M 50 56 L 26 28', r: 'M 50 56 L 74 28' },
    shocked: { l: 'M 50 56 L 28 38 L 36 28', r: 'M 50 56 L 72 38 L 64 28' },
    shrug: { l: 'M 50 56 L 30 48 L 24 62', r: 'M 50 56 L 70 48 L 76 62' },
  };

  const armSet = arms[pose] || arms.pointing;

  return (
    <div className="flex flex-col items-center">
      <svg width={size} height={size * 1.15} viewBox="0 0 100 116" fill="none">
        {/* Head */}
        <circle cx={50} cy={24} r={14} stroke={color} strokeWidth={4.2} fill="none" />
        {/* Expressive eyes */}
        <circle cx={45} cy={22} r={1.8} fill={color} />
        <circle cx={55} cy={22} r={1.8} fill={color} />
        {pose === 'shocked' ? (
          <circle cx={50} cy={30} r={3} stroke={accent} strokeWidth={2.2} />
        ) : pose === 'thinking' ? (
          <path d="M 45 29 Q 50 27 55 29" stroke={color} strokeWidth={2.2} strokeLinecap="round" />
        ) : (
          <path d="M 44 29 Q 50 34 56 29" stroke={accent} strokeWidth={2.2} strokeLinecap="round" />
        )}
        {/* Body */}
        <line x1={50} y1={38} x2={50} y2={78} stroke={color} strokeWidth={4.2} strokeLinecap="round" />
        {/* Arms */}
        <path d={armSet.l} stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        <path d={armSet.r} stroke={pose === 'pointing' ? accent : color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
        {/* Legs */}
        {pose === 'running' ? (
          <>
            <path d="M 50 78 L 32 94 L 24 108" stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
            <path d="M 50 78 L 68 92 L 78 106" stroke={color} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
          </>
        ) : (
          <>
            <line x1={50} y1={78} x2={34} y2={108} stroke={color} strokeWidth={4} strokeLinecap="round" />
            <line x1={50} y1={78} x2={66} y2={108} stroke={color} strokeWidth={4} strokeLinecap="round" />
          </>
        )}
      </svg>
      {label && (
        <div
          className="px-2.5 py-0.5 rounded text-xs font-semibold -mt-1 max-w-[140px] text-center"
          style={{ backgroundColor: accent, color: '#0B0E14' }}
        >
          {label}
        </div>
      )}
    </div>
  );
}
