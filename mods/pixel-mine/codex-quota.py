"""Fetch the signed-in Codex account's usage through the local app server."""

import json
import subprocess
import threading


def read_limits():
    with subprocess.Popen(
        ["codex", "app-server", "--listen", "stdio://"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        encoding="utf-8",
        errors="replace",
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    ) as server:
        timeout = threading.Timer(12, server.kill)
        timeout.start()
        try:
            def send(message):
                server.stdin.write(json.dumps(message) + "\n")
                server.stdin.flush()

            def receive(request_id):
                for line in server.stdout:
                    try:
                        message = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    if not isinstance(message, dict):
                        continue
                    response_id = message.get("id")
                    if type(response_id) is not int or response_id != request_id:
                        continue
                    if isinstance(message.get("result"), dict):
                        return message["result"]
                    if isinstance(message.get("error"), dict):
                        return {}
                return {}

            send({"id": 0, "method": "initialize", "params": {
                "clientInfo": {"name": "pixel-mine", "version": "0.1.0"},
            }})
            if not receive(0):
                return None
            send({"method": "initialized"})
            send({"id": 1, "method": "account/rateLimits/read"})
            return receive(1).get("rateLimits")
        finally:
            timeout.cancel()
            try:
                server.stdin.close()
            except OSError:
                # The child may already have closed its end of the pipe.
                pass
            try:
                if server.poll() is None:
                    server.kill()
            finally:
                server.wait()


if __name__ == "__main__":
    try:
        limits = read_limits()
    except (OSError, ValueError):
        limits = None
    print(json.dumps(limits))
