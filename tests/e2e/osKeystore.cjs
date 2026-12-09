// Preloaded into the app after Playwright's Electron loader, which adds --password-store=basic
// to every app it launches. On Linux that forces Chromium's fixed key, so the app would
// (rightly) refuse to save a host token. The self-hosted server spec needs the real keyring.
// Playwright's mock Keychain on macOS stays: the app trusts the keystore there anyway, and
// local runs don't stop for Keychain prompts.
/* global require */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a `-r` preload must be CommonJS
const { app } = require('electron')

app.commandLine.removeSwitch('password-store')
