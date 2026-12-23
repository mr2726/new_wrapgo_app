export const nextVisitMinute = (now = new Date()) => {
    const next = new Date(now);
    next.setSeconds(0, 0);
    next.setMinutes(next.getMinutes() + 1);
    return next;
};

export const isFutureVisit = (value, now = new Date()) =>
    value instanceof Date && Number.isFinite(value.getTime()) && value.getTime() > now.getTime();

export const mergeVisitDate = (time, date) => {
    const result = new Date(time);
    result.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
    result.setSeconds(0, 0);
    return result;
};

export const mergeVisitTime = (date, time) => {
    const result = new Date(date);
    result.setHours(time.getHours(), time.getMinutes(), 0, 0);
    return result;
};
