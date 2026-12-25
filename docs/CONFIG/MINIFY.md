# Minified Scripts

The installer can minify the installed scripts and replace their variable names with random ones. The repository keeps the readable code, only the installed copy changes. It is off by default.

## Setup

1. Install nodejs 18 or newer and npm.
2. Set this in `/etc/default/tar1090`, or `/etc/default/tar1090-<name>` for another instance:
   ```bash
   MINIFY_JS=yes
   ```
3. Run the install / update command again. Every later update minifies again, with new random names.

To go back, set it to `no` and run the command again.

If minifying fails, the installer prints a warning and installs the readable scripts, so the site keeps working.

## What changes

- Comments and whitespace are removed, and local variable names are shortened.
- Functions and variables shared between the scripts get a random name.

These stay the same:

- `config.js`, which you can still edit, and all the settings it can change.
- Property names and text.
- Shared names that are also used as a property, in text or in the HTML, because they might be looked up by name.

If you add code to `config.js` or `banner.html` that uses other functions of the page, run the install command again afterwards, so that it keeps their names.

This makes the code harder to read, it doesn't protect it. Don't put secrets into the scripts. The code is licensed under the GPL, so each file keeps a comment that links to the readable source. If you run a modified version, make sure that people can get that source as well.
