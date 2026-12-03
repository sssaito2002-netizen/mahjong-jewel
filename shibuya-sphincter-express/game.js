'use strict';

const stations = '中央林間 つきみ野 南町田グランベリーパーク すずかけ台 つくし野 長津田 田奈 青葉台 藤が丘 市が尾 江田 あざみ野 たまプラーザ 鷺沼 宮前平 宮崎台 梶が谷 溝の口 高津 二子新地 二子玉川 用賀 桜新町 駒沢大学 三軒茶屋 池尻大橋 渋谷'.split(' ');
const expressStops = [0, 2, 5, 7, 11, 12, 13, 17, 20, 24, 26];
const days = '月火水木金土日'.split('');
const clues = {
  stool: ['ずっしりした圧が下へ動いた。', '息を吸っても重さが残る。', '座り直すと、押される感じが強くなった。'],
  gas: ['お腹の中で小さな泡が弾けた。', '圧が左右に移って、ふっと軽くなった。', '低い音でお腹がぐるっと鳴った。']
};
const damage = 120000;
const toiletBonus = 1000;
const random = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = items => items[random(0, items.length - 1)];
const yen = amount => amount.toLocaleString('ja-JP') + '円';
const minutes = amount => amount + '分';
const el = id => document.getElementById(id);
const services = document.querySelectorAll('[data-service]');
const actions = document.querySelectorAll('[data-action]');

function readBest() {
  try { return JSON.parse(localStorage.getItem('sphincter-express-best')) || {}; }
  catch { return {}; }
}
let best = readBest();
let week;
let run;
let turnInProgress = false;

function startWeek() {
  week = { cash: 50000, total: 0, days: [], leaks: 0 };
  startDay();
}

function startDay() {
  const day = week.days.length;
  run = {
    day, stop: 0, time: 0, pain: random(28, 55), kind: newKind(), clue: '',
    service: 'local', deadline: day < 5 ? 54 : 57, leaks: 0, feedback: '', finished: false
  };
  rerollClue();
  render();
}

function newKind() {
  return Math.random() < 0.46 ? 'stool' : 'gas';
}

function rerollClue() {
  const misleading = { stool: 'gas', gas: 'stool' };
  let source = Math.random() < 0.78 ? run.kind : misleading[run.kind];
  const options = clues[source].filter(clue => clue !== run.clue);
  run.clue = pick(options);
}

function journey(service, stop = run.stop) {
  const next = service === 'express' ? expressStops.find(index => index > stop) : stop + 1;
  const distance = next - stop;
  return { next, distance, time: service === 'express' ? distance + 1 : 2 };
}

function toiletTime(service) {
  return service === 'express' ? 9 : 6;
}

function arrivalEstimate() {
  let stop = run.stop;
  let time = run.time;
  while (stop < stations.length - 1) {
    const leg = journey(run.service, stop);
    time += leg.time;
    stop = leg.next;
  }
  return time;
}

async function showRelease({ title, delay, confirm = false, bonus = 0 }) {
  const kind = run.kind;
  const dialog = el('releaseDialog');
  const button = el('releaseButton');
  const visual = el('releaseVisual');

  const reward = el('releaseReward');
  el('releaseTitle').textContent = title;
  visual.replaceChildren();
  reward.textContent = '';
  button.hidden = !confirm;
  button.textContent = '出す';
  dialog.showModal();

  if (confirm) {
    button.focus();
    await new Promise(resolve => button.addEventListener('click', resolve, { once: true }));
    button.disabled = true;
    button.textContent = '……';
  }
  await new Promise(resolve => setTimeout(resolve, delay));

  const symbol = document.createElement('span');
  symbol.setAttribute('aria-hidden', 'true');
  symbol.textContent = kind === 'stool' ? '💩' : '🟡';
  visual.append(symbol);
  const result = document.createElement('span');
  result.textContent = kind === 'stool' ? 'うんち' : 'おなら';
  result.className = 'visually-hidden';
  visual.append(result);
  if (bonus) {
    week.cash += bonus;
    reward.textContent = 'おしっこも出た！ 得した気分で ＋' + yen(bonus);
  }
  button.hidden = false;
  button.textContent = '続ける';
  button.disabled = false;
  button.focus();
  await new Promise(resolve => button.addEventListener('click', resolve, { once: true }));
  dialog.close();
}

async function release(forced) {
  const kind = run.kind;
  await showRelease({
    title: forced ? '我慢の限界だ！' : '一か八か力んでみる！',
    delay: 1000,
    confirm: true
  });
  run.pain = random(5, 15);
  run.kind = newKind();
  const prefix = forced ? '限界突破。' : '';
  if (kind === 'gas') return prefix + 'おならが出た。腹痛が軽くなった。';
  run.leaks += 1;
  week.leaks += 1;
  week.cash -= damage;
  return prefix + '車内でうんちが漏れた！ 損害賠償 −' + yen(damage);
}

async function takeTurn(action) {
  if (run.finished || turnInProgress) return;
  turnInProgress = true;
  const service = run.service;
  const leg = journey(service);
  const messages = [];
  if (action === 'toilet') {
    run.time += toiletTime(service);
    await showRelease({
      title: '駅のトイレに寄った',
      delay: 500,
      bonus: Math.random() < 0.5 ? toiletBonus : 0
    });
    run.kind = newKind();
    run.pain = random(4, 12);
  }
  if (action === 'release') messages.push(await release(false));
  for (let i = 0; i < leg.distance; i += 1) {
    const change = service === 'express' ? random(-9, 27) : random(-12, 21);
    run.pain = Math.max(0, run.pain + change);
    if (run.pain >= 100) messages.push(await release(true));
  }
  run.time += leg.time;
  run.stop = leg.next;
  run.feedback = messages.join(' ');
  if (run.stop === stations.length - 1) finishDay();
  else rerollClue();
  render();
  turnInProgress = false;
}

function finishDay() {
  run.finished = true;
  const late = Math.max(0, run.time - run.deadline);
  const penalty = late ? (run.day < 5 ? 500 + late * 300 : 4500 + late * 400) : 0;
  week.cash -= penalty;
  week.total += run.time;
  week.days.push({ time: run.time, late, penalty });
  const daily = best.daily ?? Array(7).fill(null);
  daily[run.day] = Math.min(daily[run.day] ?? Infinity, run.time);
  best.daily = daily;
  if (week.days.length === days.length) best.weekly = Math.min(best.weekly ?? Infinity, week.total);
  try { localStorage.setItem('sphincter-express-best', JSON.stringify(best)); }
  catch { /* Records stay available for the current session. */ }
}

function render() {
  const finished = run.finished;
  const weekDone = week.days.length === days.length;
  el('week').replaceChildren(...days.map((day, index) => {
    const cell = document.createElement('span');
    cell.className = 'day' + (index === run.day ? ' active' : index < run.day ? ' done' : '');
    if (index === run.day) cell.setAttribute('aria-current', 'step');
    cell.textContent = day;
    return cell;
  }));
  el('stationLabel').textContent = finished ? '終点' : '現在の駅';
  el('station').textContent = stations[run.stop];
  el('code').textContent = 'DT ' + String(27 - run.stop).padStart(2, '0');
  el('nextStation').textContent = finished ? '中央林間から渋谷に到着' : '次の停車駅　' + stations[journey(run.service).next];
  el('track').replaceChildren(...stations.map((_, index) => {
    const segment = document.createElement('span');
    segment.classList.toggle('passed', index <= run.stop);
    return segment;
  }));
  el('play').hidden = finished;
  el('result').hidden = !finished;
  el('pain').textContent = run.pain + '%';
  el('meter').setAttribute('aria-valuenow', run.pain);
  el('fill').style.width = run.pain + '%';
  el('fill').className = run.pain >= 75 ? 'danger' : run.pain >= 50 ? 'warn' : '';
  el('clue').textContent = run.clue;
  el('feedback').textContent = run.feedback;
  if (!finished) {
    services.forEach(button => {
      const type = button.dataset.service;
      button.disabled = type === 'express' && !expressStops.includes(run.stop);
      button.setAttribute('aria-pressed', String(type === run.service));
    });
    el('localInfo').textContent = '次駅まで ' + minutes(journey('local').time);
    el('expressInfo').textContent = expressStops.includes(run.stop)
      ? '次の停車まで ' + minutes(journey('express').time) + '・高リスク'
      : 'この駅には停車しない';
    el('toiletInfo').textContent = '+' + minutes(toiletTime(run.service));
  } else {
    const result = week.days[run.day];
    const timing = result.late ? minutes(result.late) + '遅刻。' +
      (run.day < 5 ? '給与天引き' : 'お詫びの食事代') + ' −' + yen(result.penalty) + '。' : '定刻内に到着。';
    el('resultTitle').textContent = weekDone ? '1週間完走！' : days[run.day] + '曜日の到着タイム　' + minutes(run.time);
    el('resultText').textContent = (weekDone ? '日曜 ' + minutes(run.time) + '。' : '') + timing +
      (weekDone ? ' 週間合計 ' + minutes(week.total) + '、残金 ' + yen(week.cash) + '、うんち漏れ ' + week.leaks + '回。' : '');
    el('advance').textContent = weekDone ? '新しい1週間を始める' : days[run.day + 1] + '曜日を始める';
  }
  el('mission').textContent = days[run.day] + '曜日 · ' + (run.day < 5 ? '出勤' : 'デート');
  el('deadline').textContent = '制限 ' + minutes(run.deadline);
  el('elapsed').textContent = minutes(run.time);
  const estimate = finished ? run.time : arrivalEstimate();
  el('eta').textContent = minutes(estimate);
  el('eta').classList.toggle('negative', estimate > run.deadline);
  el('cash').textContent = yen(week.cash);
  el('cash').classList.toggle('negative', week.cash < 0);
  el('total').textContent = minutes(week.total + (finished ? 0 : run.time));
  el('best').textContent = '週間ベスト　' + (best.weekly == null ? '—' : minutes(best.weekly));
  el('records').replaceChildren(...days.map((day, index) => {
    const item = document.createElement('li');
    item.className = 'row';
    const current = week.days[index];
    const name = document.createElement('span');
    name.textContent = day + '曜';
    const record = document.createElement('b');
    record.textContent = (current ? minutes(current.time) : '—') + ' ／ 自己ベスト ' +
      (best.daily?.[index] == null ? '—' : minutes(best.daily[index]));
    item.append(name, record);
    return item;
  }));
}

services.forEach(button => button.addEventListener('click', () => {
  run.service = button.dataset.service;
  render();
}));
actions.forEach(button => button.addEventListener('click', () => takeTurn(button.dataset.action)));
el('advance').addEventListener('click', () => {
  if (week.days.length === days.length) startWeek();
  else startDay();
  document.querySelector('[data-action=hold]').focus();
});
el('releaseDialog').addEventListener('cancel', event => event.preventDefault());
el('help').addEventListener('click', () => el('rules').showModal());
startWeek();
