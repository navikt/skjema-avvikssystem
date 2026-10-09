'use strict';

// Syncs the solution version in config/package-solution.json with the version in package.json.
// Replaces the 'version-sync' gulp pre-build task used before the Heft migration.

const fs = require('fs');
const path = require('path');

const pkgConfigPath = path.join(__dirname, '..', 'package.json');
const pkgSolutionPath = path.join(__dirname, '..', 'config', 'package-solution.json');

const pkgConfig = JSON.parse(fs.readFileSync(pkgConfigPath, 'utf8'));
const pkgSolution = JSON.parse(fs.readFileSync(pkgSolutionPath, 'utf8'));

console.log('package-solution.json version:\t' + pkgSolution.solution.version);
const newVersionNumber = pkgConfig.version.split('-')[0] + '.0';

if (pkgSolution.solution.version !== newVersionNumber) {
  pkgSolution.solution.version = newVersionNumber;

  console.log('New package-solution.json version:\t' + pkgSolution.solution.version);

  fs.writeFileSync(pkgSolutionPath, JSON.stringify(pkgSolution, null, 4));
}
else {
  console.log('package-solution.json version is up-to-date');
}
