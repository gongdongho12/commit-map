export interface VisitDateGroup<T> {
  date: string;
  locations: T[];
}

const FIRST_DAY = /^\s*(\d{1,2}\/\d{1,2})/;

// "1/1–1/3", "5/4·5/7", "5/5 오전"처럼 기간·조합·시간대가 붙은 표기는 첫 날짜의 묶음에 넣는다.
export const getVisitDateKey = (visitDate: string | undefined, fallback: string) => {
  if (!visitDate) return fallback;
  return visitDate.match(FIRST_DAY)?.[1] ?? visitDate;
};

// 묶음 머리말과 다른 표기(숙박 기간 등)는 카드에 따로 보여 준다.
export const getVisitDateDetail = (visitDate: string | undefined, fallback: string) => {
  if (!visitDate) return undefined;
  return visitDate.trim() === getVisitDateKey(visitDate, fallback) ? undefined : visitDate.trim();
};

// 여행 시작일 이후의 날짜로 환산한다. 12/31 출발 뒤의 1/1은 다음 해로 본다.
const toTripTime = (key: string, tripStart: Date) => {
  const match = key.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (!match) return undefined;
  const year = tripStart.getUTCFullYear();
  const time = Date.UTC(year, Number(match[1]) - 1, Number(match[2]));
  const weekBeforeStart = tripStart.getTime() - 7 * 24 * 60 * 60 * 1000;
  return time < weekBeforeStart ? Date.UTC(year + 1, Number(match[1]) - 1, Number(match[2])) : time;
};

export const groupByVisitDate = <T extends { visitDate?: string }>(
  locations: T[],
  fallback: string,
  tripStart?: Date,
): VisitDateGroup<T>[] => {
  const groups = new Map<string, T[]>();
  for (const location of locations) {
    const key = getVisitDateKey(location.visitDate, fallback);
    const group = groups.get(key);
    if (group) group.push(location);
    else groups.set(key, [location]);
  }
  const result = [...groups].map(([date, grouped]) => ({ date, locations: grouped }));
  if (!tripStart) return result;
  // 날짜로 읽히는 묶음만 날짜순으로 놓고, 나머지는 원래 순서대로 뒤에 둔다.
  return result
    .map((group, index) => ({ group, index, time: toTripTime(group.date, tripStart) }))
    .sort((a, b) => {
      if (a.time === undefined || b.time === undefined) {
        return a.time === b.time ? a.index - b.index : a.time === undefined ? 1 : -1;
      }
      return a.time - b.time || a.index - b.index;
    })
    .map(({ group }) => group);
};
