import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  UNIT_PRICE_UNITS,
  calculateElectricityCost,
  calculateFuelCost,
  calculateSplitBill,
  compareUnitPrices,
  formatMoney,
  type DistanceUnit,
  type EfficiencyUnit,
  type FuelPriceUnit,
  type UnitPriceOptionInput
} from '../../engines/finance-calculators';
import { ErrorAlert, StatCard, type ToolResultMeta } from './batch-m5-3-schedule';

export type BillsMode = 'split-bill' | 'unit-price' | 'electricity-cost' | 'fuel-cost';

export interface BillsPanelProps {
  mode: BillsMode;
  currencySymbol: string;
  seededNumber?: string | null;
  onResultMeta: (meta: ToolResultMeta) => void;
}

export function BatchM53BillsPanel({
  mode,
  currencySymbol,
  seededNumber,
  onResultMeta
}: BillsPanelProps) {
  const [splitSubtotal, setSplitSubtotal] = useState<string>('140');
  const [splitTaxPct, setSplitTaxPct] = useState<string>('8.5');
  const [splitTipPct, setSplitTipPct] = useState<string>('18');
  const [splitPeople, setSplitPeople] = useState<string>('4');
  const [splitFee, setSplitFee] = useState<string>('0');
  const [splitRounding, setSplitRounding] = useState<'none' | 'up-dollar' | 'up-half'>('none');

  const [unitOptions, setUnitOptions] = useState<UnitPriceOptionInput[]>([
    { id: 'opt-1', name: 'Option A (Standard)', price: 4.99, quantity: 500, unit: 'g' },
    { id: 'opt-2', name: 'Option B (Family Pack)', price: 8.49, quantity: 1, unit: 'kg' },
    { id: 'opt-3', name: 'Option C (Imported)', price: 5.99, quantity: 16, unit: 'oz' }
  ]);

  const [watts, setWatts] = useState<string>('1500');
  const [hoursDay, setHoursDay] = useState<string>('6');
  const [daysMonth, setDaysMonth] = useState<string>('30');
  const [rateKwh, setRateKwh] = useState<string>('0.16');

  const [fuelDist, setFuelDist] = useState<string>('320');
  const [fuelDistUnit, setFuelDistUnit] = useState<DistanceUnit>('km');
  const [fuelEff, setFuelEff] = useState<string>('7.5');
  const [fuelEffUnit, setFuelEffUnit] = useState<EfficiencyUnit>('l_per_100km');
  const [fuelPrice, setFuelPrice] = useState<string>('1.65');
  const [fuelPriceUnit, setFuelPriceUnit] = useState<FuelPriceUnit>('per_liter');
  const [fuelRoundTrip, setFuelRoundTrip] = useState<boolean>(false);

  useEffect(() => {
    if (!seededNumber) return;
    if (mode === 'split-bill') setSplitSubtotal(seededNumber);
    else if (mode === 'electricity-cost') setWatts(seededNumber);
    else if (mode === 'fuel-cost') setFuelDist(seededNumber);
  }, [seededNumber, mode]);

  const splitState = useMemo(() => {
    if (mode !== 'split-bill') return null;
    try {
      return {
        error: null,
        result: calculateSplitBill({
          subtotal: Number(splitSubtotal),
          taxPercent: Number(splitTaxPct),
          tipPercent: Number(splitTipPct),
          people: Number(splitPeople),
          extraFee: Number(splitFee) || 0,
          rounding: splitRounding
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid split bill inputs.', result: null };
    }
  }, [mode, splitSubtotal, splitTaxPct, splitTipPct, splitPeople, splitFee, splitRounding]);

  const unitPriceState = useMemo(() => {
    if (mode !== 'unit-price') return null;
    try {
      return { error: null, result: compareUnitPrices(unitOptions) };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid comparison items.', result: null };
    }
  }, [mode, unitOptions]);

  const elecState = useMemo(() => {
    if (mode !== 'electricity-cost') return null;
    try {
      return {
        error: null,
        result: calculateElectricityCost({
          watts: Number(watts),
          hoursPerDay: Number(hoursDay),
          daysPerMonth: Number(daysMonth),
          ratePerKwh: Number(rateKwh)
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid electricity inputs.', result: null };
    }
  }, [mode, watts, hoursDay, daysMonth, rateKwh]);

  const fuelState = useMemo(() => {
    if (mode !== 'fuel-cost') return null;
    try {
      return {
        error: null,
        result: calculateFuelCost({
          distance: Number(fuelDist),
          distanceUnit: fuelDistUnit,
          efficiency: Number(fuelEff),
          efficiencyUnit: fuelEffUnit,
          fuelPrice: Number(fuelPrice),
          fuelPriceUnit,
          roundTrip: fuelRoundTrip
        })
      };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Invalid fuel inputs.', result: null };
    }
  }, [mode, fuelDist, fuelDistUnit, fuelEff, fuelEffUnit, fuelPrice, fuelPriceUnit, fuelRoundTrip]);

  useEffect(() => {
    if (mode === 'split-bill' && splitState) {
      if (splitState.error) onResultMeta({ statusText: splitState.error, copyPayload: '', exportData: null });
      else if (splitState.result) {
        const r = splitState.result;
        const txt = `Per Person: ${formatMoney(r.perPersonTotal, currencySymbol)} · Grand Total: ${formatMoney(r.grandTotal, currencySymbol)}`;
        onResultMeta({ statusText: txt, copyPayload: txt, exportData: { content: JSON.stringify(r, null, 2), ext: 'json', mime: 'application/json;charset=utf-8' } });
      }
    } else if (mode === 'unit-price' && unitPriceState) {
      if (unitPriceState.error) onResultMeta({ statusText: unitPriceState.error, copyPayload: '', exportData: null });
      else if (unitPriceState.result) {
        const best = unitPriceState.result.options.find((o) => o.isBest);
        const txt = best ? `Best Value: ${best.name} (${formatMoney(best.pricePerDisplayUnit, currencySymbol)} / ${best.displayUnitLabel})` : '';
        onResultMeta({ statusText: txt, copyPayload: txt, exportData: { content: JSON.stringify(unitPriceState.result, null, 2), ext: 'json', mime: 'application/json;charset=utf-8' } });
      }
    } else if (mode === 'electricity-cost' && elecState) {
      if (elecState.error) onResultMeta({ statusText: elecState.error, copyPayload: '', exportData: null });
      else if (elecState.result) {
        const r = elecState.result;
        const txt = `Monthly: ${formatMoney(r.costPerMonth, currencySymbol)} (${r.kwhPerMonth} kWh) · Yearly: ${formatMoney(r.costPerYear, currencySymbol)}`;
        onResultMeta({ statusText: txt, copyPayload: txt, exportData: { content: JSON.stringify(r, null, 2), ext: 'json', mime: 'application/json;charset=utf-8' } });
      }
    } else if (mode === 'fuel-cost' && fuelState) {
      if (fuelState.error) onResultMeta({ statusText: fuelState.error, copyPayload: '', exportData: null });
      else if (fuelState.result) {
        const r = fuelState.result;
        const txt = `Trip Cost: ${formatMoney(r.totalCost, currencySymbol)} · Fuel: ${r.litersNeeded} L (${r.gallonsUsNeeded} gal)`;
        onResultMeta({ statusText: txt, copyPayload: txt, exportData: { content: JSON.stringify(r, null, 2), ext: 'json', mime: 'application/json;charset=utf-8' } });
      }
    }
  }, [mode, splitState, unitPriceState, elecState, fuelState, currencySymbol, onResultMeta]);

  if (mode === 'split-bill') {
    const res = splitState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-split-subtotal" className="block font-mono-jk text-xs font-extrabold uppercase">Bill Subtotal ({currencySymbol})</label>
              <input id="m53-split-subtotal" type="number" min={0} step="0.01" value={splitSubtotal} onChange={(e) => setSplitSubtotal(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-split-people" className="block font-mono-jk text-xs font-extrabold uppercase">People</label>
              <input id="m53-split-people" type="number" min={1} max={200} value={splitPeople} onChange={(e) => setSplitPeople(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-split-tax" className="block font-mono-jk text-xs font-extrabold uppercase">Tax (%)</label>
              <input id="m53-split-tax" type="number" min={0} step="0.5" value={splitTaxPct} onChange={(e) => setSplitTaxPct(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-split-tip" className="block font-mono-jk text-xs font-extrabold uppercase">Tip (%)</label>
              <input id="m53-split-tip" type="number" min={0} step="1" value={splitTipPct} onChange={(e) => setSplitTipPct(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-split-round" className="block font-mono-jk text-xs font-extrabold uppercase">Rounding</label>
              <select id="m53-split-round" value={splitRounding} onChange={(e) => setSplitRounding(e.target.value as 'none' | 'up-dollar' | 'up-half')} className="jk-select w-full">
                <option value="none">Exact</option>
                <option value="up-half">Round up 0.50</option>
                <option value="up-dollar">Round up 1.00</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold">
            <span>Shared Service / Delivery Fee ({currencySymbol}):</span>
            <input type="number" min={0} step="0.5" value={splitFee} onChange={(e) => setSplitFee(e.target.value)} className="jk-input w-24 py-1 text-xs font-mono-jk font-bold" />
          </label>
          <ErrorAlert message={splitState?.error} />
        </div>

        {res && (
          <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Each Person Pays" value={formatMoney(res.perPersonTotal, currencySymbol)} sublabel={`Split across ${splitPeople} people`} accent="yellow" />
            <StatCard label="Grand Total" value={formatMoney(res.grandTotal, currencySymbol)} accent="mint" />
            <StatCard label="Per Person Base + Tax" value={formatMoney(res.perPersonBase + res.perPersonTax, currencySymbol)} sublabel={`Base ${formatMoney(res.perPersonBase, currencySymbol)} · Tax ${formatMoney(res.perPersonTax, currencySymbol)}`} />
            <StatCard label="Per Person Tip" value={formatMoney(res.perPersonTip, currencySymbol)} sublabel={`Total tip ${formatMoney(res.tipAmount, currencySymbol)}`} />
          </div>
        )}
      </div>
    );
  }

  if (mode === 'unit-price') {
    const res = unitPriceState?.result;
    const updateOption = (idx: number, patch: Partial<UnitPriceOptionInput>) => {
      setUnitOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, ...patch } : o)));
    };
    const addOption = () => {
      if (unitOptions.length >= 6) return;
      const baseFamilyUnit = unitOptions[0]?.unit ?? 'g';
      setUnitOptions((prev) => [
        ...prev,
        {
          id: `opt-${Date.now()}`,
          name: `Option ${String.fromCharCode(65 + prev.length)}`,
          price: 9.99,
          quantity: 500,
          unit: baseFamilyUnit
        }
      ]);
    };

    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono-jk text-xs font-extrabold uppercase">Compare Product Sizes</span>
            <button
              type="button"
              onClick={addOption}
              disabled={unitOptions.length >= 6}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold bg-[var(--accent-primary)] text-[#111111] jk-tactile-sm cursor-pointer disabled:opacity-40"
              style={{ borderRadius: 'var(--radius-sm)' }}
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Option</span>
            </button>
          </div>

          <div className="space-y-2">
            {unitOptions.map((opt, idx) => (
              <div key={opt.id} className="grid grid-cols-1 sm:grid-cols-[1.5fr_1fr_1fr_1fr_auto] gap-2 items-center p-2.5 bg-[var(--bg-subtle)]" style={{ border: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
                <input type="text" aria-label={`Option ${idx + 1} label`} value={opt.name} onChange={(e) => updateOption(idx, { name: e.target.value })} className="jk-input py-1.5 text-xs font-bold" />
                <input type="number" min={0} step="0.01" aria-label={`Option ${idx + 1} price`} value={opt.price} onChange={(e) => updateOption(idx, { price: Number(e.target.value) })} className="jk-input py-1.5 text-xs font-mono-jk font-bold" />
                <input type="number" min={0.01} step="0.1" aria-label={`Option ${idx + 1} quantity`} value={opt.quantity} onChange={(e) => updateOption(idx, { quantity: Number(e.target.value) })} className="jk-input py-1.5 text-xs font-mono-jk font-bold" />
                <select aria-label={`Option ${idx + 1} unit`} value={opt.unit} onChange={(e) => updateOption(idx, { unit: e.target.value })} className="jk-select py-1.5 text-xs">
                  {Object.values(UNIT_PRICE_UNITS).map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.label} ({u.family})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={unitOptions.length <= 2}
                  onClick={() => setUnitOptions((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${opt.name}`}
                  className="p-1.5 bg-[var(--surface)] jk-tactile-sm cursor-pointer disabled:opacity-35"
                  style={{ borderRadius: 'var(--radius-sm)' }}
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
          <ErrorAlert message={unitPriceState?.error} />
        </div>

        {res && (
          <div data-testid="m53-primary-output" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {res.options.map((opt) => (
              <div key={opt.id} className={`p-4 jk-surface space-y-1 ${opt.isBest ? 'bg-[var(--accent-success)] text-[#111111]' : ''}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-sm truncate">{opt.name}</span>
                  {opt.isBest && (
                    <span className="font-mono-jk text-[10px] font-extrabold uppercase px-2 py-0.5 bg-[var(--accent-primary)] text-[#111111] border border-[var(--line-strong)] rounded">
                      Best Value
                    </span>
                  )}
                </div>
                <div className="text-xl font-extrabold font-mono-jk">
                  {formatMoney(opt.pricePerDisplayUnit, currencySymbol, 2)}{' '}
                  <span className="text-xs font-bold">/ {opt.displayUnitLabel}</span>
                </div>
                <div className="font-mono-jk text-xs opacity-80">
                  {opt.isBest ? `Saves ${opt.savingsVsWorstPercent}% vs highest` : `+${opt.percentMoreThanBest}% costlier than best`}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'electricity-cost') {
    const res = elecState?.result;
    return (
      <div className="space-y-4">
        <div className="p-4 sm:p-5 jk-surface space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono-jk text-[11px] font-bold uppercase text-[var(--ink-muted)] me-1">Appliances:</span>
            {[
              { label: 'Space Heater (1500W · 6h)', w: 1500, h: 6 },
              { label: 'Gaming PC (450W · 5h)', w: 450, h: 5 },
              { label: 'AC Unit (1200W · 8h)', w: 1200, h: 8 },
              { label: 'EV Level 2 (7200W · 3h)', w: 7200, h: 3 },
              { label: 'LED Bulb (10W · 10h)', w: 10, h: 10 }
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setWatts(String(p.w));
                  setHoursDay(String(p.h));
                }}
                className="px-2.5 py-1 text-xs font-mono-jk font-bold bg-[var(--bg-subtle)] jk-tactile-sm cursor-pointer"
                style={{ borderRadius: 'var(--radius-sm)' }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="m53-elec-watts" className="block font-mono-jk text-xs font-extrabold uppercase">Power (Watts)</label>
              <input id="m53-elec-watts" type="number" min={1} value={watts} onChange={(e) => setWatts(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-elec-hours" className="block font-mono-jk text-xs font-extrabold uppercase">Hours / Day</label>
              <input id="m53-elec-hours" type="number" min={0.1} max={24} step="0.5" value={hoursDay} onChange={(e) => setHoursDay(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-elec-days" className="block font-mono-jk text-xs font-extrabold uppercase">Days / Month</label>
              <input id="m53-elec-days" type="number" min={1} max={31} value={daysMonth} onChange={(e) => setDaysMonth(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="m53-elec-rate" className="block font-mono-jk text-xs font-extrabold uppercase">Tariff ({currencySymbol} / kWh)</label>
              <input id="m53-elec-rate" type="number" min={0} step="0.01" value={rateKwh} onChange={(e) => setRateKwh(e.target.value)} className="jk-input font-mono-jk font-bold" />
            </div>
          </div>
          <ErrorAlert message={elecState?.error} />
        </div>

        {res && (
          <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Monthly Cost" value={formatMoney(res.costPerMonth, currencySymbol)} sublabel={`${res.kwhPerMonth} kWh / month`} accent="yellow" />
            <StatCard label="Yearly Cost" value={formatMoney(res.costPerYear, currencySymbol)} sublabel={`${res.kwhPerYear} kWh / year`} accent="mint" />
            <StatCard label="Daily Cost" value={formatMoney(res.costPerDay, currencySymbol)} sublabel={`${res.kwhPerDay} kWh / day`} />
            <StatCard label="Hourly & CO₂ Est." value={formatMoney(res.costPerHour, currencySymbol)} sublabel={`~${res.estimatedCo2KgPerYear} kg CO₂/yr`} />
          </div>
        )}
      </div>
    );
  }

  const res = fuelState?.result;
  return (
    <div className="space-y-4">
      <div className="p-4 sm:p-5 jk-surface space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="m53-fuel-dist" className="block font-mono-jk text-xs font-extrabold uppercase">Trip Distance</label>
            <div className="flex gap-2">
              <input id="m53-fuel-dist" type="number" min={0.1} value={fuelDist} onChange={(e) => setFuelDist(e.target.value)} className="jk-input font-mono-jk font-bold" />
              <select aria-label="Distance unit" value={fuelDistUnit} onChange={(e) => setFuelDistUnit(e.target.value as DistanceUnit)} className="jk-select">
                <option value="km">km</option>
                <option value="mi">miles</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="m53-fuel-eff" className="block font-mono-jk text-xs font-extrabold uppercase">Fuel Efficiency</label>
            <div className="flex gap-2">
              <input id="m53-fuel-eff" type="number" min={0.1} step="0.1" value={fuelEff} onChange={(e) => setFuelEff(e.target.value)} className="jk-input font-mono-jk font-bold" />
              <select aria-label="Efficiency unit" value={fuelEffUnit} onChange={(e) => setFuelEffUnit(e.target.value as EfficiencyUnit)} className="jk-select">
                <option value="l_per_100km">L/100km</option>
                <option value="km_per_l">km/L</option>
                <option value="mpg_us">MPG (US)</option>
                <option value="mpg_uk">MPG (UK)</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="m53-fuel-price" className="block font-mono-jk text-xs font-extrabold uppercase">Fuel Price ({currencySymbol})</label>
            <div className="flex gap-2">
              <input id="m53-fuel-price" type="number" min={0} step="0.01" value={fuelPrice} onChange={(e) => setFuelPrice(e.target.value)} className="jk-input font-mono-jk font-bold" />
              <select aria-label="Fuel price unit" value={fuelPriceUnit} onChange={(e) => setFuelPriceUnit(e.target.value as FuelPriceUnit)} className="jk-select">
                <option value="per_liter">/ Liter</option>
                <option value="per_gallon_us">/ Gallon (US)</option>
              </select>
            </div>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
          <input type="checkbox" checked={fuelRoundTrip} onChange={(e) => setFuelRoundTrip(e.target.checked)} />
          <span>Round-trip (2× distance)</span>
        </label>
        <ErrorAlert message={fuelState?.error} />
      </div>

      {res && (
        <div data-testid="m53-primary-output" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatCard label="Total Trip Fuel Cost" value={formatMoney(res.totalCost, currencySymbol)} sublabel={`${res.totalDistanceKm} km (${res.totalDistanceMiles} mi)`} accent="yellow" />
          <StatCard label="Fuel Needed" value={`${res.litersNeeded} L`} sublabel={`${res.gallonsUsNeeded} US gallons`} accent="mint" />
          <StatCard label="Cost per km" value={formatMoney(res.costPerKm, currencySymbol, 3)} />
          <StatCard label="Cost per mile" value={formatMoney(res.costPerMile, currencySymbol, 3)} />
        </div>
      )}
    </div>
  );
}
