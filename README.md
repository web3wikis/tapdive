<div align="center">

<img src="docs/img/hero.png" width="860" alt="Tapdive: say Turn on dark mode, and it opens Settings, taps Display and turns on Dark theme on an Android phone">

# Tapdive

### The open-source Skydive for your Android phone. Talk, it taps.

Say what you want. Tapdive looks at your phone's screen, taps, types and scrolls until it's done,<br>
and stops to ask before anything is sent, paid or deleted. No app on the phone. One command on your computer.

[**Website**](https://web3wikis.github.io/tapdive/) &nbsp;·&nbsp; [**Quick start**](#quick-start) &nbsp;·&nbsp; [Let your coding agent drive the phone](#let-your-coding-agent-drive-the-phone-mcp) &nbsp;·&nbsp; [How it works](#how-it-works) &nbsp;·&nbsp; [Safety](#safety)

[![MIT license](https://img.shields.io/badge/license-MIT-ffd400?style=flat-square)](LICENSE)
![Android](https://img.shields.io/badge/Android-any%20phone%20with%20USB%20debugging-2bd576?style=flat-square)
![Free to start](https://img.shields.io/badge/cost-free%20with%20Gemini-2bd576?style=flat-square)
![Models](https://img.shields.io/badge/models-Gemini%20·%20GPT%20·%20Claude%20·%20Groq%20·%20Ollama-8a93a3?style=flat-square)
![MCP](https://img.shields.io/badge/MCP-8%20phone%20tools-7c5cff?style=flat-square)
![Dependencies](https://img.shields.io/badge/dependencies-0-8a93a3?style=flat-square)

</div>

---

OpenAI Skydive, [Freefall](https://github.com/walidboulanouar/freefall), [OpenSky](https://github.com/saadkamal/opensky) and [DeskDive](https://github.com/lymvista/DeskDive) let you talk to your **computer** and watch it click. Your phone is where most of life happens, and it's the one screen none of them drive.

Tapdive does. Plug in your Android phone (or pair it over Wi-Fi), run one command, and say:

- *"Turn on dark mode and set the brightness to half"*
- *"Set an alarm for 6:30 tomorrow called gym"*
- *"Find a coffee shop near me in Maps and start directions"*
- *"Open Spotify and play my Discover Weekly"*
- *"Message Sam on WhatsApp that I'm running ten minutes late"* (it asks before it hits send)

It shows every step on your computer, with the phone's screen mirrored and the tap drawn on it, and reads each step out loud.

## Quick start

```bash
# 1. On the phone: Settings > About phone > tap "Build number" 7 times,
#    then Settings > Developer options > turn on USB debugging. Plug it in, tap Allow.
# 2. A free AI key: https://aistudio.google.com/apikey (Google account, no card)
export GEMINI_API_KEY=your-key

# 3. Go
npx -y github:web3wikis/tapdive
```

That opens Tapdive at `http://127.0.0.1:8790`. Tap the mic and talk, or type. It needs [adb](https://developer.android.com/tools/releases/platform-tools) (`brew install android-platform-tools`, `sudo apt install adb`, or `winget install Google.PlatformTools`) and Node 20+.

**No cable?** Android 11 and newer: Developer options > Wireless debugging > Pair device with pairing code, then `adb pair <ip:port>` and `adb connect <ip:port>`.

**From the terminal:**

```bash
npx -y github:web3wikis/tapdive "turn on battery saver"
# example run:
#  1. Opening Settings  [open_app com.android.settings]
#  2. Tapping Battery   [tap 540,1366]
#  3. Turning on Battery Saver  [tap 960,620]
# ✓ Battery Saver is on.
```

## Let your coding agent drive the phone (MCP)

Tapdive is also an MCP server. Add it to Cursor, Codex, Windsurf or any MCP client:

```json
{
  "mcpServers": {
    "tapdive": { "command": "npx", "args": ["-y", "github:web3wikis/tapdive", "mcp"] }
  }
}
```

Your agent gets the phone as a tool. It can be the brain itself, with no extra key:

| Tool | Does |
|---|---|
| `phone_screenshot` | Returns the screen as an image. All coordinates are pixels of it. |
| `phone_tap` | Tap or long-press at x, y |
| `phone_type` | Type into the focused field (never passwords or codes) |
| `phone_swipe` | Swipe up, down, left, right, or exact points |
| `phone_key` | Back, home, enter, recents, any `KEYCODE_` |
| `phone_apps` / `phone_open_app` | List apps and open one by package name |
| `phone_do` | Hand off a whole goal to Tapdive's own loop (needs an AI key in `env`). Stops and returns the question before anything sensitive; call again with `approve: true` once the person says yes. |

Great for testing your own Android app by describing the flow in plain words, for filling in a form on the phone while you code, or for "set up this new phone the way my last one was".

## How it works

```
 you say "turn on dark mode"
          │
          ▼
 adb screencap ──► screenshot + goal + steps so far ──► the AI you picked
                                                            │
                     one action back as JSON ◄──────────────┘
                     { "action": "tap", "box_2d": [...], "say": "Tapping Display" }
          │
          ▼
 adb input tap / text / swipe / keyevent / monkey ──► look again, until "done"
```

- **One action per step, always from a fresh screenshot,** so it never taps on a screen that has moved on.
- **Opens apps directly** by package name instead of hunting through home screens.
- **Exact taps.** Gemini and most models answer in 0 to 1000 boxes of the whole screen. Models that answer in pixels are sent the screen at the size they read it at, and the box is scaled back.
- **Nothing on the phone.** Everything runs through adb, which every Android phone already has. Tapdive is about 1,100 lines with no dependencies: read it before you run it.

## Safety

A phone holds your messages, money and accounts, so Tapdive is careful by default:

- **It asks before** it sends a message or email, posts, calls, pays, buys, books, subscribes, deletes, uninstalls, or changes a password, account, security or privacy setting. You see exactly what it's about to do and say yes or no.
- **It never types a password, PIN, card number or one-time code.** When one is needed, it stops and you type it on the phone.
- **It stops on scams:** a stranger asking for money, codes or remote access.
- **Stop any time** with the Stop button or Ctrl+C. Taking the phone in your hand works too.
- The control page listens on `127.0.0.1` only. Screenshots go only to the AI you chose. Nothing is stored.

`--yes` skips the confirmations for scripted runs on a test phone. Don't use it on your own.

## Use any AI

| AI | Key | Cost |
|---|---|---|
| **Gemini** (default) | `GEMINI_API_KEY` from aistudio.google.com/apikey | Free plan |
| **Groq** | `GROQ_API_KEY` | Free plan |
| **OpenRouter** | `OPENROUTER_API_KEY` | Free and paid models |
| **OpenAI** | `OPENAI_API_KEY` | Paid |
| **Claude** | `ANTHROPIC_API_KEY` | Paid |
| **Local** | `CUSTOM_BASE_URL=http://localhost:11434/v1` (Ollama, LM Studio, vLLM) | Free, fully offline |

Pick one with `--provider` and `--model`, or `TAPDIVE_PROVIDER` and `TAPDIVE_MODEL`. On free plans the provider may use what you send, so keep it away from private screens.

## How it compares

| | Tapdive | Skydive and desktop clones | Phone mirroring apps |
|---|---|---|---|
| Drives your **phone** | ✅ | ❌ the computer | ✅ by hand only |
| Talk or type a goal | ✅ | ✅ | ❌ |
| Install on the phone | Nothing (adb) | n/a | Usually an app |
| Asks before sending or paying | ✅ | Varies | n/a |
| Your coding agent can use it | ✅ MCP, 8 tools | Varies | ❌ |
| Free option | ✅ Gemini, Groq, local | Varies | Varies |

**Stuck on a screen nothing can control,** like a TV menu, a router page or an ATM? That's what the sibling project [Overshoulder](https://github.com/web3wikis/overshoulder) is for: point your phone's camera at it and it draws an arrow on the button.

## FAQ

**iPhone?** Not yet. iOS doesn't let a computer tap the screen without Xcode tooling. It's the top item on the roadmap.

**Does it need root?** No. USB debugging is enough.

**Will it break my phone?** It can only do what your finger can, and it asks before anything that can't be undone. Start with something harmless like dark mode.

**Non-English text?** Typing uses `adb input text`, which takes plain ASCII. Tapping and reading work in any language.

**It tapped the wrong thing.** Try a bigger model with `--model`, or a paid one. Small local models misjudge positions more often.

## Roadmap

- [ ] iPhone, through WebDriverAgent
- [ ] Wake word on the computer, so you never touch the keyboard
- [ ] Record a task once, replay it on any phone
- [ ] Non-ASCII typing through a tiny keyboard helper
- [ ] Run tasks on a schedule ("every morning, turn off silent mode")

Ideas and bug reports welcome in [Issues](../../issues). Tried it on your phone? Tell us the model and what worked.

## Develop

```bash
git clone https://github.com/web3wikis/tapdive && cd tapdive
npm test           # runs against a simulated phone, no device needed
node bin/tapdive.js --help
```

## License

[MIT](LICENSE). If Tapdive saved you some taps, a ⭐ helps the next person find it.
