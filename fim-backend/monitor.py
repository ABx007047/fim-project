import os
import json
import time
import logging

from watchdog.observers import Observer
from watchdog.events import FileSystemEventHandler

from hash_utils import calculate_hash
from alerts import send_alert
from config import (
    MONITORED_FOLDER,
    BASELINE_FILE,
    LOG_FILE,
    IGNORED_EXTENSIONS
)


# -----------------------------
# Logging Configuration
# -----------------------------

logging.basicConfig(
    filename=LOG_FILE,
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)


# -----------------------------
# Load Baseline
# -----------------------------

if not os.path.exists(BASELINE_FILE):
    print("ERROR: baseline.json not found.")
    print("Run baseline.py first.")
    exit()

with open(BASELINE_FILE, "r") as file:
    baseline = json.load(file)


# -----------------------------
# Helper Function
# -----------------------------

def should_ignore(filepath):

    extension = os.path.splitext(filepath)[1].lower()

    return extension in IGNORED_EXTENSIONS


# -----------------------------
# File Event Handler
# -----------------------------

class IntegrityHandler(FileSystemEventHandler):

    # -------------------------
    # File Created
    # -------------------------

    def on_created(self, event):

        if event.is_directory:
            return

        if should_ignore(event.src_path):
            return

        print(f"\n[ALERT] New file detected:")
        print(event.src_path)

        logging.warning(
            f"FILE CREATED: {event.src_path}"
        )

        send_alert(
            "File Integrity Alert",
            f"New file created:\n{event.src_path}"
        )


    # -------------------------
    # File Modified
    # -------------------------

    def on_modified(self, event):

        if event.is_directory:
            return

        if should_ignore(event.src_path):
            return

        new_hash = calculate_hash(event.src_path)

        if new_hash is None:
            return

        old_hash = baseline.get(event.src_path)

        # Existing file
        if old_hash:

            if old_hash != new_hash:

                print("\n[ALERT] File modified!")
                print(event.src_path)

                logging.warning(
                    f"FILE MODIFIED: {event.src_path}"
                )

                send_alert(
                    "File Integrity Alert",
                    f"File modified:\n{event.src_path}"
                )

        else:

            print("\n[ALERT] Unknown file modified!")
            print(event.src_path)

            logging.warning(
                f"UNKNOWN FILE MODIFIED: {event.src_path}"
            )

            send_alert(
                "File Integrity Alert",
                f"Unknown file modified:\n{event.src_path}"
            )


    # -------------------------
    # File Deleted
    # -------------------------

    def on_deleted(self, event):

        if event.is_directory:
            return

        if should_ignore(event.src_path):
            return

        print("\n[ALERT] File deleted!")
        print(event.src_path)

        logging.warning(
            f"FILE DELETED: {event.src_path}"
        )

        send_alert(
            "File Integrity Alert",
            f"File deleted:\n{event.src_path}"
        )


    # -------------------------
    # File Renamed
    # -------------------------

    def on_moved(self, event):

        if event.is_directory:
            return

        if should_ignore(event.src_path):
            return

        print("\n[ALERT] File renamed!")
        print(f"Old: {event.src_path}")
        print(f"New: {event.dest_path}")

        logging.warning(
            f"FILE RENAMED: {event.src_path} -> {event.dest_path}"
        )

        send_alert(
            "File Integrity Alert",
            f"File renamed:\n{event.src_path}\n→\n{event.dest_path}"
        )


# -----------------------------
# Start Monitoring
# -----------------------------

event_handler = IntegrityHandler()

observer = Observer()

observer.schedule(
    event_handler,
    MONITORED_FOLDER,
    recursive=True
)

observer.start()

print("========================================")
print("     FILE INTEGRITY MONITOR")
print("========================================")
print(f"Monitoring folder: {MONITORED_FOLDER}")
print("Status: ACTIVE")
print("\nPress CTRL + C to stop monitoring.")

try:

    while True:
        time.sleep(1)

except KeyboardInterrupt:

    print("\nStopping monitor...")

    observer.stop()

observer.join()

print("Monitor stopped.")