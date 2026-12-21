// A thin wrapper around adb, the Android debugging tool. Everything the phone
// agent does on the phone goes through here: a screenshot, a tap, a swipe,
// some typing, a key press, opening an app. Works over USB or Wi-Fi
// ("adb pair" / "adb connect"), on any Android phone with USB debugging on.
import { execFile } from 'node:child_process';

function run(args, { encoding = 'utf8', bin = process.env.ADB || 'adb' } = {}) {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { encoding, maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) {
        const msg = err.code === 'ENOENT'
          ? 'adb was not found. Install Android platform-tools (https://developer.android.com/tools/releases/platform-tools) or set ADB=/path/to/adb.'
          : String(stderr || err.message).trim();
        return reject(new Error(msg));
      }
      resolve(stdout);
    });
  });
}

/** Characters "adb shell input text" needs escaped, because the shell reads them first. */
export function escapeText(text) {
  return String(text)
    .replace(/[\\'"`$&|;<>()*?~#!{}[\]^]/g, (c) => `\\${c}`)
    .replace(/ /g, '%s');
}

export class Phone {
  /** @param {{serial?:string, exec?:Function}} [o] exec is for tests: (args, opts) => Promise<string|Buffer> */
  constructor({ serial = process.env.ANDROID_SERIAL || '', exec = run } = {}) {
    this.serial = serial;
    this.exec = exec;
  }

  adb(args, opts) {
    return this.exec(this.serial ? ['-s', this.serial, ...args] : args, opts);
  }

  shell(cmd) {
    return this.adb(['shell', cmd]);
  }

  /** Connected devices, e.g. [{ serial: 'R58M...', state: 'device', model: 'Pixel_8' }]. */
  async devices() {
    const out = await this.exec(['devices', '-l']);
    return String(out).split('\n').slice(1).map((l) => l.trim()).filter(Boolean).map((l) => {
      const [serial, state] = l.split(/\s+/);
      const model = (l.match(/model:(\S+)/) || [])[1] || '';
      return { serial, state, model };
    });
  }

  /** Pick the one connected phone, or explain what to do. */
  async ensure() {
    const list = await this.devices();
    const ready = list.filter((d) => d.state === 'device');
    if (this.serial) {
      if (!ready.find((d) => d.serial === this.serial)) throw new Error(`Phone ${this.serial} is not connected.`);
      return this.serial;
    }
    if (ready.length === 1) { this.serial = ready[0].serial; return this.serial; }
    if (list.some((d) => d.state === 'unauthorized')) throw new Error('The phone is asking to allow USB debugging. Unlock it and tap Allow.');
    if (!ready.length) throw new Error('No phone found. Turn on USB debugging (Settings > About phone > tap Build number 7 times, then Developer options), plug it in or run "adb pair", and try again.');
    throw new Error(`Several phones are connected (${ready.map((d) => d.serial).join(', ')}). Set ANDROID_SERIAL to pick one.`);
  }

  /** A PNG of the screen at its native resolution. */
  async screenshot() {
    const buf = await this.adb(['exec-out', 'screencap', '-p'], { encoding: 'buffer' });
    const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);
    if (b.length < 100 || b.readUInt32BE(0) !== 0x89504e47) throw new Error('The phone did not send a screenshot. Is the screen on and unlocked?');
    return b;
  }

  tap(x, y) { return this.shell(`input tap ${Math.round(x)} ${Math.round(y)}`); }
  longPress(x, y, ms = 700) { return this.shell(`input swipe ${Math.round(x)} ${Math.round(y)} ${Math.round(x)} ${Math.round(y)} ${ms}`); }
  swipe(x1, y1, x2, y2, ms = 350) { return this.shell(`input swipe ${[x1, y1, x2, y2].map(Math.round).join(' ')} ${ms}`); }
  type(text) { return this.shell(`input text ${escapeText(text)}`); }
  key(code) { return this.shell(`input keyevent ${code}`); }
  back() { return this.key('KEYCODE_BACK'); }
  home() { return this.key('KEYCODE_HOME'); }
  enter() { return this.key('KEYCODE_ENTER'); }

  /** Installed apps the person can open, as package names. */
  async packages() {
    const parse = (out) => String(out).split('\n').map((l) => l.replace(/^package:/, '').trim()).filter(Boolean);
    const user = new Set(parse(await this.shell('pm list packages -3')));
    // Built-in apps people ask for by name, kept out of the -3 list by Android.
    const COMMON = /\.(settings|chrome|camera2?|dialer|messaging|mms|gm|maps|youtube|photos|deskclock|calculator2?|calendar|contacts|vending|documentsui|gallery3d)$|^com\.google\.android\.apps\.(messaging|photos|maps|docs)/;
    for (const p of parse(await this.shell('pm list packages'))) if (COMMON.test(p)) user.add(p);
    return [...user].sort();
  }

  /** Open an app by its package name. */
  openApp(pkg) {
    if (!/^[\w.]+$/.test(pkg)) throw new Error(`Not a package name: ${pkg}`);
    return this.shell(`monkey -p ${pkg} -c android.intent.category.LAUNCHER 1`);
  }
}
