import {defineConfig} from '@playwright/test';
import {resolve} from 'node:path';
import {existsSync} from 'node:fs';
const localBrowser=process.env.LOCALAPPDATA?resolve(process.env.LOCALAPPDATA,'ms-playwright','chromium_headless_shell-1259','chrome-headless-shell-win64','chrome-headless-shell.exe'):undefined;
export default defineConfig({testDir:'./e2e',use:{baseURL:'http://127.0.0.1:5173',browserName:'chromium',launchOptions:localBrowser&&existsSync(localBrowser)?{executablePath:localBrowser}:undefined},timeout:60000,expect:{timeout:30000}});
