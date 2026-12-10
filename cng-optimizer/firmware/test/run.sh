#!/bin/sh
# Host-side simulation of the optimizer firmware: feeds a virtual crank + cam wheel into the
# real firmware code (with mock Arduino headers) and checks timing accuracy and the fail-safe.
cd "$(dirname "$0")"
g++ -O2 -std=c++17 -I. -w sim.cpp -o sim || exit 1
fails=0
for a in "900 0" "2500 0" "5500 0" "1500 2000" "4000 -1500" "2500 0 362" \
         "2500 0 gasoff" "2500 0 wrongcfg" "2500 0 dropout"; do
  out=$(./sim $a | grep -E 'rpm=|scenario='); echo "$out"
  echo "$out" | grep -q PASS || fails=$((fails+1))
done
rm -f sim
echo "firmware sim: $fails failed"
exit $fails
