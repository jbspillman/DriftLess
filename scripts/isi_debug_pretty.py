#!/usr/bin/env python3
"""Pretty-print `isi --debug` REST traces: method, path, args, body, response code.

Usage:
    isi --debug <command> > trace.log 2>&1   # capture on the OneFS node, no PTY wrapping
    python isi_debug_pretty.py trace.log
    # or pipe:  cat trace.log | python isi_debug_pretty.py
"""
import ast
import json
import re
import sys

REQ_RE = re.compile(
    r">>>(?P<method>\w+)\s+(?P<path>\[.*?\])\s*\n"
    r"[^\n]*?args=(?P<args>\{.*?\})\s*\n"
    r"\s*body=(?P<body>.*?)\n(?=\d{4}-\d{2}-\d{2}|\Z)",
    re.DOTALL,
)
RESP_RE = re.compile(
    r"<<<\((?P<status>\d+),\s*(?P<headers>\{.*?\}),\s*(?P<body>b'.*?')\)\n",
    re.DOTALL,
)


def pretty_body(raw):
    """raw is already a python literal (dict/str/None) or decoded JSON text."""
    if raw is None or raw == {} or raw == "":
        return "(empty)"
    if isinstance(raw, (dict, list)):
        return json.dumps(raw, indent=2)
    return str(raw)


def parse(text):
    requests = [
        {
            "method": m["method"],
            "path": "/" + "/".join(ast.literal_eval(m["path"])),
            "args": ast.literal_eval(m["args"]),
            "body": ast.literal_eval(m["body"]) if m["body"].strip() not in ("", "{}") else {},
        }
        for m in REQ_RE.finditer(text)
    ]
    responses = []
    for m in RESP_RE.finditer(text):
        status = int(m["status"])
        headers = ast.literal_eval(m["headers"])
        raw_bytes = ast.literal_eval(m["body"])
        decoded = raw_bytes.decode("utf-8", "replace").strip()
        try:
            body = json.loads(decoded) if decoded else None
        except json.JSONDecodeError:
            body = decoded or None
        responses.append({"status": status, "headers": headers, "body": body})

    pairs = list(zip(requests, responses))
    if len(requests) != len(responses):
        sys.stderr.write(
            f"warning: {len(requests)} requests but {len(responses)} responses - "
            "showing matched pairs only\n"
        )
    return pairs


def indent(text, prefix="    "):
    return "\n".join(prefix + line for line in text.splitlines())


def render(pairs):
    out = []
    for req, resp in pairs:
        out.append(f"--> {req['method']} {req['path']}")
        if req["args"]:
            out.append(indent(f"args: {json.dumps(req['args'], indent=2)}"))
        if req["body"]:
            out.append(indent(f"body: {pretty_body(req['body'])}"))
        status_label = resp["headers"].get("status", str(resp["status"]))
        out.append(f"<-- {status_label}")
        if resp["body"]:
            out.append(indent(pretty_body(resp["body"])))
        out.append("")
    return "\n".join(out)


def main():
    text = sys.stdin.read() if len(sys.argv) < 2 else open(sys.argv[1], encoding="utf-8").read()
    print(render(parse(text)))


if __name__ == "__main__":
    main()
