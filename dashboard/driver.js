(function () {
  "use strict";
  const { $, esc, fmtMs, fmtDate, ago, colorOf, enc, getJSON, secText, flag, countryName, carIcon, fmtSpeed, EVENTS, cleanLabel, SITE } = ACE;
  ACE.header("");
  const live = new ACE.Live();
  const name = decodeURIComponent(location.pathname.replace(/^\/driver\//, ""));
  $("#name").textContent = name;
  document.title = ACE.SITE.name + " — " + name;

  const stat = (k, v, s, hint) => `<div class="stat" title="${esc(hint || "")}"><div class="k">${k}</div><div class="v">${v}${s ? ` <small>${s}</small>` : ""}</div></div>`;
  const day = (ts) => (ts ? new Date(ts * 1000).toLocaleDateString(SITE.locale, { day: "2-digit", month: "short", year: "numeric" }) : "");
  const km = (v) => (v >= 100 ? Math.round(v).toLocaleString(SITE.locale) : (+v).toFixed(1));

  function header(d) {
    const c = d.career;
    const main = c && c.cars.length ? c.cars[0] : null;
    $("#pcar").innerHTML = carIcon(main && main.color, main ? (main.paint || main.car) : "car", 78);
    $("#name").innerHTML = `${flag(c && c.cc)}${esc(d.name)}`;
    $("#name").style.color = colorOf(d.name);
    const bits = [];
    if (c && c.cc) bits.push(esc(countryName(c.cc)));
    if (c && c.nick) bits.push(`<span class="nick">@${esc(c.nick)}</span>`);
    if (d.online) bits.push(`<span class="tag ontrack">ONLINE NOW</span>${d.online.car ? ` <span class="muted">in the ${esc(d.online.car)}</span>` : ""}`);
    if (c && c.first_seen) bits.push(`<span class="muted">driving here since ${esc(day(c.first_seen))}</span>`);
    $("#sub").innerHTML = bits.join(' <span class="dotsep">·</span> ') || (fr ? '<span class="muted">Driver on this server</span>' : '<span class="muted">Lap times recorded on this server</span>');
  }

  function stats(d) {
    const c = d.career, out = [];
    if (c) {
      const cl = cleanLabel(c.score);
      out.push(stat("Distance", km(c.km), "km", "Everything driven in Free Roam on this server"));
      out.push(stat("Top speed", c.top ? fmtSpeed(c.top).replace(/ .*/, "") : "–", c.top ? ACE.speedUnit : ""));
      out.push(stat("Entries", c.sessions, "", "How many times they joined the server"));
      if (c.secs) out.push(stat("Time driven", dur(c.secs), "", "Total time on the server"));
      if (c.secs && c.sessions) out.push(stat("Avg visit", dur(c.secs / c.sessions)));
      if (c.days) out.push(stat("Days active", c.days));
      out.push(`<div class="stat" title="Incidents per 100 km: spins, off-road, impacts of 15 km/h or more; rollovers count double. ${c.rate != null ? c.rate + " per 100 km" : ""}">
        <div class="k">Clean driving</div><div class="v"><span class="score ${cl.c}">${c.score != null && c.km >= 2 ? c.score : "–"}</span> <small>${c.km >= 2 ? esc(cl.t) : "needs 2 km"}</small></div></div>`);
    }
    if (d.laps && !fr) {
      out.push(stat("Laps", d.laps));
      out.push(stat("Valid", d.valid, d.valid_rate != null ? d.valid_rate + "%" : ""));
      out.push(stat("Consistency", d.consistency_ms != null ? "±" + (d.consistency_ms / 1000).toFixed(2) : "–", d.consistency_ms != null ? "s" : "",
        "Standard deviation of the recent clean laps (within 7% of the best)"));
      out.push(stat("Track-limit laps", d.cut_laps != null ? d.cut_laps : d.cuts, "", "Laps where the game reported at least one track-limit violation"));
    }
    $("#stats").innerHTML = out.join("");
  }

  const dur = (s) => (s >= 3600 ? (s / 3600).toFixed(s >= 36000 ? 0 : 1) + " h" : s >= 60 ? Math.round(s / 60) + " min" : Math.round(s) + " s");

  function activity(d) {
    const c = d.career;
    const show = !!(c && c.log && c.log.length);
    $("#actRow").classList.toggle("hide", !show);
    if (!show) return;
    $("#visits").innerHTML = `<table class="tight"><thead><tr><th>When</th><th class="r">Length</th><th class="hide-sm">Car</th><th class="r">Distance</th><th class="r hide-sm">Top speed</th><th class="r hide-sm">Incidents</th></tr></thead><tbody>${c.log.map((v) => {
      const inc = v.spins + v.offs + v.rolls + v.impacts;
      return `<tr><td>${esc(fmtDate(v.s))}<div class="small muted">${ago(v.s)}</div></td><td class="r num">${dur(v.e - v.s)}</td>
        <td class="hide-sm">${esc(v.car || "–")}</td><td class="r num">${km(v.km)} <small class="muted">km</small></td>
        <td class="r num hide-sm">${v.top ? fmtSpeed(v.top) : "–"}</td><td class="r num hide-sm ${inc ? "" : "muted"}">${inc}</td></tr>`;
    }).join("")}</tbody></table>`;
    const off = -new Date().getTimezoneOffset() / 60;
    const local = Array.from({ length: 24 }, (_, h) => c.hours[(((h - off) % 24) + 24) % 24] || 0);
    const mx = Math.max(1, ...local);
    $("#hours").innerHTML = local.map((v, h) => `<i title="${String(h).padStart(2, "0")}:00 · ${dur(v)}" style="height:${Math.max(4, (v / mx) * 100)}%;opacity:${v ? 1 : .25}"></i>`).join("") +
      `<div class="hx"><span>0</span><span>6</span><span>12</span><span>18</span><span>24</span></div>`;
    const set = new Set(c.daily || []), cells = [];
    for (let i = 59; i >= 0; i--) {
      const t = new Date(Date.now() - i * 86400000), k = t.toISOString().slice(0, 10);
      cells.push(`<i class="${set.has(k) ? "on" : ""}" title="${k}"></i>`);
    }
    $("#days").innerHTML = cells.join("");
  }

  function style(d) {
    const c = d.career, avg = d.server_avg || {};
    if (!c) return;
    const rows = [["spin", c.spins, "spins"], ["off", c.offs, "offs"], ["lock", c.locks, "locks"], ["roll", c.rolls, "rolls"], ["hit", c.impacts, "impacts"]];
    if (c.km < 2) { $("#style").innerHTML = '<div class="empty">The driving style shows up after the first couple of kilometres.</div>'; return; }
    $("#style").innerHTML = rows.map(([k, n, ak]) => {
      const ev = EVENTS[k], mine = (n * 100) / c.km, ref = avg[ak];
      const top = Math.max(mine, ref || 0, 0.1) * 1.15;
      const vs = ref ? (mine <= ref * 0.8 ? "better" : mine >= ref * 1.25 ? "worse" : "same") : "";
      const vsTxt = { better: "less than average", worse: "more than average", same: "about average" }[vs] || "";
      return `<div class="sty" title="${esc(ev.hint)}">
        <div class="sty-h"><i style="background:${ev.color}"></i><b>${ev.plural}</b><span class="num">${n}</span>
          <span class="sty-r num">${mine.toFixed(1)} <small>/ 100 km</small></span></div>
        <div class="sty-bar"><em style="width:${(mine / top) * 100}%;background:${ev.color}"></em>${ref != null ? `<u style="left:${(ref / top) * 100}%" title="Server average ${ref} / 100 km"></u>` : ""}</div>
        ${vsTxt ? `<div class="sty-vs ${vs}">${vsTxt}</div>` : ""}</div>`;
    }).join("") + `<div class="note">The white tick marks the average of every driver on the server. Spins, lock-ups and rollovers come from the car's attitude and wheel speeds,
      off-road excursions from the dirt the game puts on the tyres.</div>`;
  }

  function garage(d) {
    const cars = (d.career && d.career.cars) || [];
    if (!cars.length) { $("#garage").innerHTML = '<div class="empty">No cars recorded yet.</div>'; return; }
    const top = cars[0].km || 1;
    $("#garage").innerHTML = cars.map((c) => `<div class="gar">
      ${carIcon(c.color, c.paint || c.car, 40)}
      <div class="gar-m"><div class="n">${esc(c.car)}</div><div class="s muted">${c.paint ? esc(c.paint) : c.color ? "custom colour" : "paint not reported"}</div>
        <div class="gar-bar"><i style="width:${Math.max(3, (c.km / top) * 100)}%;background:${c.color || "var(--blue)"}"></i></div></div>
      <div class="gar-km num">${km(c.km)}<small> km</small></div></div>`).join("");
  }

  function laps(d) {
    const show = !fr && (d.laps > 0 || d.records.length > 0);
    $("#lapsRow").classList.toggle("hide", !show);
    if (!show) return;
    $("#records").innerHTML = d.records.length ? `<table><thead><tr><th>Track / car</th><th class="r">Lap time</th><th class="c">Pos.</th><th class="r hide-sm">Date</th></tr></thead><tbody>${d.records.map((r) => `<tr class="click" data-href="/records?track=${enc(r.track)}">
      <td><div class="n">${esc(r.track)}</div><div class="s muted">${esc(r.car)}</div></td><td class="r num ${r.pos === 1 ? "best-purple" : ""}">${fmtMs(r.time_ms)}</td>
      <td class="c num">${r.pos}<span class="muted">/${r.of}</span></td><td class="r muted hide-sm">${esc(fmtDate(r.date))}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No records yet.</div>';
    const rec = d.recent;
    const okLaps = rec.filter((l) => l.valid);
    const bestMs = okLaps.length ? Math.min(...okLaps.map((l) => l.ms)) : null;
    const chrono = rec.slice().reverse();
    const lo = bestMs || (chrono.length ? Math.min(...chrono.map((l) => l.ms)) : 1), hi = lo * 1.12;
    $("#bars").innerHTML = chrono.map((l) => {
      const h = Math.max(8, Math.min(100, 100 - ((l.ms - lo) / (hi - lo)) * 85));
      return `<i class="${l.valid ? "" : "bad"}" style="height:${l.valid ? h : 30}%" title="${fmtMs(l.ms)}${l.valid ? "" : " (invalidated)"} · ${esc(l.track || "")}"></i>`;
    }).join("");
    const anySec = rec.some((l) => (l.splits || []).length > 1);
    $("#recent").innerHTML = rec.length ? `<table class="${anySec ? "" : "no-sec"}"><thead><tr><th>When</th><th class="r">Lap time</th><th class="hide-sm sec-col">Sectors</th><th class="c">Result</th></tr></thead><tbody>${rec.map((l) => `<tr>
      <td class="muted">${ago(l.ts)}<div class="small">${esc(l.track || "")} · ${esc(l.car || "")}</div></td>
      <td class="r num ${l.valid ? (l.ms === bestMs ? "best-purple" : "") : "bad"}">${fmtMs(l.ms)}</td>
      <td class="num sec hide-sm sec-col">${secText(l.splits) || '<span class="muted">–</span>'}</td>
      <td class="c">${l.valid ? '<span class="tag ok">VALID</span>' : '<span class="tag inv">INVALIDATED</span>'}</td></tr>`).join("")}</tbody></table>` : '<div class="empty">No recent laps.</div>';
  }

  let fr = false;
  async function load() {
    let d;
    try { d = await getJSON("/api/driver?name=" + enc(name)); } catch (e) { $("#sub").textContent = "Driver not found."; return; }
    fr = d.mode === "FREEROAM";
    document.body.classList.toggle("fr", fr);
    if (!fr) d.career = null;
    header(d); stats(d);
    $("#careerRow").classList.toggle("hide", !d.career);
    style(d); garage(d); activity(d); laps(d);
  }
  load();
  live.on("lap", (l) => { if (l.driver.toLowerCase() === name.toLowerCase()) setTimeout(load, 700); });
  setInterval(() => { if (!document.hidden) load(); }, 60000);
})();
