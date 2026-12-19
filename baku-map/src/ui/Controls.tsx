interface Props {
  bearing: number;
  tilted: boolean;
  onZoom(d: number): void;
  onNorth(): void;
  onTilt(): void;
  onReset(): void;
  onLegend(): void;
}

export function Controls({ bearing, tilted, onZoom, onNorth, onTilt, onReset, onLegend }: Props) {
  return (
    <div className="controls" role="toolbar" aria-label="Map controls">
      <button className="ctl" onClick={() => onZoom(1)} aria-label="Zoom in" title="Zoom in (+)">+</button>
      <button className="ctl" onClick={() => onZoom(-1)} aria-label="Zoom out" title="Zoom out (−)">−</button>
      <button className="ctl" onClick={onNorth} aria-label="Reset north" title="North up">
        <svg width="18" height="18" viewBox="0 0 24 24" style={{ transform: `rotate(${-bearing}deg)` }}>
          <path d="M12 2 16 12H8Z" fill="#ff4d4d" /><path d="M12 22 8 12h8Z" fill="#cfd8dc" />
        </svg>
      </button>
      <button className={`ctl ${tilted ? 'ctl-on' : ''}`} onClick={onTilt} aria-label="Toggle 3D" title="3D buildings (T)">3D</button>
      <button className="ctl" onClick={onReset} aria-label="Reset map" title="Reset map (R)">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></svg>
      </button>
      <button className="ctl ctl-legend" onClick={onLegend} aria-label="Legend" title="Legend (L)">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M8 6h13M8 12h13M8 18h13" /><circle cx="3.5" cy="6" r="1" /><circle cx="3.5" cy="12" r="1" /><circle cx="3.5" cy="18" r="1" /></svg>
      </button>
    </div>
  );
}
