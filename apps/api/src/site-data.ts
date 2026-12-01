// Turns daily weather records into a short climate summary for the site step.
// Pure functions only, so they can be checked without a server or a database.

export interface DailyRecords {
  time: string[];
  temperature_2m_min: (number | null)[];
  temperature_2m_mean: (number | null)[];
  temperature_2m_max?: (number | null)[];
  precipitation_sum: (number | null)[];
  sunshine_duration?: (number | null)[]; // seconds per day
  et0_fao_evapotranspiration?: (number | null)[]; // mm per day: water plants lose to the air
}

export interface ClimateSummary {
  fromYear: number;
  toYear: number;
  yearsCounted: number;
  meanAnnualTemperatureC: number | null;
  averageColdestNightC: number | null;
  averageAnnualPrecipitationMm: number | null;
  usdaZoneEstimate: string | null;
  averageHotDaysPerYear: number | null; // days above 30 °C
  typicalLastSpringFrost: string | null; // median across years, e.g. "14 Apr"
  typicalFirstAutumnFrost: string | null;
  averageFrostFreeDays: number | null;
  averageLongestDrySpellDays: number | null; // runs of days under 1 mm of rain
  longestDrySpellDays: number | null; // the record in the period
  longestDrySpellYear: number | null;
  averageSummerRainMm: number | null; // June to August
  summerRainSharePct: number | null; // summer's share of the yearly rain
  averageSummerEvaporationMm: number | null; // plant water loss, June to August
  averageSummerWaterDeficitMm: number | null; // evaporation not covered by rain
  averageSunshineHoursPerYear: number | null;
  highestTemperatureC: number | null; // the hottest day in the years counted
  highestTemperatureDate: string | null; // e.g. "12 Jul 2021"
}

// A year counts only if most of its days have data, so partial years do not skew the averages.
const MIN_DAYS_PER_YEAR = 300;
const DRY_DAY_MM = 1;
const HOT_DAY_C = 30;
const FROST_C = 0;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const round1 = (value: number) => Math.round(value * 10) / 10;
// "2021-07-12" becomes "12 Jul 2021".
const formatDate = (iso: string) => {
  const [year, month, day] = iso.split("-");
  return `${Number(day)} ${MONTHS[Number(month) - 1]} ${year}`;
};
const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : null);
const numbers = (values: (number | null)[]) => values.filter((v): v is number => typeof v === "number");

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Day of the year (1 to 366) for a "YYYY-MM-DD" date.
function dayOfYear(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}

// A day of the year as "14 Apr", using a non-leap year for the labels.
function dayLabel(doy: number): string {
  const d = new Date(Date.UTC(2001, 0, Math.round(doy)));
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

export function usdaZoneFromMinC(minC: number): string {
  const minF = (minC * 9) / 5 + 32;
  // Each zone is 10 °F wide and split into a and b halves of 5 °F. The scale starts at -60 °F (zone 1a).
  const half = Math.max(0, Math.floor((minF + 60) / 5));
  const zone = Math.min(13, Math.floor(half / 2) + 1);
  const letter = half % 2 === 0 ? "a" : "b";
  return `${zone}${letter}`;
}

interface Day {
  date: string;
  doy: number;
  month: number; // 1 to 12
  min: number | null;
  max: number | null;
  mean: number | null;
  precip: number | null;
  sun: number | null;
  et0: number | null;
}

// Longest run of consecutive days under the dry-day threshold. A missing day breaks a run.
function longestDryRun(days: Day[]): number {
  let longest = 0;
  let run = 0;
  for (const day of days) {
    if (day.precip !== null && day.precip < DRY_DAY_MM) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }
  return longest;
}

export function summarizeClimate(daily: DailyRecords): ClimateSummary {
  const byYear = new Map<number, Day[]>();
  daily.time.forEach((date, i) => {
    const year = Number(date.slice(0, 4));
    const day: Day = {
      date,
      doy: dayOfYear(date),
      month: Number(date.slice(5, 7)),
      min: daily.temperature_2m_min[i] ?? null,
      max: daily.temperature_2m_max?.[i] ?? null,
      mean: daily.temperature_2m_mean[i] ?? null,
      precip: daily.precipitation_sum[i] ?? null,
      sun: daily.sunshine_duration?.[i] ?? null,
      et0: daily.et0_fao_evapotranspiration?.[i] ?? null,
    };
    byYear.set(year, [...(byYear.get(year) ?? []), day]);
  });

  const complete = [...byYear.entries()]
    .filter(([, days]) => days.length >= MIN_DAYS_PER_YEAR && days.some((d) => d.min !== null))
    .sort(([a], [b]) => a - b);

  // Per-year figures. Each is null when the year lacks the data for it.
  const perYear = complete.map(([year, days]) => {
    const mins = numbers(days.map((d) => d.min));
    const maxs = numbers(days.map((d) => d.max));
    const precips = numbers(days.map((d) => d.precip));
    const summer = days.filter((d) => d.month >= 6 && d.month <= 8);
    const summerRain = numbers(summer.map((d) => d.precip));
    const summerEt0 = numbers(summer.map((d) => d.et0));
    const sun = numbers(days.map((d) => d.sun));

    // Last frost in spring (Jan to mid-July) and first frost in autumn (August to December).
    const springFrosts = days.filter((d) => d.doy <= 196 && d.min !== null && d.min <= FROST_C);
    const autumnFrosts = days.filter((d) => d.doy >= 213 && d.min !== null && d.min <= FROST_C);
    const lastFrost = springFrosts.length ? springFrosts[springFrosts.length - 1].doy : null;
    const firstFrost = autumnFrosts.length ? autumnFrosts[0].doy : null;

    return {
      year,
      annualMean: mean(numbers(days.map((d) => d.mean))),
      coldestNight: mins.length ? Math.min(...mins) : null,
      annualRain: precips.length ? precips.reduce((a, b) => a + b, 0) : null,
      hotDays: maxs.length ? maxs.filter((t) => t > HOT_DAY_C).length : null,
      lastFrost,
      firstFrost,
      frostFree: lastFrost !== null && firstFrost !== null ? firstFrost - lastFrost : null,
      longestDry: precips.length ? longestDryRun(days) : null,
      summerRain: summerRain.length ? summerRain.reduce((a, b) => a + b, 0) : null,
      summerEt0: summerEt0.length ? summerEt0.reduce((a, b) => a + b, 0) : null,
      sunHours: sun.length ? sun.reduce((a, b) => a + b, 0) / 3600 : null,
    };
  });

  const pick = <K extends keyof (typeof perYear)[number]>(key: K) =>
    perYear.map((y) => y[key]).filter((v): v is NonNullable<(typeof perYear)[number][K]> => v !== null && v !== undefined);

  const annualMeans = pick("annualMean") as number[];
  const coldest = pick("coldestNight") as number[];
  const annualRain = pick("annualRain") as number[];
  const meanMin = mean(coldest);
  const meanRain = mean(annualRain);
  const summerRain = mean(pick("summerRain") as number[]);

  // The record dry spell, and the year it happened.
  const dryYears = perYear.filter((y) => y.longestDry !== null);
  const record = dryYears.reduce<{ days: number; year: number } | null>(
    (best, y) => (best === null || y.longestDry! > best.days ? { days: y.longestDry!, year: y.year } : best),
    null,
  );

  // Water deficit per year: plant water loss in summer that rain did not cover.
  const deficits = perYear
    .filter((y) => y.summerEt0 !== null && y.summerRain !== null)
    .map((y) => Math.max(0, y.summerEt0! - y.summerRain!));

  const lastFrosts = pick("lastFrost") as number[];
  const firstFrosts = pick("firstFrost") as number[];
  const frostFree = pick("frostFree") as number[];
  const hotDays = pick("hotDays") as number[];
  const sunHours = pick("sunHours") as number[];
  const summerEvap = mean(pick("summerEt0") as number[]);
  const summerRainShare = summerRain !== null && meanRain ? (summerRain / meanRain) * 100 : null;

  // The single hottest day across the complete years.
  let hottest: { max: number; date: string } | null = null;
  for (const [, days] of complete) {
    for (const day of days) {
      if (day.max !== null && (hottest === null || day.max > hottest.max)) hottest = { max: day.max, date: day.date };
    }
  }

  const lastFrostMedian = median(lastFrosts);
  const firstFrostMedian = median(firstFrosts);

  return {
    fromYear: complete[0]?.[0] ?? 0,
    toYear: complete[complete.length - 1]?.[0] ?? 0,
    yearsCounted: complete.length,
    meanAnnualTemperatureC: annualMeans.length ? round1(mean(annualMeans)!) : null,
    averageColdestNightC: meanMin === null ? null : round1(meanMin),
    averageAnnualPrecipitationMm: meanRain === null ? null : Math.round(meanRain),
    usdaZoneEstimate: meanMin === null ? null : usdaZoneFromMinC(meanMin),
    averageHotDaysPerYear: hotDays.length ? round1(mean(hotDays)!) : null,
    typicalLastSpringFrost: lastFrostMedian === null ? null : dayLabel(lastFrostMedian),
    typicalFirstAutumnFrost: firstFrostMedian === null ? null : dayLabel(firstFrostMedian),
    averageFrostFreeDays: frostFree.length ? Math.round(mean(frostFree)!) : null,
    averageLongestDrySpellDays: dryYears.length ? Math.round(mean(dryYears.map((y) => y.longestDry!))!) : null,
    longestDrySpellDays: record?.days ?? null,
    longestDrySpellYear: record?.year ?? null,
    averageSummerRainMm: summerRain === null ? null : Math.round(summerRain),
    summerRainSharePct: summerRainShare === null ? null : Math.round(summerRainShare),
    averageSummerEvaporationMm: summerEvap === null ? null : Math.round(summerEvap),
    averageSummerWaterDeficitMm: deficits.length ? Math.round(mean(deficits)!) : null,
    averageSunshineHoursPerYear: sunHours.length ? Math.round(mean(sunHours)!) : null,
    highestTemperatureC: hottest ? round1(hottest.max) : null,
    highestTemperatureDate: hottest ? formatDate(hottest.date) : null,
  };
}
