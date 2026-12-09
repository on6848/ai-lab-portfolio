// 会議室の予約と 3D の人の動きの連動（AI カンパニー（新）。私用だけ。共有版では呼ばない）
// 予約の時間内（実際の時刻）は、予約者と参加者の本人のキャラクターを予約の部屋の席へ歩かせて滞在させ、終わったら放して元の動きに戻す。
// life-preview.js からは attach を 1 回呼び、update のたびに tick(simT) を呼ぶ。人・席・goTo・sitAt は life-preview.js のものをそのまま使う。

// 今の時刻に予約の中にいるべき人：[{ key: 担当, room: 部屋の id, rid: 予約の id, i: 席の順番 }]。1 人に予約が重なるときは、開始が早い予約を取る
export function shouldBe(items, nowSec) {
  const out = new Map();
  for (const r of [...items].sort((a, b) => a.start - b.start)) if (!r.cancelled && r.start <= nowSec && nowSec < r.end)
    if (r.guests) out.set(r.id + '|team', { key: r.by, team: r.guests, room: r.room, rid: r.id, i: 0, t0: r.start });   // 同僚の利用（walkin）：本人ではなく、その担当の同僚 guests 人
    else [r.by, ...(r.members || [])].forEach((key, i) => { if (!out.has(key)) out.set(key, { key, room: r.room, rid: r.id, i, t0: r.start }); });
  return [...out.values()];
}
// 担当の本人：机の持ち主（席の owner）である人 → 机を持つ人 → 持ち場の人 → その造形の最初の人、の順に 1 人を選ぶ（同僚 19 人は動かさない）
export const selfOf = (people, key) => people.find(p => p.key === key && p.self) || people.find(p => p.key === key && p.desk && (p.desk.p.owner || p.desk.s.owner) === key)
  || people.find(p => p.key === key && p.desk) || people.find(p => p.key === key && p.post) || people.find(p => p.key === key);

const LATE = 90;   // 置き値：予約の開始から席に着くまでに歩いてよい秒数（実際の時刻）
export function attach({ people, seats, goTo, sitAt, G, every = 15 }) {
  let items = [], last = -1e9, ok = null, queue = [], sent = performance.now();
  fetch('/api/newco/meta').then(r => r.json()).then(m => { ok = new Set(m.access); globalThis.__rsvRooms = new Set((m.rooms || []).map(r => r.id)); }).catch(() => { });   // 社員証をかざす部屋（購買と社員食堂は除く。server.py が決める）
  // 入室の記録（架空の演出）：人が席に着いた部屋が前の部屋と違えば、入口の読み取り機に社員証をかざした 1 件として数え、30 秒ごとにまとめて送る
  for (const p of people) p._room = !p.walking && p.seat ? p.seat.s.room ?? null : null;   // 最初の配置は数えない（歩いている人は、次に着いた部屋から数える）
  const seen = globalThis.__badgeSeen ??= new Map();
  function badge() {
    if (globalThis.__accessByTap) { queue.length = 0; return; }   // life-preview.js が読み取り機の位置で入室の記録を送るとき（readers.json あり）は、ここからは送らない（二重にしない）
    for (const p of people) { if (p.walking || !p.seat) continue; const room = p.seat.s.room ?? null;
      if (room !== p._room) { p._room = room; const k = p.id + '|' + room, t = Date.now(); if (t - (seen.get(k) || 0) < 120000) continue; seen.set(k, t);   // 同じ人の同じ部屋への入室は、120 秒以内なら 1 件に数える（画面の中で人の動きが 2 重に動いた場合も 1 件）
        if (room && ok?.has(room)) queue.push({ t: Date.now() / 1000, who: p.key, person: 'r' + p.id, real: !!p.self, reader: room + ':door', room, floor: p.seat.s.level ?? null }); } }
    if (performance.now() - sent > 30000 && queue.length) { sent = performance.now(); fetch('/api/newco/access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events: queue.splice(0, 500) }) }).catch(() => { }); }
  }
  const pull = async () => { try { const t = Date.now() / 1000, r = await fetch(`/api/newco/reservations?from=${t}&to=${t + 120}`, { cache: 'no-store' }); if (r.ok) items = (await r.json()).items || []; } catch (_) { } };
  const free = p => { p.rsv = null; p.until = 0; };   // 放す：次の step で leave が呼ばれ、机を持つ人は机へ、持ち場の人は持ち場へ戻る
  function tick(simT) {
    badge();
    if (performance.now() / 1000 - last > every) { last = performance.now() / 1000; pull(); }
    const want = new Map(), ws = shouldBe(items, Date.now() / 1000);
    for (const w of ws) if (!w.team) want.set(selfOf(people, w.key), w);
    for (const w of ws) if (w.team) { const mine = people.filter(p => p.rsv?.rid === w.rid), pool = people.filter(p => p.key === w.key && !p.self && !p.gone && !p.post && !p.visitor && !p.rsv && !want.has(p));
      for (const p of [...mine, ...pool].slice(0, w.team)) want.set(p, w); }   // 同僚：すでにこの予約にいる人を優先し、足りない分を同じ担当の同僚から選ぶ
    for (const p of people) if (p.rsv && want.get(p)?.rid !== p.rsv.rid) free(p);
    const RR = globalThis.__rsvRooms; if (RR) for (const p of people) if (!p.rsv && !p.walking && p.seat && RR.has(p.seat.s.room) && p.until > simT) p.until = simT;   // 予約の無い人が予約制の部屋の席にいれば（最初の配置など）、すぐ席を立たせる
    for (const [p, w] of want) {
      if (!p || p.lead) continue;
      if (p.rsv) { if (p.walking && p.target === p.rsv.st && Date.now() / 1000 - p.rsv.t > LATE) sitAt(p, p.rsv.st, simT);   // 開始から LATE 秒たっても着かない（遠い・混雑・画面のコマ落ち）ときは、席に直接置く（チャットで「入室しました」と出た後に部屋が空のままにしない）
        if (!p.walking && p.seat === p.rsv.st) p.until = simT + 1e6; else if (!p.walking && p.target !== p.rsv.st) p.rsv = null; continue; }   // 着いたら、予約の終わりまで席を立たない
      const own = seats.filter(st => st.s.room === w.room).sort((a, b) => (b.p.pose === 'sit') - (a.p.pose === 'sit'));
      const st = own.find(x => !x.occ) || own.find(x => x.occ && !x.occ.rsv && x.occ.seat === x && !x.occ.post); if (!st) continue;   // 空いた席。無ければ、予約の無い人が座る席を空けてもらう
      if (st.occ) { const o = st.occ; o.seat = null; st.occ = null; o.node = st.node; o.until = 0; }
      p.cafe = null; p.cafeStep = null; p.consult = null; p.meet = null;
      const late = Date.now() / 1000 - w.t0 > LATE;   // 画面を開いた時点で予約が始まっていれば、歩かせずに席に置く
      if (p.seat === st || !late && goTo(p, st, simT) || (sitAt(p, st, simT), true)) p.rsv = { rid: w.rid, room: w.room, st, t: late ? 0 : Date.now() / 1000 };   // 道がつながらないときは、席に直接置く
    }
  }
  return { tick, get items() { return items; }, get queue() { return queue; }, flush() { sent = -1e9; badge(); }, get held() { return people.filter(p => p.rsv).map(p => ({ key: p.key, room: p.rsv.room, rid: p.rsv.rid, arrived: !p.walking && p.seat === p.rsv.st, seatRoom: p.seat?.s.room || null })); } };
}
