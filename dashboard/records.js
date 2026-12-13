(function () {
  "use strict";
  const { $, $$, esc, fmtMs, fmtSec, fmtGap, fmtDate, fmtSpeed, flag, colorOf, enc, getJSON, carIcon, cleanLabel, ago } = ACE;

  function driverRow(r, i, right) {
    const car = r.cars && r.cars[0];
    const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `<span class="num muted">${i + 1}</span>`;
    return `<tr class="click" data-href="/driver/${enc(r.name)}"><td class="pos c">${medal}</td>
      <td><div class="who">${carIcon(car && car.color, car ? (car.paint || car.car) : "", 28)}<div style="min-width:0">
        <div class="n">${flag(r.cc)}${esc(r.name)}${r.nick ? ` <span class="nick">@${esc(r.nick)}</span>` : ""}</div>
        <div class="s">${car ? esc(car.car) : ""}${r.last_seen ? ` · seen ${esc(ago(r.last_seen))}` : ""}</div></div></div></td>${right}</tr>`;
  }
  async function loadDrivers() {
    let d;
    try { d = await getJSON("/api/drivers?limit=15"); } catch (e) { return; }
    $("#drvsub").textContent = d.drivers ? `${d.drivers} driver${d.drivers === 1 ? "" : "s"} tracked` : "";
    $("#cleansub").textContent = `min. ${d.clean_min_km} km · fewer incidents per km`;
    $("#drvkm").innerHTML = d.by_km.length ? `<table class="tight"><tbody>${d.by_km.map((r, i) => driverRow(r, i,
      `<td class="r num hide-sm muted">${r.top ? r.top + " km/h" : ""}</td><td class="r num"><b>${r.km >= 10 ? Math.round(r.km).toLocaleString() : (+r.km).toFixed(1)}</b> <small class="muted">km</small></td>`)).join("")}</tbody></table>`
      : '<div class="empty">Distances appear here as drivers hit the road.</div>';
    $("#drvclean").innerHTML = d.clean.length ? `<table class="tight"><tbody>${d.clean.map((r, i) => {
      const cl = cleanLabel(r.score);
      return driverRow(r, i, `<td class="r num hide-sm muted" title="Incidents per 100 km">${r.rate} / 100 km</td>
        <td class="r"><span class="score ${cl.c}" title="${esc(cl.t)}">${r.score}</span></td>`);
    }).join("")}</tbody></table>`
      : `<div class="empty">Drivers enter this ranking after ${d.clean_min_km} km.</div>`;
  }
  loadDrivers();
  setInterval(() => { if (!document.hidden) loadDrivers(); }, 60000);
  ACE.header("records");
  const live = new ACE.Live();
  let track = new URLSearchParams(location.search).get("track") || "";
  const open = new Set();

  function applyMode(s) {
    const fr = !!(s && s.mode === "FREEROAM");
    document.body.classList.toggle("fr", fr);
    $("#lbtitle").textContent = fr ? "Free Roam records" : "Leaderboards";
    $("#lbsub").textContent = fr
      ? "Top speed set by players for each car — updates live as they drive."
      : "Valid laps only — laps with track-limit violations never count.";
    return fr;
  }

  function renderFreeroam(s) {
    const fr = s.freeroam || {};
    const rec = fr.records || {};
    const ts = rec.top_speed;
    $("#frstats").innerHTML = [
      ["Fastest ever", ts ? `${ts.kmh} km/h` : "–", ts ? `${ts.name}${ts.car ? " · " + ts.car : ""}` : ""],
      ["Roads explored", fr.explored_km != null ? `≈ ${fr.explored_km} km` : "–", ""],
      ["Distance driven", rec.total_km != null ? `≈ ${rec.total_km} km` : "–", "by everyone"],
      ["Drivers online", s.players == null ? "–" : `${s.players}${s.max_players ? " / " + s.max_players : ""}`, ""],
    ].map(([k, v, sub]) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v)}</div><div class="muted small">${esc(sub)}</div></div>`).join("");

    const cars = rec.by_car || [];
    $("#frcarsEmpty").classList.toggle("hide", cars.length > 0);
    const top = cars.length ? cars[0].kmh : 0;
    $("#frcars").innerHTML = cars.map((c, i) => {
      const pct = top ? Math.max(6, Math.round((c.kmh / top) * 100)) : 0;
      const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `<span class="num">${i + 1}</span>`;
      return `<div class="fr-rec">
        <div class="fr-rank">${medal}</div>
        <div class="fr-main">
          <div class="fr-car">${esc(c.car)}</div>
          <div class="fr-by">${flag(c.cc)}${esc(c.name)}</div>
          <div class="fr-bar"><i style="width:${pct}%"></i></div>
        </div>
        <div class="fr-kmh">${c.kmh}<small>km/h</small></div>
      </div>`;
    }).join("");
  }

  async function load() {
    const s = await getJSON("/api/status").catch(() => null);
    if (applyMode(s)) { renderFreeroam(s); return; }
    const d = await getJSON("/api/leaderboard" + (track ? "?track=" + enc(track) : ""));
    track = d.track;
    const showSec = (d.sectors || 0) > 1;
    $("#tracks").innerHTML = d.tracks.map((t) => `<span class="pill ${t === d.track ? "on" : ""}" data-t="${esc(t)}">${esc(t)}${t === d.current_track ? ' <i class="live-dot" title="current track"></i>' : ""}</span>`).join("")
      || '<span class="muted">No lap times recorded yet.</span>';
    $$("#tracks .pill").forEach((p) => p.addEventListener("click", () => { track = p.dataset.t; history.replaceState(null, "", "?track=" + enc(track)); load(); }));
    const o = d.overall;
    $("#stats").innerHTML = [
      ["Track record", o ? fmtMs(o.time_ms) : "–", o ? esc(o.driver) + " · " + esc(o.car) : ""],
      ["Drivers", d.stats.drivers_count, ""], ["Cars", d.stats.cars_count, ""], ["Times saved", d.stats.laps_saved, ""],
    ].map(([k, v, s]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div><div class="muted small">${s}</div></div>`).join("");

    const all = d.cars.flatMap((c) => c.entries);
    const best = [0, 1, 2].map((i) => Math.min(...all.map((e) => (e.splits && e.splits[i]) || Infinity)));
    const secs = (e) => !showSec ? "" : [0, 1, 2].map((i) => {
      const v = e.splits && e.splits[i];
      return `<td class="c num sec hide-sm ${v != null && best[i] === v ? "p" : ""}">${v != null ? fmtSec(v) : "–"}</td>`;
    }).join("");

    $("#cars").innerHTML = d.cars.length ? d.cars.map((c) => {
      const isOpen = open.has(c.car), lead = c.entries[0].time_ms;
      return `<div class="carblock ${isOpen ? "open" : ""}"><div class="fi click" data-c="${esc(c.car)}">
        <span class="swatch" style="background:${colorOf(c.record.driver)};height:30px"></span>
        <div class="tx"><b>${esc(c.car)}</b><small>${esc(c.record.driver)} · ${c.drivers} ${c.drivers === 1 ? "driver" : "drivers"}</small></div>
        <span class="num best-purple">${fmtMs(c.record.time_ms)}</span><span class="muted chev">${isOpen ? "▴" : "▾"}</span></div>
        ${isOpen ? `<table><tbody>${c.entries.map((e, i) => `<tr class="click" data-href="/driver/${enc(e.driver)}"><td class="pos num">${i + 1}</td><td>${esc(e.driver)}</td>
          <td class="r num">${fmtMs(e.time_ms)}</td><td class="r num muted">${i ? fmtGap(e.time_ms - lead) : "—"}</td>${secs(e)}<td class="r muted hide-sm">${esc(fmtDate(e.date))}</td></tr>`).join("")}</tbody></table>
          <div class="morelink"><a class="muted" href="/car/${enc(c.car)}?track=${enc(d.track)}">Open car leaderboard →</a></div>` : ""}</div>`;
    }).join("") : '<div class="empty">No lap times on this track.</div>';
    $$("#cars [data-c]").forEach((r) => r.addEventListener("click", () => { open.has(r.dataset.c) ? open.delete(r.dataset.c) : open.add(r.dataset.c); load(); }));

    const lead = d.top10.length ? d.top10[0].time_ms : 0;
    $("#top").innerHTML = d.top10.length ? `<table><tbody>${d.top10.map((e, i) => `<tr class="click" data-href="/driver/${enc(e.driver)}"><td class="pos num ${i < 3 ? "p" + (i + 1) : ""}">${i + 1}</td>
      <td><div class="who"><span class="swatch" style="background:${colorOf(e.driver)}"></span><div><div class="n">${esc(e.driver)}</div><div class="s">${esc(e.car)}</div></div></div></td>
      <td class="r num ${i === 0 ? "best-purple" : ""}">${fmtMs(e.time_ms)}</td><td class="r num muted hide-sm">${i ? fmtGap(e.time_ms - lead) : "—"}</td>${secs(e)}</tr>`).join("")}</tbody></table>` : '<div class="empty">—</div>';
    $("#hist").innerHTML = d.record_history.length ? d.record_history.map((h) => `<div class="fi"><span class="tm wide">${esc(fmtDate(h.date))}</span><span class="ic" style="background:var(--purple)"></span>
      <div class="tx"><b>${esc(h.driver)}</b> <span class="num">${fmtMs(h.time_ms)}</span><small>${esc(h.car)}</small></div></div>`).join("") : '<div class="empty">No record has been broken yet.</div>';
  }
  load();
  live.on("lap", (l) => { if (l.valid) setTimeout(load, 600); });
  live.on("status", (s) => { if (s && s.mode === "FREEROAM") { applyMode(s); renderFreeroam(s); } });
})();
