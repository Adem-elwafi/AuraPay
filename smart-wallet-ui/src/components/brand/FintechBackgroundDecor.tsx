import React from 'react'

/**
 * ============================================================================
 * FINTECH BACKGROUND DECOR — straight architectural blueprint geometry
 * ============================================================================
 * FinBank / Wefha visual system: strictly 0°/90° lines (plus 45° hairline
 * rules), square nodes, rectangular columns and flat 1px ledger tags.
 * No rosettes, petals, domes, radar arcs or glow gradients. Colors come from
 * theme tokens (`var(--accent)`, `var(--surface)`, `var(--line-strong)`,
 * `currentColor`) so every piece adapts to light and dark themes.
 */

export interface FintechDecorProps {
  className?: string
  opacity?: number
}

/* ----------------------------------------------------------------------------
 * 1. FintechStatsCorner — orthogonal grid, polyline trend, columns, ARR tag
 * -------------------------------------------------------------------------- */
export const FintechStatsCorner: React.FC<FintechDecorProps> = ({
  className = '',
  opacity = 1,
}) => {
  const bars = [
    { x: 92, h: 34 },
    { x: 124, h: 52 },
    { x: 156, h: 44 },
    { x: 188, h: 72 },
    { x: 220, h: 62 },
    { x: 252, h: 92 },
    { x: 284, h: 112 },
  ]
  const nodes: Array<[number, number]> = [
    [112, 262],
    [188, 214],
    [252, 214],
    [316, 150],
    [404, 96],
  ]
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      style={{ opacity }}
    >
      <svg viewBox="0 0 560 420" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-auto w-full">
        <defs>
          <pattern id="fsc-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" stroke="var(--accent)" strokeOpacity="0.14" strokeWidth="1" />
          </pattern>
        </defs>

        {/* Orthogonal coordinate grid + frame */}
        <rect x="64" y="40" width="476" height="336" fill="url(#fsc-grid)" />
        <rect x="64" y="40" width="476" height="336" stroke="var(--accent)" strokeOpacity="0.26" strokeWidth="1" />
        <path d="M 64 304 H 540 M 64 208 H 540" stroke="var(--accent)" strokeOpacity="0.2" strokeWidth="1" />

        {/* Corner brackets */}
        <path
          d="M 48 64 V 24 H 88 M 516 24 H 556 V 64 M 48 352 V 392 H 88 M 516 392 H 556 V 352"
          stroke="currentColor"
          strokeOpacity="0.4"
          strokeWidth="1.25"
        />

        {/* Flat rectangular columns */}
        {bars.map((b) => (
          <rect
            key={b.x}
            x={b.x}
            y={304 - b.h}
            width="16"
            height={b.h}
            rx="1"
            fill="var(--accent)"
            fillOpacity={0.14 + b.h / 600}
          />
        ))}

        {/* Straight-segment trend + square node markers */}
        <polyline
          points="112,262 188,214 252,214 316,150 404,96"
          stroke="var(--accent)"
          strokeWidth="2"
          strokeLinejoin="miter"
          fill="none"
        />
        {nodes.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x - 4} y={y - 4} width="8" height="8" fill="var(--surface)" stroke="var(--accent)" strokeWidth="2" />
        ))}

        {/* Flat 1px ledger tag */}
        <g transform="translate(330, 38)">
          <rect width="190" height="36" rx="6" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1" />
          <rect x="12" y="13" width="10" height="10" fill="var(--accent)" />
          <text x="32" y="23" fontFamily="ui-monospace, monospace" fontSize="12" fontWeight="700" fill="var(--accent-text)">
            +28.4% ARR
          </text>
          <text x="124" y="23" fontFamily="ui-monospace, monospace" fontSize="10" fontWeight="600" fill="var(--muted)">
            ALPHA 99.82
          </text>
        </g>
      </svg>
    </div>
  )
}

/* ----------------------------------------------------------------------------
 * 2. FintechCashFlowCorner — right-angle bus routing, square junctions, TX tag
 * -------------------------------------------------------------------------- */
export const FintechCashFlowCorner: React.FC<FintechDecorProps> = ({
  className = '',
  opacity = 1,
}) => {
  const junctions: Array<[number, number, boolean]> = [
    [96, 292, true],
    [200, 224, false],
    [304, 156, true],
    [152, 188, false],
  ]
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
      style={{ opacity }}
    >
      <svg viewBox="0 0 560 420" fill="none" xmlns="http://www.w3.org/2000/svg" className="h-auto w-full">
        <defs>
          <pattern id="fcf-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" stroke="var(--accent)" strokeOpacity="0.09" strokeWidth="1" />
          </pattern>
        </defs>
        <rect x="0" y="120" width="420" height="300" fill="url(#fcf-grid)" />

        {/* Strict 0°/90° bus routes */}
        <path d="M 0 380 H 96 V 292 H 200 V 224 H 304 V 156 H 440" stroke="var(--accent)" strokeOpacity="0.5" strokeWidth="1.75" />
        <path
          d="M 0 336 H 56 V 252 H 152 V 188 H 264 V 120 H 380"
          stroke="var(--accent)"
          strokeOpacity="0.3"
          strokeWidth="1.25"
          strokeDasharray="5 5"
        />
        <path d="M 48 420 V 340 H 128 V 292" stroke="var(--accent)" strokeOpacity="0.34" strokeWidth="1.25" />
        <path d="M 200 224 V 380 H 320" stroke="var(--accent)" strokeOpacity="0.24" strokeWidth="1.25" />

        {/* Square junction nodes */}
        {junctions.map(([x, y, solid]) => (
          <rect
            key={`${x}-${y}`}
            x={x - 5}
            y={y - 5}
            width="10"
            height="10"
            fill={solid ? 'var(--accent)' : 'var(--surface)'}
            stroke="var(--accent)"
            strokeWidth="2"
          />
        ))}

        {/* Corner bracket */}
        <path d="M 16 140 V 108 H 48" stroke="currentColor" strokeOpacity="0.4" strokeWidth="1.25" />

        {/* Flat ledger tag */}
        <g transform="translate(240, 238)">
          <rect width="184" height="34" rx="6" fill="var(--surface)" stroke="var(--line-strong)" strokeWidth="1" />
          <rect x="12" y="12" width="10" height="10" fill="var(--accent)" />
          <text x="32" y="22" fontFamily="ui-monospace, monospace" fontSize="11" fontWeight="700" fill="var(--text)">
            TX · 0x88F4B · TND
          </text>
        </g>
      </svg>
    </div>
  )
}

/* ----------------------------------------------------------------------------
 * 3. FintechBankPattern — micro-grid, stepped vault frame, brackets, 45° rules
 * -------------------------------------------------------------------------- */
export const FintechBankPattern: React.FC<FintechDecorProps> = ({
  className = '',
  opacity = 1,
}) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 select-none overflow-hidden ${className}`}
      style={{ opacity, color: 'var(--frame-text, #ffffff)' }}
    >
      <svg
        viewBox="0 0 400 560"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full"
      >
        <defs>
          <pattern id="fbp-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" stroke="currentColor" strokeOpacity="0.1" strokeWidth="0.75" />
          </pattern>
        </defs>
        <rect width="400" height="560" fill="url(#fbp-grid)" />

        {/* Stepped rectangular vault frame */}
        <rect x="44" y="88" width="312" height="384" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
        <path
          d="M 68 112 H 332 V 448 H 68 Z"
          stroke="currentColor"
          strokeOpacity="0.07"
          strokeWidth="1"
        />
        <path d="M 0 140 H 120 V 164 H 144" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />
        <path d="M 400 420 H 280 V 396 H 256" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" />

        {/* Architectural corner brackets ┌ ┐ └ ┘ */}
        <path
          d="M 24 64 V 24 H 64 M 336 24 H 376 V 64 M 24 496 V 536 H 64 M 336 536 H 376 V 496"
          stroke="currentColor"
          strokeOpacity="0.38"
          strokeWidth="1.25"
        />

        {/* Straight 45° rule hairlines */}
        <g stroke="currentColor" strokeOpacity="0.16" strokeWidth="1">
          <line x1="300" y1="24" x2="376" y2="100" />
          <line x1="316" y1="24" x2="376" y2="84" />
          <line x1="332" y1="24" x2="376" y2="68" />
          <line x1="24" y1="460" x2="100" y2="536" />
          <line x1="24" y1="476" x2="84" y2="536" />
          <line x1="24" y1="492" x2="68" y2="536" />
        </g>

        {/* Ledger coordinates */}
        <g fontFamily="ui-monospace, monospace" fontSize="8" fill="currentColor" fillOpacity="0.4">
          <text x="52" y="82">X 044 · Y 088</text>
          <text x="272" y="486">X 356 · Y 472</text>
        </g>
        <path d="M 196 280 H 204 M 200 276 V 284" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1" />
      </svg>
    </div>
  )
}

export default {
  FintechStatsCorner,
  FintechCashFlowCorner,
  FintechBankPattern,
}
