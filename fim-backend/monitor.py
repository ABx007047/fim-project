import os
import json
import time
import logging

from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

from hash_utils import calculate_hash
from alerts import send_alert
from baseline import create_baseline, load_targets, TARGETS_FILE
from config import BASELINE_FILE, LOG_FILE, IGNORED_EXTENSIONS

EXCLUSIONS_FILE = "exclusions.json"
STATE_FILE = "monitor_state.json"

logging.basicConfig(
    filename=LOG_FILE,
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)

load_targets()
if not os.path.exists(BASELINE_FILE):
    create_baseline()


def load_baseline():
    if not os.path.exists(BASELINE_FILE):
        return {}
    with open(BASELINE_FILE, "r") as file:
        try:
            return json.load(file)
        except json.JSONDecodeError:
            return {}


def load_exclusions():
    if not os.path.exists(EXCLUSIONS_FILE):
        return list(IGNORED_EXTENSIONS)
    with open(EXCLUSIONS_FILE, "r") as f:
        try:
            data = json.load(f)
            return data if isinstance(data, list) else list(IGNORED_EXTENSIONS)
        except json.JSONDecodeError:
            return list(IGNORED_EXTENSIONS)


def is_monitoring_active():
    if not os.path.exists(STATE_FILE):
        return True
    with open(STATE_FILE, "r") as f:
        try:
            return bool(json.load(f).get("active", True))
        except json.JSONDecodeError:
            return True


baseline = load_baseline()
current_hashes = dict(baseline)
active_targets = [os.path.abspath(t) for t in load_targets()]
exclusions = load_exclusions()

last_alert_time = {}
DEBOUNCE_SECONDS = 1.5


def is_debounced(filepath, event_type):
    key = (filepath, event_type)
    now = time.time()
    if key in last_alert_time and (now - last_alert_time[key]) < DEBOUNCE_SECONDS:
        return True
    last_alert_time[key] = now
    return False


def should_ignore(filepath):
    lower_path = filepath.lower()
    filename = os.path.basename(lower_path)
    ext = os.path.splitext(lower_path)[1]
    for rule in exclusions:
        r = rule.lower().strip()
        if not r:
            continue
        if r.startswith(".") and ext == r:
            return True
        if filename.startswith(r) or r in lower_path:
            return True
    return False


def is_path_tracked(filepath):
    abs_path = os.path.abspath(filepath)
    for target in active_targets:
        if os.path.isfile(target) and abs_path == target:
            return True
        if os.path.isdir(target):
            try:
                if os.path.commonpath([abs_path, target]) == target:
                    return True
            except ValueError:
                continue
    return False


class IntegrityHandler(FileSystemEventHandler):

    def on_created(self, event):
        if event.is_directory or not is_monitoring_active():
            return
        abs_path = os.path.abspath(event.src_path)
        if not is_path_tracked(abs_path) or should_ignore(abs_path):
            return
        if is_debounced(abs_path, "created"):
            return

        new_hash = calculate_hash(abs_path)
        if new_hash:
            current_hashes[abs_path] = new_hash

        print(f"\n[ALERT] New file detected:\n{abs_path}")
        logging.warning(f"FILE CREATED: {abs_path} | HASH: {new_hash or 'N/A'}")
        send_alert("File Integrity Alert", f"New file created:\n{abs_path}")

    def on_modified(self, event):
        if event.is_directory or not is_monitoring_active():
            return
        abs_path = os.path.abspath(event.src_path)
        if not is_path_tracked(abs_path) or should_ignore(abs_path):
            return

        new_hash = calculate_hash(abs_path)
        if new_hash is None:
            return

        last_known_hash = current_hashes.get(abs_path)
        if last_known_hash == new_hash:
            return

        if is_debounced(abs_path, "modified"):
            return

        current_hashes[abs_path] = new_hash

        if abs_path in baseline:
            print(f"\n[ALERT] File modified!\n{abs_path}")
            logging.warning(f"FILE MODIFIED: {abs_path} | HASH: {new_hash}")
            send_alert("File Integrity Alert", f"File modified:\n{abs_path}")
        else:
            print(f"\n[ALERT] Unknown file modified!\n{abs_path}")
            logging.warning(f"UNKNOWN FILE MODIFIED: {abs_path} | HASH: {new_hash}")
            send_alert("File Integrity Alert", f"Unknown file modified:\n{abs_path}")

    def on_deleted(self, event):
        if event.is_directory or not is_monitoring_active():
            return
        abs_path = os.path.abspath(event.src_path)
        if not is_path_tracked(abs_path) or should_ignore(abs_path):
            return
        if is_debounced(abs_path, "deleted"):
            return

        current_hashes.pop(abs_path, None)

        print(f"\n[ALERT] File deleted!\n{abs_path}")
        logging.warning(f"FILE DELETED: {abs_path} | HASH: REMOVED")
        send_alert("File Integrity Alert", f"File deleted:\n{abs_path}")

    def on_moved(self, event):
        if event.is_directory or not is_monitoring_active():
            return
        abs_src = os.path.abspath(event.src_path)
        abs_dest = os.path.abspath(event.dest_path)
        if not (is_path_tracked(abs_src) or is_path_tracked(abs_dest)):
            return
        if should_ignore(abs_src) or is_debounced(abs_src, "moved"):
            return

        moved_hash = current_hashes.pop(abs_src, None) or calculate_hash(abs_dest)
        if moved_hash:
            current_hashes[abs_dest] = moved_hash

        print(f"\n[ALERT] File renamed!\nOld: {abs_src}\nNew: {abs_dest}")
        logging.warning(f"FILE RENAMED: {abs_src} -> {abs_dest} | HASH: {moved_hash or 'N/A'}")
        send_alert("File Integrity Alert", f"File renamed:\n{abs_src}\n→\n{abs_dest}")


observer = Observer()
event_handler = IntegrityHandler()
scheduled_watches = {}


def sync_watches():
    global active_targets, baseline, current_hashes, exclusions
    active_targets = [os.path.abspath(t) for t in load_targets()]
    baseline = load_baseline()
    current_hashes = dict(baseline)
    exclusions = load_exclusions()

    desired_dirs = set()
    for target in active_targets:
        if not os.path.exists(target):
            continue
        if os.path.isfile(target):
            desired_dirs.add(os.path.dirname(target))
        elif os.path.isdir(target):
            desired_dirs.add(target)

    for watched_dir in list(scheduled_watches.keys()):
        if watched_dir not in desired_dirs:
            observer.unschedule(scheduled_watches.pop(watched_dir))
            print(f"[INFO] Stopped watching: {watched_dir}")

    for d in desired_dirs:
        if d not in scheduled_watches and os.path.exists(d):
            is_recursive = any(
                os.path.isdir(t) and os.path.abspath(t) == d for t in active_targets
            )
            scheduled_watches[d] = observer.schedule(
                event_handler, d, recursive=is_recursive
            )
            print(f"[INFO] Now watching: {d}")


sync_watches()
observer.start()

print("========================================")
print("     FILE INTEGRITY MONITOR")
print("========================================")
print(f"Active Targets: {len(active_targets)}")
print("Status: ACTIVE (Hot-Reload + Debounce Enabled)")
print("\nPress CTRL + C to stop monitoring.")

last_targets_mtime = os.path.getmtime(TARGETS_FILE) if os.path.exists(TARGETS_FILE) else 0
last_baseline_mtime = os.path.getmtime(BASELINE_FILE) if os.path.exists(BASELINE_FILE) else 0
last_exclusions_mtime = os.path.getmtime(EXCLUSIONS_FILE) if os.path.exists(EXCLUSIONS_FILE) else 0

try:
    while True:
        time.sleep(1)
        t_mtime = os.path.getmtime(TARGETS_FILE) if os.path.exists(TARGETS_FILE) else 0
        b_mtime = os.path.getmtime(BASELINE_FILE) if os.path.exists(BASELINE_FILE) else 0
        e_mtime = os.path.getmtime(EXCLUSIONS_FILE) if os.path.exists(EXCLUSIONS_FILE) else 0

        if (
            t_mtime != last_targets_mtime
            or b_mtime != last_baseline_mtime
            or e_mtime != last_exclusions_mtime
        ):
            last_targets_mtime = t_mtime
            last_baseline_mtime = b_mtime
            last_exclusions_mtime = e_mtime
            print("\n[SYNC] Configuration changed — reloading targets, exclusions, and baseline...")
            sync_watches()

except KeyboardInterrupt:
    print("\nStopping monitor...")
    observer.stop()

observer.join()
print("Monitor stopped.")
