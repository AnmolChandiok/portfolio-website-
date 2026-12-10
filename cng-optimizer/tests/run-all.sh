#!/bin/sh
# Runs every CNG Tune Lab test: firmware simulation (C++) and browser tests (Playwright).
cd "$(dirname "$0")/.."
echo "== Firmware simulation =="; sh firmware/test/run.sh; f=$?
echo; echo "== Calibrator + analyzer (browser) =="; node tests/e2e.js; w=$?
[ $f -eq 0 ] && [ $w -eq 0 ] && echo "ALL TESTS PASSED" || { echo "TESTS FAILED"; exit 1; }
