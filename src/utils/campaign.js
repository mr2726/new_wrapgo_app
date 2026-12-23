export const contractEnd = (startValue, duration) => {
  if (!startValue) return null;
  const start = new Date(startValue);
  const match = String(duration || '').trim().toLowerCase().match(/^(\d+)\s*([dwmy])$/);
  if (Number.isNaN(start.getTime()) || !match) return null;

  const amount = Number(match[1]);
  if (amount <= 0) return null;

  const end = new Date(start);
  if (match[2] === 'd') end.setUTCDate(end.getUTCDate() + amount);
  if (match[2] === 'w') end.setUTCDate(end.getUTCDate() + amount * 7);
  if (match[2] === 'm') end.setUTCMonth(end.getUTCMonth() + amount);
  if (match[2] === 'y') end.setUTCFullYear(end.getUTCFullYear() + amount);
  return end;
};

export const isDriverWrapped = (vehicle) => vehicle?.wraped === true || vehicle?.wraped === 'true' || vehicle?.wraped === 1;

const sameContract = (first, second) => first != null && second != null && String(first) === String(second);

export const contractStart = (driver, contractId, signedContract, vehicle) => {
  const currentContract = sameContract(driver?.active_contract_id, contractId);
  if (currentContract && vehicle && !isDriverWrapped(vehicle)) return null;

  const ownStart = signedContract?.wraped_at;
  const globalStart = (currentContract || (driver?.active_contract_id == null && String(signedContract?.status || '').toLowerCase() === 'active'))
    && isDriverWrapped(vehicle) ? vehicle?.wraped_at : null;
  const value = ownStart || globalStart;
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

import {t} from '../i18n/translate';

export const contractDuration = (duration) => {
  const match = String(duration || '').trim().toLowerCase().match(/^(\d+)\s*([dwmy])$/);
  if (!match || Number(match[1]) <= 0) return '-';
  const amount = Number(match[1]);
  const labels = {d: 'day', w: 'week', m: 'month', y: 'year'};
  const unit = labels[match[2]];
  return amount === 1 ? t(`1 ${unit}`, {amount}) : t(`{amount} ${unit}s`, {amount});
};

export const contractPeriod = (duration, driver, contractId, signedContract, vehicle) => {
  const start = contractStart(driver, contractId, signedContract, vehicle);
  return {start, end: contractEnd(start, duration)};
};
