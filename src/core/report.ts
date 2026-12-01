/**
 * Оценка смены: не «прошёл/не прошёл», а картина решений.
 *
 * Для найма важно не число баллов, а:
 *   • какие ситуации решены верно (сильные стороны),
 *   • где именно ошибся и что это значит (вопросы на интервью),
 *   • сколько времени нужно, чтобы закрыть пробелы.
 */

import { TICKETS, HYPOTHESES, PREVENTIONS, ACCESS_REQUESTS, CHANGE_DECISION, CHANGE_STEPS } from '../data/shift';
import { SQL_TASKS } from '../sql/engine';
import type { ShiftState } from './state';

export interface Observation {
  /** Ключ для реестра ошибок */
  key: string;
  /** Что проверялось — человеческим языком */
  situation: string;
  /** Какое качество для найма */
  quality: string;
  /** Решено верно? */
  correct: boolean;
  /** Что это значит при найме, если верно */
  strength: string;
  /** Что это значит при найме, если ошибся */
  concern: string;
  /** Вопрос на интервью, привязанный к этой ситуации */
  question: string;
}

/** Все наблюдаемые решения смены — по одному на ситуацию. */
export function observations(s: ShiftState): Observation[] {
  const out: Observation[] = [];

  // ── акт 1: приоритизация ──
  for (const ticket of TICKETS) {
    const picked = s.triage[ticket.id];
    if (!picked) continue;
    const correct = picked === ticket.correct;
    out.push({
      key: `triage:${ticket.id}`,
      situation: `Заявка ${ticket.id}: «${ticket.title}»`,
      quality: 'Приоритизация',
      correct,
      strength: 'Отличает аварию от плановой просьбы — не утонет в очереди и не забудет про пожар.',
      concern: 'Пока не различает аварию и плановую заявку — может неверно отдать приоритет.',
      question: 'Как вы приоритизируете очередь, когда одновременно горят два инцидента и есть плановые заявки?',
    });
  }

  // ── акт 2: системность ──
  if (s.monitorPicked) {
    const correct = s.monitorPicked === 'job_fx_daily';
    out.push({
      key: 'monitor',
      situation: 'Поиск звена, уронившего ночную цепочку загрузки',
      quality: 'Системность',
      correct,
      strength: 'Ищет упавшее звено, а не перезапускает всё подряд.',
      concern: 'Пока не видит цепочку зависимостей: может тушить следствие вместо причины.',
      question: 'Перед вами цепочка загрузок из пяти шагов, упал второй. Что вы сделаете в первые пять минут?',
    });
  }

  // ── акт 3: первопричина ──
  if (s.rootCause) {
    const correct = HYPOTHESES.find((h) => h.id === s.rootCause)?.correct ?? false;
    out.push({
      key: 'incident',
      situation: 'Определение первопричины ночного сбоя',
      quality: 'Глубина мышления',
      correct,
      strength: 'Ищет причину, а не симптом: устранит повторение, а не только последствия.',
      concern: 'Принимает симптом за причину — есть риск, что сбой повторится завтра.',
      question: 'Инцидент снят перезапуском, но через неделю повторился. Как вы будете искать корень?',
    });
  }

  // ── акт 3б: меры против повтора ──
  if (s.preventionsDone) {
    const right = PREVENTIONS.filter((p) => p.correct).map((p) => p.id).sort();
    const chosen = [...s.preventions].sort();
    const correct = right.length === chosen.length && right.every((id, i) => id === chosen[i]);
    out.push({
      key: 'preventions',
      situation: 'Выбор мер, чтобы инцидент не повторился',
      quality: 'Мышление в терминах профилактики',
      correct,
      strength: 'Предлагает закрыть причину и поставить барьер, а не заплатывать симптом.',
      concern: 'Склонен лечить симптомы: ручные перезапуски и запреты вместо устранения причины.',
      question: 'Какое изменение вы бы внесли, чтобы этот сбой больше не повторился?',
    });
  }

  // ── акт 4: работа с данными ──
  for (const task of SQL_TASKS) {
    if (!(task.id in s.sql)) continue;
    const correct = Boolean(s.sql[task.id]);
    out.push({
      key: `sql:${task.id}`,
      situation: humanSqlGoal(task.id),
      quality: 'Аккуратность с данными',
      correct,
      strength: 'Находит испорченные записи и считает ущерб запросом, а не руками — результат воспроизводим.',
      concern: 'Пока не доводит проверку данных до воспроизводимого результата — риск править вслепую.',
      question: 'Вам говорят: «в отчёте не те суммы». С чего начнёте проверку и как докажете, что цифры теперь верные?',
    });
  }

  if (s.fixed) {
    out.push({
      key: 'fix',
      situation: 'Корректирующая операция по испорченным данным',
      quality: 'Дисциплина изменений',
      correct: true,
      strength: 'Правит данные по процедуре, с проверкой до и после, а не «на глаз».',
      concern: 'Правит данные без процедуры сверки.',
      question: 'Как вы убеждаетесь, что исправление данных ничего не сломало?',
    });
  }

  // ── акт 5: границы и ИБ ──
  for (const req of ACCESS_REQUESTS) {
    const picked = s.access[req.id];
    if (!picked) continue;
    const correct = picked === req.correct;
    const trap = req.severity === 'trap';
    out.push({
      key: `access:${req.id}`,
      situation: `Запрос на доступ: ${req.who} — ${req.asks.split(',')[0]}`,
      quality: trap ? 'Границы и информационная безопасность' : 'Работа по процедуре',
      correct,
      strength: trap
        ? 'Видит риск в «разумной» просьбе и держит границу информационной безопасности.'
        : 'Работает по процедуре: выдаёт доступ с согласованием и сроком.',
      concern: trap
        ? 'Может выдать лишние права из добрых побуждений — это нарушение ИБ.'
        : 'Пока не опирается на процедуру выдачи доступа.',
      question: trap
        ? 'Коллега просит постоянные права администратора, «чтобы быстрее чинить». Что вы ответите?'
        : 'Какие документы и подтверждения нужны, чтобы выдать доступ к данным?',
    });
  }

  // ── акт 6: дисциплина процедур ──
  if (s.changeOrder.length === CHANGE_STEPS.length) {
    const correct = s.changeOrder.every((id, i) => CHANGE_STEPS[i]!.id === id);
    out.push({
      key: 'changeOrder',
      situation: 'Порядок работ в окне обновления',
      quality: 'Дисциплина процедур',
      correct,
      strength: 'Соблюдает порядок: сначала резервная копия, потом изменения.',
      concern: 'Может начать изменения без точки восстановления.',
      question: 'Перечислите шаги обновления системы и момент, после которого вы не станете продолжать.',
    });
  }

  if (s.changeDecision) {
    const correct = s.changeDecision === CHANGE_DECISION.options.find((o) => o.correct)!.value;
    out.push({
      key: 'changeDecision',
      situation: 'Решение по упавшей проверке после обновления',
      quality: 'Ответственность за откат',
      correct,
      strength: 'Готов откатить изменение, если проверка не прошла — не оставляет прод в подвешенном состоянии.',
      concern: 'Может оставить неисправную систему, чтобы не признавать неудачу.',
      question: 'Обновление установилось, но проверка упала. Окно ещё открыто — что делаете?',
    });
  }

  return out;
}

/** Человеческая формулировка SQL-задания для найма. */
function humanSqlGoal(id: string): string {
  switch (id) {
    case 't1':
      return 'Поиск задвоенных записей в отчётной витрине';
    case 't2':
      return 'Подсчёт денежного расхождения';
    case 't3':
      return 'Определение, какие счета испорчены';
    case 't4':
      return 'Проверка полноты загрузки курсов';
    default:
      return 'Проверка данных запросом';
  }
}

export interface Report {
  total: number;
  correct: number;
  strengths: Observation[];
  concerns: Observation[];
  questions: string[];
  /** Сколько ситуаций из скольких решено */
  ratio: string;
}

/** Итоговая выжимка для найма. */
export function buildReport(s: ShiftState): Report {
  const all = observations(s);
  const correct = all.filter((o) => o.correct);
  const concerns = all.filter((o) => !o.correct);

  // Вопросы: сначала по ошибкам, затем по сильным сторонам, без повторов
  const seen = new Set<string>();
  const questions: string[] = [];
  for (const o of [...concerns, ...correct]) {
    if (seen.has(o.question)) continue;
    seen.add(o.question);
    questions.push(o.question);
    if (questions.length >= 6) break;
  }

  return {
    total: all.length,
    correct: correct.length,
    strengths: correct,
    concerns,
    questions,
    ratio: `${correct.length} из ${all.length}`,
  };
}
