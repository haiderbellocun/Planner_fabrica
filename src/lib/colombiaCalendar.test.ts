import { describe, expect, it } from 'vitest';
import {
  addBusinessDays,
  businessDaysInMonth,
  businessDaysInWeek,
  easterSunday,
  formatISODate,
  holidayOn,
  holidaysForYear,
  holidaysInWeek,
} from '../../server/src/utils/colombiaCalendar';

describe('festivos de Colombia', () => {
  it('calcula el domingo de Pascua', () => {
    expect(formatISODate(easterSunday(2024))).toBe('2024-03-31');
    expect(formatISODate(easterSunday(2025))).toBe('2025-04-20');
    expect(formatISODate(easterSunday(2026))).toBe('2026-04-05');
  });

  it('tiene los 18 festivos y los traslada al lunes cuando corresponde', () => {
    const dates = holidaysForYear(2026).map((h) => h.date);
    expect(dates).toHaveLength(18);
    expect(dates).toEqual(expect.arrayContaining([
      '2026-01-01',
      '2026-01-12',
      '2026-04-02',
      '2026-04-03',
      '2026-05-01',
      '2026-05-18',
      '2026-07-20',
      '2026-08-07',
      '2026-11-02',
      '2026-11-16',
      '2026-12-08',
      '2026-12-25',
    ]));
    expect(holidayOn('2026-11-02')?.name).toBe('Todos los Santos');
    expect(holidayOn('2026-11-16')?.name).toBe('Independencia de Cartagena');
    expect(holidayOn('2026-11-03')).toBeNull();
  });

  it('noviembre de 2026 tiene 19 días hábiles', () => {
    expect(businessDaysInMonth(2026, 11)).toBe(19);
  });

  it('resta el festivo de la semana laboral', () => {
    expect(businessDaysInWeek('2026-11-02')).toBe(4);
    expect(holidaysInWeek('2026-11-02').map((h) => h.name)).toEqual(['Todos los Santos']);
    expect(businessDaysInWeek('2026-11-09')).toBe(5);
    expect(businessDaysInWeek('2026-11-16')).toBe(4);
  });

  it('el día hábil siguiente al viernes 30 de octubre de 2026 es el martes 3 de noviembre', () => {
    const next = addBusinessDays(new Date('2026-10-30T15:00:00Z'), 1);
    expect(formatISODate(next)).toBe('2026-11-03');
  });
});
