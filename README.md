# retar

An extremely fast, high-performance UI for ADS-B data visualization, designed for use with **dump1090** and **readsb**.

This is a **detached fork of wiedehopf's tar1090**. While the original tar1090 provides a powerful engine, its interface is a legacy UI that often feels like it was designed in the early 2000s.

This fork cleans up the user experience under the name **retar**. It provides a cleaner look and feel.

![retar web interface example](docs/example.png)

## [Live Demo](https://jxck-s.github.io/retar/demo/)

No hardware required. The demo loads static sample data so you can explore the map, filters, and interface in your browser.

## [Documentation](https://jxck-s.github.io/retar/documentation/)

*   **[Configuration Guide](https://jxck-s.github.io/retar/documentation/#/docs/CONFIG)**: Configuring retar.
*   **[User Guide](https://jxck-s.github.io/retar/documentation/#/docs/USER_GUIDE)**: How to use the map, filters, and UI features.

---

## Installation

```
sudo bash -c "$(wget -nv -O - https://github.com/Jxck-S/retar/raw/main/install.sh)"
```

The first install asks a few questions, press enter for the defaults. The answers are saved in `/etc/retar.conf` and reused by updates.

| Option | |
| --- | --- |
| `--replace` | Replace the original tar1090 and keep its settings, available at `/tar1090` (default) |
| `--side-by-side` | Keep the original tar1090 and add retar at `/retar` |
| `--base-path` | Also make the map available at the base path `/` (`--no-base-path` to undo) |
| `--db upstream` | Aircraft database from [wiedehopf/tar1090-db](https://github.com/wiedehopf/tar1090-db), refreshed on every update (default) |
| `--db GIT_URL#branch` | Your own database repository in the same format |
| `--db none` | Download no database, one you deployed yourself is kept |

To skip the questions or change a choice later, pass the options after the word `retar`. For example, to try retar next to tar1090:

```
sudo bash -c "$(wget -nv -O - https://github.com/Jxck-S/retar/raw/main/install.sh)" retar --side-by-side --db upstream
```

And to switch over once you like it:

```
sudo bash -c "$(wget -nv -O - https://github.com/Jxck-S/retar/raw/main/install.sh)" retar --replace
```

## View the added webinterface

Click the following URL and replace the IP address of your instance:

http://[IP_ADDRESS]/tar1090 (or /retar when installed side by side)

If you are curious about your coverage, try this URL:

http://[IP_ADDRESS]/?pTracks

## Update (same command as installation)

```
sudo bash -c "$(wget -nv -O - https://github.com/Jxck-S/retar/raw/main/install.sh)"
```

Configuration should be preserved.

## Remove / Uninstall

```
sudo bash -c "$(wget -nv -O - https://github.com/Jxck-S/retar/raw/main/uninstall.sh)"
```

If retar was installed side by side, only retar is removed. Otherwise this removes the install at `/tar1090`, which also works for the original tar1090. Your settings are kept and used again by the next install. To delete them too:

```
sudo bash -c "$(wget -nv -O - https://github.com/Jxck-S/retar/raw/main/uninstall.sh)" retar --purge
```
