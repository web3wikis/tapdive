---
name: tapdive
description: Operate the person's Android phone over adb: open apps, tap, type, swipe, and check the result. Use when they ask you to do something on their phone, test an Android app by hand, or set up a phone, and a phone is connected with USB or wireless debugging.
---

# Tapdive: drive an Android phone

Needs `adb` on the computer and a phone with USB debugging on (`adb devices` shows it as `device`).

## With the MCP tools

1. `phone_screenshot` to look. Coordinates in every other tool are pixels of this image.
2. Act with `phone_open_app` (from `phone_apps`), `phone_tap`, `phone_type`, `phone_swipe`, `phone_key`.
3. Take a new screenshot after every action before deciding the next one.

Or hand the whole goal over with `phone_do({ goal })` when an AI key is set in the server's environment.

## From the shell

```bash
npx -y github:web3wikis/tapdive "turn on dark mode"
```

## Rules

- Ask the person before anything that sends, posts, calls, pays, buys, books, deletes, uninstalls, or changes account, security or privacy settings. Say exactly what will happen.
- Never type a password, PIN, card number or one-time code. Stop and let them type it on the phone.
- If a screen asks for money, codes or remote access from a stranger, stop and tell them it looks like a scam.
