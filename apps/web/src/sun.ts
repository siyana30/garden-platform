// Where the sun is, for a place and a moment. Standard solar-position approximations, accurate to about a degree.

const RAD = Math.PI / 180;

export interface SunPosition {
  altitude: number; // degrees above the horizon; negative means below it
  azimuth: number; // degrees clockwise from north
}

// The clock's offset from UTC in hours on this date in Sofia: +2 in winter, +3 in summer.
export function sofiaUtcOffset(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  const noon = new Date(Date.UTC(year, month - 1, day, 12));
  const zone = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Sofia", timeZoneName: "shortOffset" })
    .formatToParts(noon)
    .find((part) => part.type === "timeZoneName")?.value;
  const match = zone ? /GMT([+-]\d+)/.exec(zone) : null;
  return match ? Number(match[1]) : 2;
}

// The sun's position at a place, on a date (YYYY-MM-DD), at a clock hour in Sofia time (0 to 24).
export function sunPosition(latitude: number, longitude: number, date: string, hour: number): SunPosition {
  const [year, month, day] = date.split("-").map(Number);
  const dayOfYear = (Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / 86400000 + 1;

  // Equation of time (minutes) and solar declination (radians).
  const b = ((360 / 365) * (dayOfYear - 81) * Math.PI) / 180;
  const equationOfTime = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  const declination = 23.45 * RAD * Math.sin(((360 / 365) * (284 + dayOfYear) * Math.PI) / 180);

  // Solar time from clock time: remove the zone offset, add the longitude correction and the equation of time.
  const solarHour = hour - sofiaUtcOffset(date) + longitude / 15 + equationOfTime / 60;
  const hourAngle = 15 * RAD * (solarHour - 12);
  const lat = latitude * RAD;

  const sinAltitude =
    Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle);
  const altitude = Math.asin(Math.max(-1, Math.min(1, sinAltitude)));

  // The usual formula measures from south, towards the west. Turn it into degrees clockwise from north.
  const fromSouth = Math.atan2(
    Math.sin(hourAngle),
    Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat),
  );
  const azimuth = ((fromSouth / RAD + 180) % 360 + 360) % 360;

  return { altitude: altitude / RAD, azimuth };
}
