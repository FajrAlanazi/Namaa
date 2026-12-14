#!/usr/bin/env bash
# Namaa — full reproducible ML build: dataset fusion -> 80/20 training -> SQLite DB -> model encryption
set -euo pipefail
cd "$(dirname "$0")"
python3 build_dataset.py
python3 train_models.py
python3 build_database.py
python3 protect.py engine1 engine2
