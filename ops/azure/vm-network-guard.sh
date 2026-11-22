#!/bin/bash
set -euo pipefail
# Run before dockerd restores containers, including after a host reboot.
iptables -nL DOCKER-USER >/dev/null 2>&1 || iptables -N DOCKER-USER
iptables -C DOCKER-USER -d 169.254.169.254/32 -j REJECT 2>/dev/null \
    || iptables -I DOCKER-USER 1 -d 169.254.169.254/32 -j REJECT
