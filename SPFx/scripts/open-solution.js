'use strict';

// Opens the folder containing the packaged .sppkg file after a build.

const { spawn } = require('child_process');
const path = require('path');

const solutionFolder = path.join(__dirname, '..', 'sharepoint', 'solution');

const command = process.platform === 'win32' ? 'explorer' : process.platform === 'darwin' ? 'open' : 'xdg-open';

spawn(command, [solutionFolder], { detached: true, stdio: 'ignore' }).unref();
