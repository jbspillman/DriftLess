"""Dev-only tool for running real CLI commands over SSH against Engineering's
lab/UAT simulators, to verify CLI syntax before encoding it into DriftLess
settings' cli_get_template/cli_set_template fields - the CLI-side companion
to sim_probe.py (REST).

Same scope boundary as sim_probe.py: not part of the DriftLess application,
never imported by it, and only ever pointed at Engineering's own sandboxes
(see docs/architecture.md and the project's standing scope boundary).

On OneFS, `isi --debug <command>` prints the real REST call(s) the CLI makes
under the hood - --debug inserts that automatically so you get CLI syntax
and its backing API path in one shot.

Usage:
    python scripts/sim_ssh_probe.py --list
    python scripts/sim_ssh_probe.py onefs910 "isi services nfs"
    python scripts/sim_ssh_probe.py onefs910 "isi smb settings zone view" --debug
    python scripts/sim_ssh_probe.py ontap-910 "vserver nfs show -vserver ontap-910p"
"""

import argparse
import sys

import paramiko

from _sims import find_sim, load_sims
from isi_debug_pretty import parse as parse_isi_debug
from isi_debug_pretty import render as render_isi_debug


def run_command(sim: dict, command: str, timeout: int = 20) -> tuple[str, str, int]:
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    try:
        client.connect(
            sim["management_ip"],
            username=sim["username"],
            password=sim["password"],
            timeout=timeout,
            look_for_keys=False,
            allow_agent=False,
        )
        _stdin, stdout, stderr = client.exec_command(command, timeout=timeout)
        out = stdout.read().decode(errors="replace")
        err = stderr.read().decode(errors="replace")
        exit_code = stdout.channel.recv_exit_status()
        return out, err, exit_code
    finally:
        client.close()


def _apply_debug(command: str, vendor: str) -> str:
    if vendor != "dell":
        return command
    stripped = command.strip()
    if stripped.startswith("isi --debug "):
        return command
    if stripped.startswith("isi "):
        return "isi --debug " + stripped[len("isi ") :]
    return command


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("cluster", nargs="?", help="Simulator name from docs/.env")
    parser.add_argument("command", nargs="?", help="CLI command to run over SSH")
    parser.add_argument(
        "--debug",
        action="store_true",
        help="OneFS only - insert `isi --debug` to also print the real REST call(s) backing the command",
    )
    parser.add_argument("--list", action="store_true", help="List configured simulators and exit")
    parser.add_argument(
        "--raw",
        action="store_true",
        help="With --debug, print the unparsed isi --debug output instead of the pretty-printed trace",
    )
    args = parser.parse_args()

    sims = load_sims()
    if args.list or not args.cluster:
        for sim in sims:
            print(f"{sim['cluster']}: {sim['vendor']} {sim['version']} - {sim['management_ip']}")
        return

    if not args.command:
        parser.error("command is required unless --list is given")

    sim = find_sim(sims, args.cluster)
    command = _apply_debug(args.command, sim["vendor"]) if args.debug else args.command

    print(f"-> ssh {sim['username']}@{sim['management_ip']}: {command}", file=sys.stderr)
    out, err, code = run_command(sim, command)
    if out:
        print(out, end="")
    # OneFS writes the `isi --debug` REST trace to stderr, not stdout.
    pairs = [] if args.raw or not args.debug else _try_parse_isi_debug(err)
    if pairs:
        print(render_isi_debug(pairs))
    elif err:
        print(err, end="", file=sys.stderr)
    sys.exit(code)


def _try_parse_isi_debug(out: str) -> list:
    try:
        return parse_isi_debug(out)
    except (SyntaxError, ValueError):
        # --debug output didn't match the expected rest.py format (e.g. OneFS
        # changed its log format) - fall back to printing it raw.
        return []


if __name__ == "__main__":
    main()
