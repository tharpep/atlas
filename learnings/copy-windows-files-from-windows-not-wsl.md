---
title: Copy Windows files from Windows, not from WSL
status: adopted
checked: 2026-11-10
tags: [windows, wsl]
---

Copying a 70 MB folder of 417 files on a Windows drive took 81 s with `rsync` from WSL2 and 1.6 s with
`robocopy /MT:16` from Windows.

One run each. Every file crossed `/mnt/c` in the WSL case. A drive mounted with other options is
untested.

Call `robocopy.exe` or a Windows build of Node from WSL when the files live on a Windows drive.
