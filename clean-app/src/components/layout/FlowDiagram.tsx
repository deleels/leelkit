import { useState } from 'react';

interface FlowDiagramProps {
  input: string;
  processor: string;
  lanes: [string, string, string];
  className?: string;
}

const LANE_Y = [40, 100, 160] as const;
const LANE_PATHS = LANE_Y.map((y) => `M232 100 C 252 100, 250 ${y}, 270 ${y}`);
const INPUT_PATH = 'M92 100 L128 100';
const CYCLE = '3s';

/**
 * One input, one processor, three parallel lanes, with a pulse running along each line.
 * The loop lasts 3 s, repeats, and restarts when the pointer enters the card.
 */
export function FlowDiagram({ input, processor, lanes, className }: FlowDiagramProps) {
  const [run, setRun] = useState(0);

  return (
    <svg
      viewBox="0 0 360 200"
      role="img"
      aria-label={`${input}, ${processor}: ${lanes.join(', ')}`}
      className={`jk-flow ${className ?? ''}`}
      onMouseEnter={() => setRun((n) => n + 1)}
    >
      <defs>
        <linearGradient id="jk-flow-core" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d8f1fb" />
        </linearGradient>
      </defs>

      <g fill="none" stroke="#1f6d8f" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round">
        <path d={INPUT_PATH} />
        {LANE_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </g>

      <g fontFamily="inherit" fontSize="12" fontWeight="600" fill="#0d2b3e">
        <rect x="14" y="82" width="78" height="36" rx="18" fill="#ffffff" stroke="#bfe1f6" />
        <text x="53" y="104" textAnchor="middle">{input}</text>

        <rect x="128" y="66" width="104" height="68" rx="20" fill="url(#jk-flow-core)" stroke="#8ec9ee" strokeWidth="1.5" />
        <circle cx="146" cy="84" r="4" fill="#2f9e44" />
        <text x="180" y="105" textAnchor="middle" fontSize="13" fontWeight="800">{processor}</text>

        {LANE_Y.map((y, i) => (
          <g key={y}>
            <rect x="270" y={y - 16} width="80" height="32" rx="16" fill="#ffffff" stroke="#bfe1f6" />
            <text x="310" y={y + 4} textAnchor="middle">{lanes[i]}</text>
          </g>
        ))}
      </g>

      <g key={run} className="jk-flow-pulses">
        <circle r="4" fill="#1f6d8f">
          <animateMotion dur={CYCLE} repeatCount="indefinite" path={INPUT_PATH} keyPoints="0;1;1" keyTimes="0;0.35;1" calcMode="linear" />
          <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" values="1;1;0;0" keyTimes="0;0.35;0.37;1" />
        </circle>
        {LANE_PATHS.map((d, i) => (
          <circle key={d} r="3.5" fill={['#1f6d8f', '#2f9e44', '#e8833a'][i]}>
            <animateMotion dur={CYCLE} repeatCount="indefinite" path={d} keyPoints="0;0;1;1" keyTimes="0;0.4;0.85;1" calcMode="linear" />
            <animate attributeName="opacity" dur={CYCLE} repeatCount="indefinite" values="0;0;1;1;0;0" keyTimes="0;0.38;0.4;0.85;0.87;1" />
          </circle>
        ))}
      </g>
    </svg>
  );
}
