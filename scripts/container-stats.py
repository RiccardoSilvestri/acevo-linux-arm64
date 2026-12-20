#!/usr/bin/env python3
"""Host-side collector: writes per-container CPU/RAM to dashboard-data/containers.json every ~5 s."""
import json, os, re, subprocess, sys, time
OUT = sys.argv[1] if len(sys.argv) > 1 else "/home/ubuntu/docker/acevo-server-kit/dashboard-data/containers.json"
U = {"B": 1, "KiB": 1024, "MiB": 2**20, "GiB": 2**30, "kB": 1000, "MB": 1e6, "GB": 1e9}
def b(s):
    m = re.match(r"([\d.]+)\s*(\w+)", s.strip())
    return int(float(m[1]) * U.get(m[2], 1)) if m else 0
while True:
    try:
        o = subprocess.run(["docker", "stats", "--no-stream", "--format", "{{json .}}"], capture_output=True, text=True, timeout=30).stdout
        rows = []
        for ln in o.splitlines():
            j = json.loads(ln)
            rows.append({"name": j["Name"], "cpu": round(float(j["CPUPerc"].rstrip("%")), 1),
                         "mem": b(j["MemUsage"].split("/")[0]), "pids": int(j["PIDs"])})
        rows.sort(key=lambda r: -r["cpu"])
        tmp = OUT + ".tmp"
        json.dump({"t": time.time(), "c": rows}, open(tmp, "w")); os.replace(tmp, OUT)
    except Exception as e:
        print("err", e, file=sys.stderr)
    time.sleep(3)
