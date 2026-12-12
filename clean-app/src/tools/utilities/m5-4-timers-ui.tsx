import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Flag, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { ToolComponentProps } from '../../types/tool';
import {
  formatStopwatchMs,
  formatTimerSeconds,
  playWebAudioChime,
  type M54Mode
} from '../../engines/datetime-qr-random';
import { useM54ShellSync, type ExportSpec } from './m5-4-shared';

type PomodoroPhase = 'focus' | 'short-break' | 'long-break';

interface LapRecord {
  index: number;
  totalMs: number;
  splitMs: number;
}

export function M54TimersUi({
  mode,
  tool
}: ToolComponentProps & { mode: M54Mode }) {
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Timer state
  const [timerMinutes, setTimerMinutes] = useState('5');
  const [timerSecondsInput, setTimerSecondsInput] = useState('0');
  const [timerRemainingSec, setTimerRemainingSec] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);

  // Countdown to target date/time
  const defaultTarget = useMemo(() => {
    const d = new Date(Date.now() + 2 * 86_400_000);
    return d.toISOString().slice(0, 16);
  }, []);
  const [countdownTarget, setCountdownTarget] = useState(defaultTarget);
  const [countdownRunning, setCountdownRunning] = useState(true);
  const [countdownNowMs, setCountdownNowMs] = useState(() => Date.now());
  const countdownChimedRef = useRef(false);

  // Stopwatch
  const [swRunning, setSwRunning] = useState(false);
  const [swElapsedMs, setSwElapsedMs] = useState(0);
  const [swLaps, setSwLaps] = useState<LapRecord[]>([]);
  const swStartRef = useRef<number>(0);
  const swAccumRef = useRef<number>(0);

  // Pomodoro
  const [pomoFocusMin, setPomoFocusMin] = useState(25);
  const [pomoShortMin, setPomoShortMin] = useState(5);
  const [pomoLongMin, setPomoLongMin] = useState(15);
  const [pomoPhase, setPomoPhase] = useState<PomodoroPhase>('focus');
  const [pomoRemainingSec, setPomoRemainingSec] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [pomoCompletedCycles, setPomoCompletedCycles] = useState(0);

  // Reset when switching slug
  useEffect(() => {
    setTimerRunning(false);
    setTimerFinished(false);
    setSwRunning(false);
    setSwElapsedMs(0);
    setSwLaps([]);
    swAccumRef.current = 0;
    setPomoRunning(false);
    setPomoPhase('focus');
    setPomoRemainingSec(25 * 60);
    setCountdownRunning(true);
    countdownChimedRef.current = false;
  }, [tool.slug]);

  // Timer interval
  useEffect(() => {
    if (mode !== 'timer' || !timerRunning) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerFinished(true);
          if (soundEnabled) playWebAudioChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, timerRunning, soundEnabled]);

  // Countdown interval
  useEffect(() => {
    if (mode !== 'countdown' || !countdownRunning) return;
    const id = window.setInterval(() => {
      setCountdownNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, countdownRunning]);

  const countdownBreakdown = useMemo(() => {
    const targetMs = new Date(countdownTarget).getTime();
    if (!Number.isFinite(targetMs)) {
      return { valid: false, remainingMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, expired: false };
    }
    const diff = targetMs - countdownNowMs;
    const expired = diff <= 0;
    const absSec = Math.max(0, Math.floor(diff / 1000));
    return {
      valid: true,
      remainingMs: Math.max(0, diff),
      days: Math.floor(absSec / 86400),
      hours: Math.floor((absSec % 86400) / 3600),
      minutes: Math.floor((absSec % 3600) / 60),
      seconds: absSec % 60,
      expired
    };
  }, [countdownTarget, countdownNowMs]);

  useEffect(() => {
    if (mode === 'countdown' && countdownBreakdown.valid && countdownBreakdown.expired && !countdownChimedRef.current) {
      countdownChimedRef.current = true;
      if (soundEnabled) playWebAudioChime();
    }
  }, [mode, countdownBreakdown, soundEnabled]);

  // Stopwatch interval
  useEffect(() => {
    if (mode !== 'stopwatch' || !swRunning) return;
    swStartRef.current = performance.now();
    const id = window.setInterval(() => {
      setSwElapsedMs(swAccumRef.current + (performance.now() - swStartRef.current));
    }, 50);
    return () => window.clearInterval(id);
  }, [mode, swRunning]);

  // Pomodoro interval
  useEffect(() => {
    if (mode !== 'pomodoro' || !pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoRemainingSec((prev) => {
        if (prev <= 1) {
          if (soundEnabled) playWebAudioChime();
          setPomoRunning(false);
          if (pomoPhase === 'focus') {
            const nextCycles = pomoCompletedCycles + 1;
            setPomoCompletedCycles(nextCycles);
            const nextPhase: PomodoroPhase = nextCycles % 4 === 0 ? 'long-break' : 'short-break';
            setPomoPhase(nextPhase);
            return (nextPhase === 'long-break' ? pomoLongMin : pomoShortMin) * 60;
          }
          setPomoPhase('focus');
          return pomoFocusMin * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, pomoRunning, soundEnabled, pomoPhase, pomoCompletedCycles, pomoFocusMin, pomoShortMin, pomoLongMin]);

  const applyTimerPreset = useCallback((mins: number, secs = 0) => {
    setTimerRunning(false);
    setTimerFinished(false);
    setTimerMinutes(String(mins));
    setTimerSecondsInput(String(secs));
    setTimerRemainingSec(mins * 60 + secs);
  }, []);

  const toggleStopwatch = useCallback(() => {
    if (swRunning) {
      const total = swAccumRef.current + (performance.now() - swStartRef.current);
      swAccumRef.current = total;
      setSwElapsedMs(total);
      setSwRunning(false);
    } else {
      swStartRef.current = performance.now();
      setSwRunning(true);
    }
  }, [swRunning]);

  const recordLap = useCallback(() => {
    const current = swRunning ? swAccumRef.current + (performance.now() - swStartRef.current) : swElapsedMs;
    setSwLaps((prev) => {
      const prevTotal = prev[0]?.totalMs ?? 0;
      return [{ index: prev.length + 1, totalMs: current, splitMs: Math.max(0, current - prevTotal) }, ...prev];
    });
  }, [swRunning, swElapsedMs]);

  const resetStopwatch = useCallback(() => {
    setSwRunning(false);
    swAccumRef.current = 0;
    setSwElapsedMs(0);
    setSwLaps([]);
  }, []);

  const switchPomoPhase = useCallback(
    (phase: PomodoroPhase) => {
      setPomoRunning(false);
      setPomoPhase(phase);
      const mins = phase === 'focus' ? pomoFocusMin : phase === 'short-break' ? pomoShortMin : pomoLongMin;
      setPomoRemainingSec(mins * 60);
    },
    [pomoFocusMin, pomoShortMin, pomoLongMin]
  );

  const { statusText, copyPayload, exportSpec } = useMemo(() => {
    let status = 'Ready';
    let copy = '';
    let exp: ExportSpec | null = null;
    if (mode === 'timer') {
      const formatted = formatTimerSeconds(timerRemainingSec);
      status = timerFinished ? 'Timer complete!' : timerRunning ? `Running: ${formatted}` : `Paused: ${formatted}`;
      copy = formatted;
      exp = {
        content: JSON.stringify({ remainingSeconds: timerRemainingSec, formatted }, null, 2),
        filename: 'timer-state.json',
        mime: 'application/json;charset=utf-8'
      };
    } else if (mode === 'countdown') {
      const txt = `${countdownBreakdown.days}d ${countdownBreakdown.hours}h ${countdownBreakdown.minutes}m ${countdownBreakdown.seconds}s`;
      status = countdownBreakdown.expired ? 'Countdown reached target' : `Remaining: ${txt}`;
      copy = txt;
      exp = {
        content: JSON.stringify({ target: countdownTarget, ...countdownBreakdown }, null, 2),
        filename: 'countdown.json',
        mime: 'application/json;charset=utf-8'
      };
    } else if (mode === 'stopwatch') {
      const formatted = formatStopwatchMs(swElapsedMs);
      status = `${formatted} · ${swLaps.length} laps`;
      copy = formatted;
      const csv = ['Lap,Split,Total', ...swLaps.map((l) => `${l.index},${formatStopwatchMs(l.splitMs)},${formatStopwatchMs(l.totalMs)}`)].join('\n');
      exp = { content: csv, filename: 'stopwatch-laps.csv', mime: 'text/csv;charset=utf-8' };
    } else if (mode === 'pomodoro') {
      const formatted = formatTimerSeconds(pomoRemainingSec);
      status = `${pomoPhase.toUpperCase()} · ${formatted} · ${pomoCompletedCycles} cycles`;
      copy = `${pomoPhase}: ${formatted}`;
      exp = {
        content: JSON.stringify({ phase: pomoPhase, remainingSeconds: pomoRemainingSec, completedCycles: pomoCompletedCycles }, null, 2),
        filename: 'pomodoro-session.json',
        mime: 'application/json;charset=utf-8'
      };
    }
    return { statusText: status, copyPayload: copy, exportSpec: exp };
  }, [mode, timerRemainingSec, timerFinished, timerRunning, countdownBreakdown, countdownTarget, swElapsedMs, swLaps, pomoRemainingSec, pomoPhase, pomoCompletedCycles]);

  useM54ShellSync(statusText, copyPayload, exportSpec);

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            const next = !soundEnabled;
            setSoundEnabled(next);
            if (next) playWebAudioChime();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
          style={{ borderRadius: 'var(--radius-sm)' }}
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5" aria-hidden="true" /> : <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />}
          <span>{soundEnabled ? 'Chime On' : 'Chime Muted'}</span>
        </button>
      </div>

      {mode === 'timer' && (
        <div className="p-5 jk-surface space-y-5">
          <div className="flex flex-wrap gap-2">
            {[
              { label: '1 min', m: 1 },
              { label: '3 min', m: 3 },
              { label: '5 min', m: 5 },
              { label: '10 min', m: 10 },
              { label: '15 min', m: 15 },
              { label: '30 min', m: 30 }
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyTimerPreset(p.m)}
                className="px-3 py-1.5 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 max-w-sm">
            <div>
              <label htmlFor="m54-timer-min" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">
                Minutes
              </label>
              <input
                id="m54-timer-min"
                type="number"
                min="0"
                value={timerMinutes}
                onChange={(e) => {
                  setTimerMinutes(e.target.value);
                  const total = Math.max(0, Number(e.target.value || 0)) * 60 + Math.max(0, Number(timerSecondsInput || 0));
                  setTimerRemainingSec(total);
                  setTimerFinished(false);
                }}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <div>
              <label htmlFor="m54-timer-sec" className="block font-mono-jk text-xs font-extrabold uppercase mb-1">
                Seconds
              </label>
              <input
                id="m54-timer-sec"
                type="number"
                min="0"
                max="59"
                value={timerSecondsInput}
                onChange={(e) => {
                  setTimerSecondsInput(e.target.value);
                  const total = Math.max(0, Number(timerMinutes || 0)) * 60 + Math.max(0, Number(e.target.value || 0));
                  setTimerRemainingSec(total);
                  setTimerFinished(false);
                }}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
          </div>

          <div
            data-testid="m54-primary-output"
            className={`p-6 jk-surface text-center ${
              timerFinished ? 'bg-[var(--accent-danger)] text-[#111111]' : 'bg-[var(--accent-primary)] text-[#111111]'
            }`}
          >
            <div className="font-mono-jk text-5xl sm:text-6xl font-extrabold tracking-tight">
              {formatTimerSeconds(timerRemainingSec)}
            </div>
            <div className="font-mono-jk text-xs font-bold uppercase mt-2">
              {timerFinished ? 'Time is up!' : timerRunning ? 'Running' : 'Ready'}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (timerRemainingSec === 0) applyTimerPreset(Number(timerMinutes || 5), Number(timerSecondsInput || 0));
                setTimerFinished(false);
                setTimerRunning((r) => !r);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{timerRunning ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={() => applyTimerPreset(Number(timerMinutes || 0), Number(timerSecondsInput || 0))}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}

      {mode === 'countdown' && (
        <div className="p-5 jk-surface space-y-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex-1 min-w-[240px] space-y-1.5">
              <label htmlFor="m54-cd-target" className="block font-mono-jk text-xs font-extrabold uppercase">
                Target Date & Time
              </label>
              <input
                id="m54-cd-target"
                type="datetime-local"
                value={countdownTarget}
                onChange={(e) => {
                  countdownChimedRef.current = false;
                  setCountdownTarget(e.target.value);
                }}
                className="jk-input font-mono-jk font-bold"
              />
            </div>
            <button
              type="button"
              onClick={() => setCountdownRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {countdownRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{countdownRunning ? 'Pause Live' : 'Resume Live'}</span>
            </button>
          </div>

          <div data-testid="m54-primary-output" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Days', value: countdownBreakdown.days },
              { label: 'Hours', value: countdownBreakdown.hours },
              { label: 'Minutes', value: countdownBreakdown.minutes },
              { label: 'Seconds', value: countdownBreakdown.seconds }
            ].map((b) => (
              <div key={b.label} className="p-4 jk-surface bg-[var(--accent-primary)] text-[#111111] text-center">
                <div className="font-mono-jk text-3xl sm:text-4xl font-extrabold">
                  {String(b.value).padStart(2, '0')}
                </div>
                <div className="font-mono-jk text-xs font-extrabold uppercase mt-1">{b.label}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {mode === 'stopwatch' && (
        <div className="p-5 jk-surface space-y-4">
          <div data-testid="m54-primary-output" className="p-6 jk-surface bg-[var(--accent-primary)] text-[#111111] text-center">
            <div className="font-mono-jk text-5xl sm:text-6xl font-extrabold tracking-tight">
              {formatStopwatchMs(swElapsedMs)}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={toggleStopwatch}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {swRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{swRunning ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={recordLap}
              disabled={swElapsedMs === 0 && !swRunning}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--accent-info)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-45"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Flag className="w-4 h-4" />
              <span>Lap</span>
            </button>
            <button
              type="button"
              onClick={resetStopwatch}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
          </div>

          {swLaps.length > 0 && (
            <div className="space-y-1.5">
              <h2 className="font-mono-jk text-xs font-extrabold uppercase text-[var(--ink-muted)]">
                Laps ({swLaps.length})
              </h2>
              <div className="divide-y divide-[var(--line)] jk-surface overflow-hidden">
                {swLaps.map((lap) => (
                  <div key={lap.index} className="px-4 py-2 flex items-center justify-between font-mono-jk text-xs font-bold">
                    <span>Lap #{lap.index}</span>
                    <span>Split: {formatStopwatchMs(lap.splitMs)}</span>
                    <span>Total: {formatStopwatchMs(lap.totalMs)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {mode === 'pomodoro' && (
        <div className="p-5 jk-surface space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'focus', label: 'Focus' },
                { id: 'short-break', label: 'Short Break' },
                { id: 'long-break', label: 'Long Break' }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => switchPomoPhase(tab.id)}
                className={`px-3 py-1.5 text-xs font-extrabold uppercase jk-tactile-sm cursor-pointer ${
                  pomoPhase === tab.id ? 'bg-[var(--ink)] text-[var(--surface)]' : 'bg-[var(--surface)]'
                }`}
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            {[
              { id: 'm54-pomo-focus', label: 'Focus (m)', val: pomoFocusMin, set: setPomoFocusMin, phase: 'focus' as const },
              { id: 'm54-pomo-short', label: 'Short (m)', val: pomoShortMin, set: setPomoShortMin, phase: 'short-break' as const },
              { id: 'm54-pomo-long', label: 'Long (m)', val: pomoLongMin, set: setPomoLongMin, phase: 'long-break' as const }
            ].map((cfg) => (
              <div key={cfg.id}>
                <label htmlFor={cfg.id} className="block font-mono-jk text-[11px] font-bold uppercase mb-1">
                  {cfg.label}
                </label>
                <input
                  id={cfg.id}
                  type="number"
                  min="1"
                  max="120"
                  value={cfg.val}
                  onChange={(e) => {
                    const next = Math.max(1, Number(e.target.value || 1));
                    cfg.set(next);
                    if (pomoPhase === cfg.phase && !pomoRunning) {
                      setPomoRemainingSec(next * 60);
                    }
                  }}
                  className="jk-input font-mono-jk font-bold"
                />
              </div>
            ))}
          </div>

          <div data-testid="m54-primary-output" className="p-6 jk-surface bg-[var(--accent-primary)] text-[#111111] text-center">
            <div className="font-mono-jk text-xs font-extrabold uppercase">
              {pomoPhase.replace('-', ' ')} · Completed Cycles: {pomoCompletedCycles}
            </div>
            <div className="font-mono-jk text-5xl sm:text-6xl font-extrabold tracking-tight mt-1">
              {formatTimerSeconds(pomoRemainingSec)}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPomoRunning((r) => !r)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--accent-success)] text-[#111111] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              {pomoRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{pomoRunning ? 'Pause' : 'Start'}</span>
            </button>
            <button
              type="button"
              onClick={() => switchPomoPhase(pomoPhase)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-extrabold bg-[var(--surface)] jk-tactile-sm cursor-pointer"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
