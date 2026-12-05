#!/bin/sh
# Host-side simulation of the optimizer firmware: feeds a virtual 60-2 crank + cam into the
# real firmware code (with mock Arduino headers) and checks the output wheel is advanced by
# exactly the commanded angle, keeps the right tooth count and keeps cam/crank phase.
set -e
cd "$(dirname "$0")"
g++ -O2 -std=c++17 -I. -w sim.cpp -o sim
for a in "900 0" "2500 0" "5500 0" "1500 2000" "4000 -1500"; do ./sim $a | grep rpm=; done
