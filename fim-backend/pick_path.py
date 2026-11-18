import sys
import tkinter as tk
from tkinter import filedialog


def pick():
    mode = sys.argv[1] if len(sys.argv) > 1 else "folder"
    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)

    if mode == "file":
        selected = filedialog.askopenfilename(title="Select File to Monitor")
    else:
        selected = filedialog.askdirectory(title="Select Folder to Monitor")

    root.destroy()
    if selected:
        print(selected.replace("/", "\\"))


if __name__ == "__main__":
    pick()
