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
const salary = 30000;
const dateBonus = 100000;
const gasRelief = 20;
const passingWarning = 80;
const random = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const pick = items => items[random(0, items.length - 1)];
const yen = amount => amount.toLocaleString('ja-JP') + '円';
const minutes = amount => amount + '分';
const deadlineFor = day => day < 5 ? 54 : 58;
const el = id => document.getElementById(id);
const services = document.querySelectorAll('[data-service]');
const actions = document.querySelectorAll('[data-action]');
const passengers = document.querySelectorAll('.passenger');
const coats = ['#e49671', '#9bb9e3', '#e7c971', '#bf9ad1'];
const skins = ['#e3a275', '#f2bf8d', '#b58261', '#e8b18f'];

function readBest() {
  try { return JSON.parse(localStorage.getItem('sphincter-express-best')) || {}; }
  catch { return {}; }
}
let best = readBest();
let week;
let run;
let turn = null;
let audio;
let sound = true;
const saveKey = 'sphincter-express-progress-v1';

function saveProgress() {
  try { localStorage.setItem(saveKey, JSON.stringify({ week, run, turn, sound })); }
  catch { /* Play can continue when storage is unavailable. */ }
}

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey));
    if (!saved?.run || !Array.isArray(saved.week?.days)) return false;
    ({ week, run, turn, sound } = saved);
    if (!run.finished) run.deadline = deadlineFor(run.day);
    return true;
  } catch { return false; }
}

function unlockSound() {
  if (!sound || !window.AudioContext) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch { /* The game can continue without audio. */ }
}

function playSound(effect, duration) {
  if (!sound || !audio || audio.state === 'closed') return;
  const now = audio.currentTime;
  if (effect === 'gas') {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    oscillator.type = 'sawtooth';
    oscillator.frequency.setValueAtTime(92, now);
    oscillator.frequency.setValueAtTime(66, now + 0.1);
    oscillator.frequency.exponentialRampToValueAtTime(37, now + 0.42);
    volume.gain.setValueAtTime(0.001, now);
    volume.gain.linearRampToValueAtTime(0.17, now + 0.035);
    volume.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.43);
    return;
  }

  const roll = effect === 'roll';
  const length = roll ? duration : 0.65;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / audio.sampleRate;
    const envelope = roll ? (0.35 + 0.65 * t / length) * Math.exp(-43 * (t % 0.063))
      : Math.exp(-6 * t);
    samples[i] = (Math.random() * 2 - 1) * envelope;
  }
  const noise = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const volume = audio.createGain();
  noise.buffer = buffer;
  filter.type = roll ? 'bandpass' : 'lowpass';
  filter.frequency.setValueAtTime(1250, now);
  if (!roll) filter.frequency.exponentialRampToValueAtTime(95, now + length);
  volume.gain.value = roll ? 0.25 : 0.55;
  noise.connect(filter).connect(volume).connect(audio.destination);
  noise.start(now);
}

function startWeek() {
  week = { cash: 50000, total: 0, days: [], leaks: 0 };
  startDay();
}

function startDay() {
  turn = null;
  const day = week.days.length;
  run = {
    day, stop: 0, time: 0, pain: random(28, 55), kind: newKind(), clue: '',
    service: 'local', deadline: deadlineFor(day), leaks: 0, finished: false
  };
  rerollClue();
  saveProgress();
  render();
}

function drawPerson(canvas, coat, skin, reaction) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const colors = { k: '#172a25', h: '#342826', s: skin, j: coat, b: '#527485' };
  const sprite = [
    '............', '....hhhh....', '...hhhhhh...', '...hssshh...',
    '...hssks....', '...hssss....', '....sss.....', '...jjjjj....',
    '..jjjjjjj...', '..jjjjjjs...', '..sjjjjjs...', '...jjjjj....',
    '...bbbbb....', '...bbbbb....', '...bb.bb....', '...bb.bb....',
    '...bb.bb....', '..kkk.kkk...', '..kkk.kkk...', '............'
  ];
  sprite.forEach((row, y) => [...row].forEach((pixel, x) => {
    if (pixel === '.') return;
    ctx.fillStyle = colors[pixel];
    ctx.fillRect(x, y, 1, 1);
  }));
  if (reaction === 'gas') {
    ctx.fillStyle = '#ff5e55';
    for (const [x, y] of [[1,0],[1,1],[0,1],[3,0],[3,1],[4,1],[0,3],[1,3],[1,4],[3,3],[3,4],[4,3]]) ctx.fillRect(x, y, 1, 1);
  } else if (reaction === 'stool') {
    ctx.fillStyle = skin;
    ctx.fillRect(3, 3, 6, 3);
    ctx.fillStyle = '#442323';
    for (const eye of [3, 6]) {
      for (const [x, y] of [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]]) {
        ctx.fillRect(eye + x, 3 + y, 1, 1);
      }
    }
  }
}

function setPassengerReaction(reaction) {
  passengers.forEach((canvas, index) => {
    drawPerson(canvas, coats[index], skins[index], reaction);
    canvas.classList.toggle('angry', reaction === 'gas');
    canvas.classList.toggle('fallen', reaction === 'stool');
  });
}

function renderScene(scene) {
  const frame = el('trainScene');
  if (frame.dataset.scene === scene && frame.dataset.drawn) return;
  frame.dataset.scene = scene;
  frame.dataset.drawn = 'true';
  el('sceneLabel').textContent = {
    car: '車内', exit: 'ホームへ降りる', platform: '駅のホーム', board: '電車に乗る', arrival: '渋谷に到着'
  }[scene];
  const ctx = el('trainArt').getContext('2d');
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const windowPane = (x, y, w, h) => {
    rect(x, y, w, h, '#254443');
    rect(x + 1, y + 1, w - 2, h - 2, '#79a6a0');
    rect(x + 2, y + 2, w - 4, 1, '#b3d2ba');
    rect(x + 3, y + h - 3, w - 6, 1, '#537e75');
  };

  if (scene === 'car') {
    rect(0, 0, 144, 36, '#8aab96');
    rect(0, 0, 144, 4, '#304c40');
    rect(0, 4, 144, 1, '#c8d9aa');
    rect(0, 27, 144, 9, '#3a524c');
    rect(0, 29, 144, 1, '#92a995');
    rect(0, 34, 144, 1, '#2c403b');
    for (const x of [6, 33, 90, 117]) windowPane(x, 8, 21, 11);
    for (const x of [3, 89]) {
      rect(x, 21, 51, 5, '#3d7156');
      rect(x, 21, 51, 1, '#73a16e');
      rect(x + 1, 26, 49, 2, '#314d3f');
    }
    rect(55, 5, 32, 23, '#507567');
    windowPane(58, 8, 11, 11);
    windowPane(73, 8, 11, 11);
    rect(70, 5, 2, 23, '#294c40');
    for (const x of [11, 24, 37, 50, 94, 107, 120, 133]) {
      rect(x, 4, 1, 3, '#e2dba6');
      rect(x - 1, 6, 3, 1, '#d6bb70');
    }
    return;
  }

  rect(0, 0, 144, 36, '#435f56');
  rect(0, 3, 144, 2, '#91a58f');
  rect(0, 30, 144, 6, '#52635b');
  rect(0, 29, 144, 1, '#e7c46b');
  rect(0, 33, 144, 1, '#75877a');
  rect(4, 7, 96, 21, '#b4c7b3');
  rect(4, 7, 96, 2, '#d8e1c9');
  rect(4, 21, 96, 3, '#609c49');
  rect(6, 26, 92, 2, '#40584d');
  for (const x of [8, 26, 44, 86]) windowPane(x, 11, 12, 8);
  rect(64, 10, 19, 18, '#29473c');
  rect(67, 11, 13, 16, '#476b5d');
  rect(71, 11, 5, 15, '#728e7e');
  rect(119, 10, 14, 19, '#324b42');
  rect(117, 11, 18, 8, '#203931');
  rect(124, 12, 1, 6, '#e5efd2');
  rect(128, 12, 1, 6, '#e5efd2');
  rect(124, 15, 5, 1, '#e5efd2');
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

const releaseTitles = {
  forced: '我慢の限界だ！',
  release: '一か八か力んでみる！',
  toilet: '駅のトイレに寄った'
};

function openRelease(mode) {
  const gasOnly = mode === 'release' && run.kind === 'stool' && Math.random() < 0.35;
  turn.release = {
    mode, kind: gasOnly ? 'gas' : run.kind, gasOnly, stage: 'ready',
    bonus: mode === 'toilet' && Math.random() < 0.5 ? toiletBonus : 0
  };
  saveProgress();
  render();
  if (mode === 'toilet') beginReveal();
  else renderRelease();
}

function renderRelease() {
  const { mode, kind, stage, bonus } = turn.release;
  const dialog = el('releaseDialog');
  const button = el('releaseButton');
  const visual = el('releaseVisual');
  const reward = el('releaseReward');
  const revealed = stage === 'result';
  const stool = kind === 'stool';
  el('releaseTitle').textContent = releaseTitles[mode];
  visual.textContent = revealed ? (stool ? '💩' : '🟡') : '';
  const result = el('releaseOutcome');
  result.textContent = revealed ? (stool ? '💩が出た！' : 'おならが出た！') : '';
  if (revealed && mode !== 'toilet') {
    el('releaseScene').append(el('trainScene'));
    setPassengerReaction(kind);
    result.textContent += stool
      ? ' −' + yen(damage) + '　乗客が倒れた！'
      : ' 乗客が怒っている！';
  }
  result.classList.toggle('negative', revealed && stool && mode !== 'toilet');
  reward.textContent = revealed && bonus ? 'おしっこも出た！ 得した気分で ＋' + yen(bonus) : '';
  button.hidden = mode === 'toilet' && !revealed;
  button.disabled = stage === 'waiting';
  button.textContent = revealed ? '続ける' : stage === 'waiting' ? '……' : '出す';
  if (!dialog.open) dialog.showModal();
  if (!button.hidden && !button.disabled) button.focus();
}

function beginReveal() {
  const outcome = turn.release;
  outcome.stage = 'waiting';
  const delay = outcome.mode === 'toilet' ? 500 : 1000;
  outcome.revealAt = Date.now() + delay;
  saveProgress();
  if (outcome.mode !== 'toilet') renderRelease();
  playSound('roll', delay / 1000);
  scheduleReveal();
}

function scheduleReveal() {
  const outcome = turn.release;
  setTimeout(() => {
    const toilet = outcome.mode === 'toilet';
    if (toilet) week.cash += outcome.bonus;
    else if (outcome.kind === 'stool') {
      run.leaks += 1;
      week.leaks += 1;
      week.cash -= damage;
    }
    if (outcome.gasOnly) {
      run.pain = Math.max(0, run.pain - gasRelief);
    } else {
      run.kind = newKind();
      run.pain = toilet ? random(4, 12) : random(5, 15);
    }
    outcome.stage = 'result';
    saveProgress();
    // Update the balance behind the modal without replacing its focused button.
    render();
    renderRelease();
    playSound(outcome.kind === 'stool' ? 'explosion' : 'gas');
  }, Math.max(0, outcome.revealAt - Date.now()));
}

function takeTurn(action) {
  if (run.finished || (turn && (!turn.passing || action === 'toilet'))) return;
  unlockSound();
  if (turn?.passing) {
    delete turn.passing;
    if (action === 'release') openRelease('release');
    else continueTurn();
    return;
  }
  const service = run.service;
  const leg = journey(service);
  turn = { ...leg, remaining: leg.distance, release: null };
  if (action === 'toilet') {
    run.time += toiletTime(service);
    openRelease('toilet');
  } else if (action === 'release') openRelease('release');
  else continueTurn();
}

function continueTurn() {
  delete turn.boarding;
  while (turn.remaining > 0) {
    turn.remaining -= 1;
    const change = run.service === 'express' ? random(-9, 27) : random(-12, 21);
    const nextPain = run.pain + change;
    run.pain = Math.min(100, Math.max(0, nextPain));
    if (nextPain > 100) {
      openRelease('forced');
      return;
    }
    if (run.service === 'express' && turn.remaining > 0 && run.pain >= passingWarning) {
      turn.passing = true;
      saveProgress();
      render();
      return;
    }
  }
  run.time += turn.time;
  run.stop = turn.next;
  turn = null;
  if (run.stop === stations.length - 1) finishDay();
  else rerollClue();
  saveProgress();
  render();
}

function finishDay() {
  run.finished = true;
  const late = Math.max(0, run.time - run.deadline);
  const workday = run.day < 5;
  const penalty = late ? (workday ? 500 + late * 300 : 4500 + late * 400) : 0;
  const dateSuccess = !workday && run.leaks === 0;
  const income = workday ? salary : dateSuccess ? dateBonus : 0;
  week.cash += income - penalty;
  week.total += run.time;
  week.days.push({ time: run.time, late, penalty, income, dateSuccess });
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
  const passing = Boolean(turn?.passing);
  const displayedStop = passing ? turn.next - turn.remaining : run.stop;
  const toilet = turn?.release?.mode === 'toilet' ? turn.release : null;
  renderScene(finished ? 'arrival' : turn?.boarding ? 'board'
    : toilet ? (toilet.stage === 'result' ? 'platform' : 'exit') : 'car');
  el('help').disabled = Boolean(turn);
  el('restart').disabled = Boolean(turn);
  actions.forEach(button => {
    button.disabled = Boolean(turn) && (!passing || button.dataset.action === 'toilet');
  });
  el('releaseActionLabel').textContent = passing ? '力む' : '車内で出す';
  el('week').replaceChildren(...days.map((day, index) => {
    const cell = document.createElement('span');
    cell.className = 'day' + (index === run.day ? ' active' : index < run.day ? ' done' : '');
    if (index === run.day) cell.setAttribute('aria-current', 'step');
    cell.textContent = day;
    return cell;
  }));
  el('stationLabel').textContent = finished ? '終点' : passing ? '急行で通過中' : '現在の駅';
  el('station').textContent = stations[displayedStop];
  el('code').textContent = 'DT ' + String(27 - displayedStop).padStart(2, '0');
  let nextStation = '中央林間から渋谷に到着';
  if (!finished) {
    const leg = journey(run.service, displayedStop);
    nextStation = '次の停車駅　' + stations[leg.next];
    if (run.service === 'express') {
      nextStation += '（各停で' + leg.distance + '駅先）';
      if (!passing && leg.distance > 1) nextStation += ' ／ 各停の次駅　' + stations[run.stop + 1];
    }
  }
  el('nextStation').textContent = nextStation;
  el('track').replaceChildren(...stations.map((_, index) => {
    const segment = document.createElement('span');
    segment.classList.toggle('passed', index <= displayedStop);
    return segment;
  }));
  el('play').hidden = finished;
  el('result').hidden = !finished;
  el('pain').textContent = run.pain + '%';
  el('meter').setAttribute('aria-valuenow', run.pain);
  el('fill').style.width = run.pain + '%';
  el('fill').className = run.pain >= 75 ? 'danger' : run.pain >= 50 ? 'warn' : '';
  el('clue').textContent = run.clue;
  if (!finished) {
    services.forEach(button => {
      const type = button.dataset.service;
      button.disabled = Boolean(turn) || (type === 'express' && !expressStops.includes(run.stop));
      button.setAttribute('aria-pressed', String(type === run.service));
    });
    el('localInfo').textContent = '次駅まで ' + minutes(journey('local').time);
    el('expressInfo').textContent = expressStops.includes(run.stop)
      ? '次の停車まで ' + minutes(journey('express').time) + '・高リスク'
      : 'この駅には停車しない';
    el('toiletInfo').textContent = passing ? '通過駅のため降りられない' : '+' + minutes(toiletTime(run.service));
    el('serviceHeading').hidden = passing;
    el('serviceOptions').hidden = passing;
    el('passingNotice').hidden = !passing;
  } else {
    const result = week.days[run.day];
    const timing = result.late ? minutes(result.late) + '遅刻。' +
      (run.day < 5 ? '給与天引き' : 'お詫びの食事代') + ' −' + yen(result.penalty) + '。' : '定刻内に到着。';
    el('resultTitle').textContent = weekDone ? '1週間完走！' : days[run.day] + '曜日の到着タイム　' + minutes(run.time);
    const pay = run.day < 5 && result.income ? ' 今日の給料 ＋' + yen(result.income) + '。' : '';
    el('dateCelebration').hidden = !result.dateSuccess;
    el('dateReward').textContent = result.dateSuccess ? yen(result.income) + '獲得' : '';
    el('resultText').textContent = (weekDone ? '日曜 ' + minutes(run.time) + '。' : '') + timing + pay +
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
  if (turn) return;
  run.service = button.dataset.service;
  saveProgress();
  render();
}));
actions.forEach(button => button.addEventListener('click', () => takeTurn(button.dataset.action)));
el('advance').addEventListener('click', () => {
  if (week.days.length === days.length) startWeek();
  else startDay();
  document.querySelector('[data-action=hold]').focus();
});
el('releaseDialog').addEventListener('cancel', event => event.preventDefault());
const restartDialog = el('restartDialog');
el('restart').addEventListener('click', () => restartDialog.showModal());
el('confirmRestart').addEventListener('click', () => {
  restartDialog.close();
  startWeek();
  document.querySelector('[data-action=hold]').focus();
});

const rules = el('rules');
let startingGame = false;
el('help').addEventListener('click', () => {
  el('rulesAction').textContent = '閉じる';
  rules.showModal();
});
rules.addEventListener('cancel', event => {
  if (startingGame) event.preventDefault();
});
el('rulesAction').addEventListener('click', () => {
  rules.close();
  if (!startingGame) return;
  startingGame = false;
  el('game').hidden = false;
  startWeek();
  document.querySelector('[data-action=hold]').focus();
});
el('releaseButton').addEventListener('click', () => {
  const outcome = turn?.release;
  if (!outcome || outcome.stage === 'waiting') return;
  unlockSound();
  if (outcome.stage === 'ready') {
    beginReveal();
    return;
  }
  el('stationScene').append(el('trainScene'));
  setPassengerReaction(null);
  el('releaseDialog').close();
  turn.release = null;
  if (outcome.mode === 'toilet' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    turn.boarding = true;
    saveProgress();
    render();
    setTimeout(continueTurn, 360);
    return;
  }
  continueTurn();
});

const soundButton = el('sound');
function renderSound() {
  soundButton.setAttribute('aria-pressed', String(sound));
  soundButton.textContent = sound ? '効果音オン' : '効果音オフ';
}
soundButton.addEventListener('click', () => {
  sound = !sound;
  if (sound) unlockSound();
  else if (audio) {
    audio.close().catch(() => {});
    audio = undefined;
  }
  saveProgress();
  renderSound();
});

drawPerson(el('rider'), '#d5fa6d', '#f2bf8d');
setPassengerReaction(null);
if (loadProgress()) {
  el('game').hidden = false;
  render();
  if (turn?.boarding) continueTurn();
  else if (turn?.release) {
    const { mode, stage } = turn.release;
    if (mode !== 'toilet' || stage === 'result') renderRelease();
    if (stage === 'waiting') scheduleReveal();
    else if (mode === 'toilet' && stage === 'ready') beginReveal();
  }
} else {
  startingGame = true;
  rules.showModal();
}
renderSound();
