# Sihha Desktop

Your own health record on one big screen, for Windows and Mac: the readings Apple Health has gathered for years, beside your test results, supplements and plan.

[![Sihha in one minute (watch on YouTube)](docs/demo.gif)](https://youtu.be/Nr-E68CPJaw)

[![Download Sihha for Windows](https://img.shields.io/badge/Download-Windows-1E5BD8?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/ibnkabed/sihha-desktop/releases/latest/download/Sihha-Desktop.exe) [![Download Sihha for Mac](https://img.shields.io/badge/Download-Mac-111111?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/ibnkabed/sihha-desktop/releases/latest/download/Sihha-Desktop-Mac.dmg)

[Website](https://sihha-desktop.pages.dev) · [Watch the video on YouTube](https://youtu.be/Nr-E68CPJaw) · Free and open source

## What it does

- **Reads Apple Health's own file.** On the iPhone: Health, your picture, **Export All Health Data**. Drop the zip on the window; years of readings are in within seconds, and a newer file adds the days after it.
- **Six cards for a month:** workouts, steps, sleep, heart, wrist temperature, breathing and oxygen. Press a day to see it hour by hour, or a box to see its chart.
- **The week at a glance.** Eight rings against your own goals, and one line on how the week compares with the 28 days before it.
- **Nothing counted twice.** When a phone and a watch both counted the same walk, each hour takes the one that counted most.
- **Your test results,** each judged against the range printed on its report, with what is outside it brought forward.
- **Coming tests, supplements, protocol, profile and laboratories,** each on a page of its own, typed and changed by you.
- **English and Arabic,** dark and light.

![Sihha's window with sample figures](docs/window.png)

A card shows only what your file holds: wrist temperature and breathing need a watch that measures them.

## Private by design

No account, no cloud, no ads, no tracking, and no AI. Everything stays in one folder on your computer; Settings opens it, saves a backup and brings one back, on another computer too. Nothing is sent anywhere: the only links that leave the app are the ones you type for your laboratories, and Support, which opens in your browser and tells the page the app's name, version, system and language.

Where the folder is: `%APPDATA%\IbnKabed\Sihha Desktop` on Windows, `~/Library/Application Support/Sihha Desktop` on a Mac.

**Sihha is not a medical device.** It shows what was recorded; it does not diagnose, and it does not replace your doctor.

## Install

**Windows 10 or 11.** Open `Sihha-Desktop.exe`; there is nothing to install. It carries no paid signing certificate, so if Windows shows a warning, press **More info**, then **Run anyway**.

**Mac with Apple silicon, macOS 12 or later.** Open `Sihha-Desktop-Mac.dmg` and drag Sihha to Applications. The first time, open **System Settings › Privacy & Security** and press **Open Anyway**.

On a phone: [Sihha for iPhone and Android](https://github.com/ibnkabed/sihha-app).

## Support

A question, a fault or an idea: [Support](https://ibnkabed-support.pages.dev/?app=sihha-desktop&lang=en). No account needed.

## For developers

The window is the system's own web view (WebView2 on Windows, WebKit on a Mac) around local pages, in Python with [pywebview](https://pywebview.flowrl.com). `app/sihha/health.py` reads the export line by line, since some iOS versions write one that strict XML parsers refuse.

```
pip install -r app/requirements.txt -r app/requirements-dev.txt
python app/main.py                 # set SIHHA_DATA to a folder of its own for a trial
cd app && python -m pytest tests
python tools/make_sample.py <dir>  # a made-up export and backups to try it with
python tools/build_windows.py      # Windows: dist/Sihha-Desktop.exe
python mac/build.py                # Mac: mac/dist/Sihha-Desktop-Mac.dmg
```

## License

[MIT](LICENSE). Copyright (c) 2026 IbnKabed. The Cairo font is under the SIL Open Font License (`app/static/fonts/OFL.txt`).

Apple Health, iPhone and Mac are trademarks of Apple Inc. Sihha is not made or endorsed by Apple.
