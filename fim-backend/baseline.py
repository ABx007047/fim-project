import os
import json

from hash_utils import calculate_hash
from config import MONITORED_FOLDER, BASELINE_FILE


def create_baseline():
    baseline = {}

    for root, dirs, files in os.walk(MONITORED_FOLDER):

        for filename in files:

            filepath = os.path.join(root, filename)

            file_hash = calculate_hash(filepath)

            if file_hash:
                baseline[filepath] = file_hash

    with open(BASELINE_FILE, "w") as file:
        json.dump(baseline, file, indent=4)

    print("================================")
    print("   BASELINE CREATED SUCCESSFULLY")
    print("================================")
    print(f"Files recorded: {len(baseline)}")


if __name__ == "__main__":
    create_baseline()