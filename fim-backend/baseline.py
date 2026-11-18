import os
import json

from hash_utils import calculate_hash
from config import MONITORED_FOLDER, BASELINE_FILE, IGNORED_EXTENSIONS

TARGETS_FILE = "targets.json"


def load_targets():
    if not os.path.exists(TARGETS_FILE):
        default_targets = [os.path.abspath(MONITORED_FOLDER)]
        with open(TARGETS_FILE, "w") as f:
            json.dump(default_targets, f, indent=4)
        return default_targets

    with open(TARGETS_FILE, "r") as f:
        try:
            targets = json.load(f)
            return targets if isinstance(targets, list) else []
        except json.JSONDecodeError:
            return []


def should_ignore(filepath):
    extension = os.path.splitext(filepath)[1].lower()
    return extension in IGNORED_EXTENSIONS


def create_baseline():
    baseline = {}
    targets = load_targets()

    for target in targets:
        abs_target = os.path.abspath(target)
        if not os.path.exists(abs_target):
            continue

        if os.path.isfile(abs_target):
            if not should_ignore(abs_target):
                file_hash = calculate_hash(abs_target)
                if file_hash:
                    baseline[abs_target] = file_hash

        elif os.path.isdir(abs_target):
            for root, dirs, files in os.walk(abs_target):
                for filename in files:
                    filepath = os.path.abspath(os.path.join(root, filename))
                    if should_ignore(filepath):
                        continue
                    file_hash = calculate_hash(filepath)
                    if file_hash:
                        baseline[filepath] = file_hash

    with open(BASELINE_FILE, "w") as file:
        json.dump(baseline, file, indent=4)

    print("================================")
    print("   BASELINE CREATED SUCCESSFULLY")
    print("================================")
    print(f"Targets scanned: {len(targets)}")
    print(f"Files recorded:  {len(baseline)}")


if __name__ == "__main__":
    create_baseline()
