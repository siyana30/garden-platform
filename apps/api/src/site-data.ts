// Turns daily weather records into a short climate summary for the site step.
// Pure functions only, so they can be checked without a server or a database.

export interface DailyRecords {
  time: string[];
  temperature_2m_min: (number | null)[];
  temperature_2m_mean: (number | null)[];
  precipitation_sum: (number | null)[];
}

export interface ClimateSummary {
  fromYear: number;
  toYear: number;
  yearsCounted: number;
  meanAnnualTemperatureC: number | null;
  averageColdestNightC: number | null;
  averageAnnualPrecipitationMm: number | null;
  usdaZoneEstimate: string | null;
}

// A year counts only if most of its days have data, so partial years do not skew the averages.
const MIN_DAYS_PER_YEAR = 300;

const round1 = (value: number) => Math.round(value * 10) / 10;
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);

export function usdaZoneFromMinC(minC: number): string {
  const minF = (minC * 9) / 5 + 32;
  // Each zone is 10 °F wide and split into a and b halves of 5 °F. The scale starts at -60 °F (zone 1a).
  const half = Math.max(0, Math.floor((minF + 60) / 5));
  const zone = Math.min(13, Math.floor(half / 2) + 1);
  const letter = half % 2 === 0 ? "a" : "b";
  return `${zone}${letter}`;
}

export function summarizeClimate(daily: DailyRecords): ClimateSummary {
  const byYear = new Map<number, { mins: number[]; means: number[]; precip: number[]; days: number }>();

  daily.time.forEach((date, i) => {
    const year = Number(date.slice(0, 4));
    const entry = byYear.get(year) ?? { mins: [], means: [], precip: [], days: 0 };
    entry.days += 1;
    const min = daily.temperature_2m_min[i];
    const avg = daily.temperature_2m_mean[i];
    const rain = daily.precipitation_sum[i];
    if (typeof min === "number") entry.mins.push(min);
    if (typeof avg === "number") entry.means.push(avg);
    if (typeof rain === "number") entry.precip.push(rain);
    byYear.set(year, entry);
  });

  const complete = [...byYear.entries()].filter(([, e]) => e.days >= MIN_DAYS_PER_YEAR && e.mins.length > 0);
  const years = complete.map(([year]) => year).sort((a, b) => a - b);

  const annualMeans = complete.map(([, e]) => mean(e.means)).filter((v): v is number => v !== null);
  const coldestNights = complete.map(([, e]) => Math.min(...e.mins));
  const annualRain = complete.map(([, e]) => e.precip.reduce((a, b) => a + b, 0)).filter((_, i) => complete[i][1].precip.length > 0);

  const meanMin = mean(coldestNights);

  return {
    fromYear: years[0] ?? 0,
    toYear: years[years.length - 1] ?? 0,
    yearsCounted: complete.length,
    meanAnnualTemperatureC: annualMeans.length ? round1(mean(annualMeans)!) : null,
    averageColdestNightC: meanMin === null ? null : round1(meanMin),
    averageAnnualPrecipitationMm: annualRain.length ? Math.round(mean(annualRain)!) : null,
    usdaZoneEstimate: meanMin === null ? null : usdaZoneFromMinC(meanMin),
  };
}
