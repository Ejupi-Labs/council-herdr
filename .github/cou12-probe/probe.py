"""One-shot infrastructure probe. Does not submit or recover Council continuations."""
import json
import os
from pathlib import Path
import socket
import struct
import subprocess
import sys

SCRIPT = str(Path(__file__).resolve())
PY = sys.executable


def command(args, **kwargs):
    return subprocess.run(args, text=True, capture_output=True, timeout=20, **kwargs)


def send(path, body):
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as client:
        client.sendto(json.dumps(body).encode(), path)


def receive(listener):
    return json.loads(listener.recv(8192))


def worker(receiver, node, cli, project, unit):
    # A read of the installed engine verifies the package path can run under the manager.
    result = command([node, cli, "work-item", "list"], cwd=project)
    invocation = os.environ.get("INVOCATION_ID", "")
    send(receiver, {"event": "manager_startup", "pid": os.getpid(),
                    "invocation": invocation, "unit": unit, "installed_cli_exit": result.returncode})
    # The process manager sends the owned failure and later stop.
    import signal
    signal.pause()


def test_manager(root, node, cli):
    directory = os.environ["COU12_SYSTEMD_DIR"]
    bus = f"{directory}/bus"
    env = dict(os.environ, XDG_RUNTIME_DIR=directory, DBUS_SESSION_BUS_ADDRESS=f"unix:path={bus}")
    result = {"user_bus_present": Path(bus).is_socket(), "events": []}
    unit = "cou12-recon-" + root.name.split(".")[-1].lower()
    control = ["systemctl", "--user"]
    preflight = command(control + ["show-environment"], env=env)
    result["user_bus_exit"] = preflight.returncode
    if preflight.returncode:
        reason = next((line for line in preflight.stderr.splitlines() if line), "")
        result.update(outcome="blocked_user_manager", error=reason[:180])
        return result
    receiver = str(root / "mgr.sock")
    with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as listener:
        listener.bind(receiver)
        listener.settimeout(15)
        try:
            registration = command(["systemd-run", "--user", f"--unit={unit}", "--quiet",
                                    "--property=Restart=on-failure", "--property=RestartSec=0",
                                    PY, SCRIPT, "worker", receiver, node, cli, str(root / "project"), unit], env=env)
            if registration.returncode:
                result.update(outcome="blocked_registration", error=registration.stderr.strip()[:180])
                return result
            first = receive(listener)
            result["events"].append(first)
            status = command(control + ["show", unit, "--property=MainPID", "--value"], env=env)
            if status.returncode or status.stdout.strip() != str(first["pid"]):
                raise RuntimeError("first invocation missing MainPID")
            killed = command(control + ["kill", "--kill-whom=main", "--signal=SIGKILL", unit], env=env)
            if killed.returncode:
                raise RuntimeError("could not end the owned first invocation")
            second = receive(listener)
            result["events"].append(second)
            status = command(control + ["show", unit, "--property=NRestarts,MainPID", "--value"], env=env)
            if (status.returncode or str(second["pid"]) not in status.stdout.splitlines() or
                    "1" not in status.stdout.splitlines() or first["pid"] == second["pid"] or
                    not first["invocation"] or first["invocation"] == second["invocation"] or
                    first["installed_cli_exit"] or second["installed_cli_exit"]):
                raise RuntimeError("restart or installed CLI evidence mismatch")
            result.update(outcome="pass_manager_prerequisite", restarts=1)
        except (OSError, RuntimeError, ValueError) as exc:
            result.update(outcome="blocked", error=type(exc).__name__ + ": " + str(exc)[:130])
        finally:
            stopped = command(control + ["stop", unit], env=env)
            after = command(control + ["show", unit, "--property=LoadState,ActiveState,MainPID,FragmentPath"], env=env)
            values = dict(line.split("=", 1) for line in after.stdout.splitlines() if "=" in line)
            pids_gone = all(not Path(f"/proc/{event['pid']}").exists() for event in result["events"])
            result.update(cleanup_exit=stopped.returncode, after_stop=values, pids_gone=pids_gone)
            if (result["outcome"] == "pass_manager_prerequisite" and
                    (stopped.returncode or values.get("LoadState") != "not-found" or
                     values.get("ActiveState") != "inactive" or values.get("MainPID", "0") != "0" or
                     values.get("FragmentPath") or not pids_gone)):
                result["outcome"] = "cleanup_unconfirmed"
    return result


def proc(pid):
    # Parse the fields after the parenthesized command, which can contain spaces.
    _, rest = Path(f"/proc/{pid}/stat").read_text().rsplit(") ", 1)
    fields = rest.split()
    return {"pid": pid, "ppid": int(fields[1]), "start_ticks": int(fields[19])}


def connect_peer(path, declared):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as peer:
        peer.settimeout(18)
        peer.connect(path)
        peer.sendall(f"{declared}\n".encode())
        if peer.recv(1) != b"1":
            raise RuntimeError("observer did not release peer")


def observe_peer(listener):
    peer, _ = listener.accept()
    peer.settimeout(15)
    raw = peer.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, struct.calcsize("3i"))
    pid, uid, _ = struct.unpack("3i", raw)
    declared = int(peer.makefile("rb").readline(30))
    actual = proc(pid)
    return peer, dict(actual, same_uid=uid == os.getuid(), declared_parent=declared)


def test_core(root, hc):
    result = {}
    receiver = str(root / "peer.sock")
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as listener:
        listener.bind(receiver)
        listener.listen(2)
        listener.settimeout(17)
        launched = command([hc, "run", "--bg", "--json", "--name", "cou12-peer", "--cwd",
                            str(root / "project"), "--", PY, SCRIPT, "model", receiver])
        result["core_launch_exit"] = launched.returncode
        if launched.returncode:
            result["outcome"] = "blocked_core_launch"
            return result
        address = json.loads(launched.stdout)["address"]
        peer, child = observe_peer(listener)
        with peer:
            model = proc(child["ppid"])
            live = command([hc, "get", address])
            terminal = json.loads(live.stdout)
            result["core"] = {key: terminal.get(key) for key in ("address", "pid", "created_ms", "state", "turn")}
            result["model"] = model
            result["expected_stdio_child"] = child
            with subprocess.Popen([PY, SCRIPT, "peer", receiver, str(model["pid"])]) as fake:
                other, observed = observe_peer(listener)
                with other:
                    result["outside_peer"] = observed
                    other.sendall(b"1")
                if fake.wait(timeout=12):
                    raise RuntimeError("outside peer did not exit")
            peer.sendall(b"1")
        waited = command([hc, "wait", "--json", address, "--timeout", "12"])
        wait = json.loads(waited.stdout)
        result["wait"] = {key: wait.get(key) for key in ("ended", "reason", "exit_code")}
        ended = wait.get("ended") is True and wait.get("reason") == "exit" and wait.get("exit_code") == 0
        result["model_pid_absent"] = not Path(f"/proc/{model['pid']}").exists()
        result["owned_terminal_removed"] = ended and command([hc, "rm", address]).returncode == 0
        passed = (live.returncode == 0 and terminal.get("state") == "live" and
                  model["pid"] == terminal.get("pid") and isinstance(terminal.get("created_ms"), int) and
                  child["pid"] != model["pid"] and child["same_uid"] and observed["same_uid"] and
                  child["declared_parent"] == observed["declared_parent"] == model["pid"] and
                  observed["ppid"] != model["pid"] and ended and result["model_pid_absent"] and
                  result["owned_terminal_removed"])
        result["outcome"] = "pass_peer_prerequisite" if passed else "identity_or_exit_unconfirmed"
    return result


def main(root, evidence, node, cli, hc, core_started):
    def record(name, probe):
        try:
            data = probe()
        except (OSError, RuntimeError, ValueError, KeyError, subprocess.TimeoutExpired) as exc:
            data = {"outcome": "blocked", "error_type": type(exc).__name__}
        (evidence / f"{name}.json").write_text(json.dumps(data, indent=2) + "\n")
        return data["outcome"]

    startup = record("manager", lambda: test_manager(root, node, cli))
    peer = record("peer", lambda: test_core(root, hc) if core_started == "1" else {"outcome": "blocked_core"})
    with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as summary:
        summary.write(f"## COU-12 prerequisites only\n\n- Lifecycle primitive: `{startup}`\n"
                      f"- Peer primitive: `{peer}`\n- G1 and G2 product gates: not exercised\n")
    print(f"lifecycle={startup} peer={peer} product_g1_g2=not_exercised")


if __name__ == "__main__":
    if sys.argv[1] == "worker":
        worker(*sys.argv[2:])
    elif sys.argv[1] == "model":
        # stdio-like subprocess launched by the model stand-in, not by Core directly.
        raise SystemExit(subprocess.call([PY, SCRIPT, "peer", sys.argv[2], str(os.getpid())]))
    elif sys.argv[1] == "peer":
        connect_peer(sys.argv[2], int(sys.argv[3]))
    else:
        main(Path(sys.argv[1]), Path(sys.argv[2]), *sys.argv[3:])
