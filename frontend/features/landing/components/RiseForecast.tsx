"use client";

import { type ChangeEvent, useEffect, useState } from "react";
import { RATIOS, type Ratio, TEMPERATURE, forecast, forecastSentence, peakSentence, riseAt, temperatureText } from "../forecast";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { Jar } from "./Jar";
import { LeavenlyMark } from "./LeavenlyMark";
import { RiseCurve } from "./RiseCurve";

const FIRST_RISE_MS = 2_400;

/**
 * The hero's forecast: a jar and a rise curve for a kitchen temperature and a feeding ratio the visitor picks. On
 * load the starter rises once from its band to the peak and the phone notification arrives; after that, a change
 * moves the jar straight to the new peak. A visitor who asks for less motion sees the peak at once.
 */
export function RiseForecast() {
  const reduced = useReducedMotion();
  const [temperature, setTemperature] = useState<number>(TEMPERATURE.initial);
  const [ratio, setRatio] = useState<Ratio>("1:1:1");
  const [progress, setProgress] = useState(0);
  const [rising, setRising] = useState(true);

  useEffect(() => {
    if (reduced || !rising) return;
    let frame = 0;
    let start: number | undefined;
    const step = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / FIRST_RISE_MS);
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(step);
      else setRising(false);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [reduced, rising]);

  // A change during the first rise ends it: the visitor wants to see their own forecast.
  function settle() {
    setRising(false);
    setProgress(1);
  }

  function changeTemperature(event: ChangeEvent<HTMLInputElement>) {
    setTemperature(Number(event.target.value));
    settle();
  }

  function changeRatio(event: ChangeEvent<HTMLInputElement>) {
    setRatio(event.target.value as Ratio);
    settle();
  }

  const shown = reduced ? 1 : progress;
  const peaked = shown >= 1;
  const { peakHours, peakRise } = forecast(temperature, ratio);

  return (
    <div className="relative">
      <div className="rounded-[28px] bg-lv-glass px-5 pt-[4.75rem] pb-5 sm:px-7 sm:pb-7 lg:pt-7">
        <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.6fr)] items-end gap-4 sm:gap-6">
          <Jar rise={riseAt(shown, peakRise)} peaked={peaked} glide={!rising} />
          <RiseCurve peakHours={peakHours} peakRise={peakRise} progress={shown} />
        </div>

        <div className="mt-6 grid gap-5">
          <div>
            <div className="flex items-baseline justify-between gap-4">
              <label htmlFor="kitchen-temperature" className="font-semibold">
                Kitchen temperature
              </label>
              <span className="tabular-nums">{temperatureText(temperature)}</span>
            </div>
            <input
              id="kitchen-temperature"
              type="range"
              min={TEMPERATURE.min}
              max={TEMPERATURE.max}
              step={1}
              value={temperature}
              aria-valuetext={temperatureText(temperature)}
              onChange={changeTemperature}
              className="mt-2 w-full accent-lv-linen"
            />
          </div>

          <fieldset>
            <legend className="font-semibold">
              Feeding ratio <span className="font-normal text-lv-rye/75">(starter : flour : water)</span>
            </legend>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-full bg-white/60 p-1">
              {RATIOS.map((option) => (
                <label
                  key={option}
                  className="cursor-pointer rounded-full py-1.5 text-center tabular-nums has-checked:bg-lv-rye has-checked:text-lv-flour has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-lv-linen"
                >
                  <input
                    type="radio"
                    name="feeding-ratio"
                    value={option}
                    checked={ratio === option}
                    onChange={changeRatio}
                    className="sr-only"
                  />
                  {option}
                </label>
              ))}
            </div>
          </fieldset>

          <output role="status" aria-live="polite" htmlFor="kitchen-temperature" className="block text-pretty">
            {forecastSentence(temperature, ratio)}
          </output>
        </div>
      </div>

      {peaked && (
        <div className="absolute -top-5 right-3 w-[min(17rem,80%)] rounded-2xl bg-white p-3 shadow-[0_12px_30px_rgba(59,42,30,0.18)] motion-safe:animate-[lv-arrive_420ms_ease-out] sm:-right-5">
          <div className="flex items-center gap-2 text-xs text-lv-rye/75">
            <LeavenlyMark className="size-5" />
            <span className="font-semibold text-lv-rye">Leavenly</span>
            <span className="ml-auto">now</span>
          </div>
          <p className="mt-1.5 text-sm leading-snug">{peakSentence(temperature, ratio)}</p>
        </div>
      )}
    </div>
  );
}
