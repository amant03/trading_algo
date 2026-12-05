import { useEffect, useState } from 'react';
import { get, patch } from '../api';
import { useLive } from '../ws';
import { cls } from '../format';
import { useToast } from '../components/Toasts';
import type { AlgorithmConfig } from '../types';

const META: Record<string, { desc: string; accent: string }> = {
  ma_cross: { desc: 'Trend-following cross of fast vs slow moving averages. Longs on golden cross, shorts on death cross.', accent: '#ffb020' },
  rsi_reversal: { desc: 'Mean-reversion signals when RSI leaves overbought / oversold extremes with momentum confirmation.', accent: 'var(--accent2)' },
  macd_cross: { desc: 'Momentum MACD crossovers on the histogram with volume confirmation for higher confidence entries.', accent: '#9d7bff' },
  bb_breakout: { desc: 'Volatility breakouts — entries on strong closes beyond the upper or lower Bollinger bands.', accent: '#00d68f' },
  supertrend: { desc: 'SuperTrend trend-flip system — rides trends while the ATF-based band holds its direction.', accent: '#ff5c5c' },
  stoch_cross: { desc: 'Stochastic momentum — %K crossing %D out of oversold / overbought zones for timing entries.', accent: 'var(--accent2)' },
  vwap_reversion: { desc: 'Institutional VWAP reclaim — entries when price reclaims or loses the volume-weighted average.', accent: '#f72585' },
  donchian_breakout: { desc: 'Donchian channel breakout — classic trend-following entries on N-bar high/low breaks.', accent: '#ffd166' },
};

/** Mirrors the engine's DEFAULT_CONFIGS so the page still renders when the
 *  static deploy has no live backend to answer /api/algorithms. */
const FALLBACK_CONFIGS: AlgorithmConfig[] = [
  { strategy: 'ma_cross', enabled: true, params: { fast: 20, slow: 50 } },
  { strategy: 'rsi_reversal', enabled: true, params: { period: 14, oversold: 30, overbought: 70 } },
  { strategy: 'macd_cross', enabled: true, params: { fast: 12, slow: 26, signal: 9 } },
  { strategy: 'bb_breakout', enabled: true, params: { period: 20, mult: 2 } },
  { strategy: 'supertrend', enabled: true, params: { period: 10, mult: 3 } },
  { strategy: 'stoch_cross', enabled: true, params: { kPeriod: 14, dPeriod: 3, oversold: 20, overbought: 80 } },
  { strategy: 'vwap_reversion', enabled: true, params: { lookback: 60, bufferPct: 0.05 } },
  { strategy: 'donchian_breakout', enabled: true, params: { period: 20 } },
];

export default function Algorithms() {
  const toast = useToast();
  const signals = useLive((s) => s.signals);
  const [configs, setConfigs] = useState<AlgorithmConfig[]>([]);
  const [backendLive, setBackendLive] = useState(false);

  useEffect(() => {
    refresh();
  }, []);

  const refresh = () => {
    get<AlgorithmConfig[]>('/api/algorithms')
      .then((c) => {
        setConfigs(c);
        setBackendLive(true);
      })
      .catch(() => {
        setConfigs(FALLBACK_CONFIGS);
        setBackendLive(false);
      });
  };

  const toggle = async (c: AlgorithmConfig, enabled: boolean) => {
    if (!backendLive) {
      toast('Switches need the live backend — this deployment is showing the published defaults.', 'err');
      return;
    }
    try {
      const res = await patch<AlgorithmConfig>(`/api/algorithms/${c.strategy}`, { enabled });
      setConfigs((prev) => prev.map((x) => (x.strategy === res.strategy ? { ...x, enabled: res.enabled } : x)));
      toast(`${c.strategy.toUpperCase()} ${res.enabled ? 'enabled' : 'disabled'}`, 'ok');
    } catch (e) {
      toast((e as Error).message, 'err');
    }
  };

  const byStrategy = (strategy: string) => signals.filter((s) => s.strategy === strategy).slice(0, 5);

  return (
    <div>
      <h1 style={{ marginBottom: 4 }}>Strategy lab</h1>
      <p className="muted" style={{ marginBottom: 12, fontSize: 13 }}>
        Eight strategies watch the market and print buy/sell signals with a reason. Pause the ones you
        don't want — the Paper Lab trades the enabled ones with virtual cash.
      </p>
      {!backendLive && (
        <div className="panel" style={{ marginBottom: 16, padding: '10px 14px' }}>
          <span className="hint" style={{ letterSpacing: 0, textTransform: 'none' }}>
            Read-only mode: this deployment is running on published data, so switches can't change
            anything yet. The defaults below are what the engine runs.
          </span>
        </div>
      )}

      <div className="grid-2">
        {configs.map((c, i) => {
          const meta = META[c.strategy] ?? { desc: '', accent: 'var(--accent2)' };
          const recent = byStrategy(c.strategy);
          return (
            <div key={c.strategy} className={cls('algo-card reveal', !c.enabled && 'off')} style={{ borderTop: `2px solid ${c.enabled ? meta.accent : 'transparent'}` }}>
              <div className="algo-head">
                <span className="algo-name">{c.strategy.toUpperCase()}</span>
                <div className={cls('switch', c.enabled && 'on')} onClick={() => toggle(c, !c.enabled)} title={c.enabled ? 'Disable' : 'Enable'} />
              </div>
              <div className="algo-desc">{meta.desc}</div>
              <div className="algo-params">
                {Object.entries(c.params ?? {}).map(([k, v]) => (
                  <span key={k} className="algo-param">{k} <b>{String(v)}</b></span>
                ))}
                {!Object.keys(c.params ?? {}).length && <span className="algo-param">default</span>}
              </div>
              <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="mono dim" style={{ fontSize: 11 }}>
                  {!backendLive ? `${c.enabled ? 'ON' : 'OFF'} · defaults` : c.enabled ? 'LIVE' : 'PAUSED'}
                </span>
                <span className="mono" style={{ fontSize: 11, color: 'var(--accent)' }}>{recent.length} recent signals</span>
              </div>
              {recent.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  {recent.map((s) => (
                    <div key={s.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, padding: '3px 0', borderTop: '1px solid rgba(26,36,51,0.5)' }}>
                      <span className={cls('mono', s.direction === 'BUY' ? 'up' : 'down')}>{s.direction}</span>
                      <span className="muted">{s.reason.slice(0, 60)}…</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}