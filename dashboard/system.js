(() => {
  const $ = s => document.querySelector(s);
  const fb = b => b >= 2**30 ? (b/2**30).toFixed(2)+" GB" : b >= 2**20 ? (b/2**20).toFixed(0)+" MB" : (b/1024).toFixed(0)+" KB";
  const fr = b => b >= 2**20 ? (b/2**20).toFixed(2)+" MB/s" : (b/1024).toFixed(1)+" KB/s";
  function draw(id, series, opt = {}) {
    const cv = $(id); if (!cv) return;
    const dpr = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w*dpr; cv.height = h*dpr;
    const g = cv.getContext("2d"); g.scale(dpr, dpr); g.clearRect(0,0,w,h);
    let max = opt.max || Math.max(1e-9, ...series.flatMap(s => s.d.filter(v => v != null)));
    if (!opt.max) max *= 1.15;
    g.strokeStyle = "rgba(255,255,255,.08)"; g.fillStyle = "rgba(255,255,255,.5)"; g.font = "10px sans-serif";
    for (let i = 0; i <= 4; i++) { const y = h - 12 - (h-18)*i/4; g.beginPath(); g.moveTo(0,y); g.lineTo(w,y); g.stroke();
      g.fillText((opt.fmt ? opt.fmt(max*i/4) : (max*i/4).toFixed(0)), 2, y-2); }
    series.forEach(s => {
      g.strokeStyle = s.c; g.lineWidth = 1.6; g.beginPath(); let st = false;
      s.d.forEach((v, i) => { if (v == null) { st = false; return; }
        const x = i/(Math.max(1,s.d.length-1))*(w-4)+2, y = h-12-(h-18)*Math.min(1,v/max);
        st ? g.lineTo(x,y) : g.moveTo(x,y); st = true; });
      g.stroke();
    });
  }
  const cls = v => v > 85 ? "#ff5d5d" : v > 60 ? "#ffb84a" : "#4aa3ff";
  async function tick() {
    let d; try { d = await (await fetch("/api/sys", {cache: "no-store"})).json(); } catch { return; }
    if (!d.t) return;
    const H = d.history || [];
    const memPct = 100*d.mem_used/d.mem_total;
    $("#v-cpu").textContent = d.cpu.toFixed(0)+"%";
    $("#v-mem").textContent = fb(d.mem_used);
    $("#b-mem").style.width = memPct+"%"; $("#b-mem").style.background = cls(memPct);
    $("#memtxt").textContent = `${memPct.toFixed(0)}% of ${fb(d.mem_total)} · cache ${fb(d.mem_cache)} · swap ${fb(d.swap_used)}/${fb(d.swap_total)}`;
    $("#nettxt").textContent = `now ↓ ${fr(d.rx)} · ↑ ${fr(d.tx)}`;
    const ace = (d.containers||[]).find(c => c.name.endsWith("-server"));
    const tiles = [["Load", d.load.join(" · ")], ["Cores", d.cores.length], ["Temp", d.temp != null ? d.temp.toFixed(0)+" °C" : "–"],
      ["Disk free", fb(d.disk_free)+" / "+fb(d.disk_total)], ["Game server", ace ? `${ace.cpu ?? 0}% CPU · ${fb(ace.mem)}` : "–"]];
    $("#sstats").innerHTML = tiles.map(t => `<div class="stat"><div class="k">${t[0]}</div><div class="v">${t[1]}</div></div>`).join("");
    $("#cores").innerHTML = d.cores.map((c,i) => `<div class="sub">core ${i} ${c}%</div><div class="bar"><i style="width:${c}%;background:${cls(c)}"></i></div>`).join("");
    draw("#g-cpu", [{d: H.map(x => x.cpu), c: "#4aa3ff"}], {max: 100, fmt: v => v.toFixed(0)+"%"});
    draw("#g-mem", [{d: H.map(x => x.mem_used/2**30), c: "#a37bff"}], {max: d.mem_total/2**30, fmt: v => v.toFixed(1)+"G"});
    draw("#g-ace", [{d: H.map(x => x.ace), c: "#3ddc97"}], {max: Math.max(100, ...H.map(x => x.ace||0))*1.0, fmt: v => v.toFixed(0)+"%"});
    draw("#g-net", [{d: H.map(x => x.rx), c: "#4aa3ff"}, {d: H.map(x => x.tx), c: "#ffb84a"}], {fmt: v => v >= 2**20 ? (v/2**20).toFixed(1)+"M" : (v/1024).toFixed(0)+"K"});
    const all = d.containers || [], mine = all.filter(c => c.name.startsWith("ace-")), oth = all.filter(c => !c.name.startsWith("ace-"));
    const sum = (l, k) => l.reduce((a, c) => a + (c[k] || 0), 0);
    const hostCpu = d.cpu * d.cores.length;              // % of one core, whole host
    const procCpu = Math.max(0, hostCpu - sum(all, "cpu"));
    const procMem = Math.max(0, d.mem_used - sum(all, "mem"));
    const row = (n, c, m, p) => `<tr><td>${n}</td><td>${c}</td><td>${fb(m)}</td><td>${p}</td></tr>`;
    $("#ct").innerHTML = "<tr><th>Container</th><th>CPU %</th><th>Memory</th><th>PIDs</th></tr>" +
      mine.map(c => row(c.name, c.cpu ?? "–", c.mem, c.pids ?? "–")).join("") +
      row("Other docker (" + oth.length + ")", sum(oth, "cpu").toFixed(1), sum(oth, "mem"), sum(oth, "pids")) +
      row("Other processes (host)", procCpu.toFixed(1), procMem, "–");
  }
  tick(); setInterval(tick, 2000);
})();
