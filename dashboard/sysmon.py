"""Live host/container metrics for the dashboard (stdlib only, background sampler)."""
import http.client, json, os, socket, threading, time
from collections import deque

HIST = 900          # samples kept (2 s each = 30 min)
INTERVAL = 2.0
DOCKER_SOCK = "/var/run/docker.sock"
_lock = threading.Lock()
_hist = deque(maxlen=HIST)
_latest = {}
_started = [False]


class _UnixConn(http.client.HTTPConnection):
    def __init__(self, path):
        super().__init__("localhost", timeout=4)
        self._p = path

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(4)
        self.sock.connect(self._p)


def _docker(path):
    c = _UnixConn(DOCKER_SOCK)
    try:
        c.request("GET", path)
        r = c.getresponse()
        return json.loads(r.read() or b"null") if r.status == 200 else None
    finally:
        c.close()


def _cpu_times():
    with open("/proc/stat") as f:
        out = {}
        for ln in f:
            if ln.startswith("cpu"):
                p = ln.split()
                v = [int(x) for x in p[1:9]]
                out[p[0]] = (sum(v), v[3] + v[4])   # total, idle+iowait
        return out


def _meminfo():
    m = {}
    with open("/proc/meminfo") as f:
        for ln in f:
            k, v = ln.split(":")
            m[k] = int(v.split()[0]) * 1024
    return m


def _net():
    rx = tx = 0
    with open("/proc/net/dev") as f:
        for ln in list(f)[2:]:
            n, d = ln.split(":")
            n = n.strip()
            if n == "lo" or n.startswith(("docker", "br-", "veth")):
                continue
            p = d.split()
            rx += int(p[0]); tx += int(p[8])
    return rx, tx


def _temp():
    try:
        for i in range(10):
            with open(f"/sys/class/thermal/thermal_zone{i}/temp") as f:
                return int(f.read()) / 1000
    except Exception:
        return None


CSTATS_FILE = os.environ.get("CSTATS_FILE", "/dash-data/containers.json")


def _cstats(prev):
    """Per-container stats written by the host-side collector (no docker socket in this container)."""
    try:
        d = json.load(open(CSTATS_FILE))
        if time.time() - d.get("t", 0) < 30:
            return d.get("c", []), prev
    except Exception:
        pass
    return [], prev


def _loop():
    prev_cpu = _cpu_times()
    prev_net = _net()
    prev_t = time.time()
    cprev = {}
    cont = []
    last_c = 0
    while True:
        time.sleep(INTERVAL)
        try:
            now = time.time()
            cur = _cpu_times()
            cores = []
            for k in sorted((k for k in cur if k != "cpu"), key=lambda x: int(x[3:])):
                dt = cur[k][0] - prev_cpu[k][0]
                di = cur[k][1] - prev_cpu[k][1]
                cores.append(round(100 * (1 - di / dt), 1) if dt > 0 else 0.0)
            dt = cur["cpu"][0] - prev_cpu["cpu"][0]
            di = cur["cpu"][1] - prev_cpu["cpu"][1]
            total = round(100 * (1 - di / dt), 1) if dt > 0 else 0.0
            prev_cpu = cur
            mi = _meminfo()
            rx, tx = _net()
            el = max(0.1, now - prev_t)
            rxs, txs = (rx - prev_net[0]) / el, (tx - prev_net[1]) / el
            prev_net, prev_t = (rx, tx), now
            if now - last_c >= 2:
                cont, cprev = _cstats(cprev)
                last_c = now
            l1, l5, l15 = os.getloadavg()
            st = os.statvfs("/")
            snap = {
                "t": round(now, 1), "cpu": total, "cores": cores,
                "mem_total": mi["MemTotal"], "mem_used": mi["MemTotal"] - mi["MemAvailable"],
                "mem_cache": mi.get("Cached", 0) + mi.get("Buffers", 0),
                "swap_total": mi.get("SwapTotal", 0), "swap_used": mi.get("SwapTotal", 0) - mi.get("SwapFree", 0),
                "load": [round(l1, 2), round(l5, 2), round(l15, 2)],
                "rx": round(rxs), "tx": round(txs),
                "disk_total": st.f_blocks * st.f_frsize, "disk_free": st.f_bavail * st.f_frsize,
                "temp": _temp(), "containers": cont,
            }
            with _lock:
                _latest.clear(); _latest.update(snap)
                _hist.append({k: snap[k] for k in ("t", "cpu", "mem_used", "rx", "tx")} |
                             {"load": l1, "cores": cores,
                              "ace": next((c["cpu"] for c in cont if c["name"] == "ace-server"), None),
                              "ace_mem": next((c["mem"] for c in cont if c["name"] == "ace-server"), None)})
        except Exception:
            pass


def start():
    if not _started[0]:
        _started[0] = True
        threading.Thread(target=_loop, daemon=True).start()


def snapshot(history=True):
    with _lock:
        d = dict(_latest)
        if history:
            d["history"] = list(_hist)
    return d
