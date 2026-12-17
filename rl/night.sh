# One run: train, then 2000 games of its last weights against the strong bot.
g=$1; out=$2; shift 2
/home/jovyan/pyenv/bin/python train_cards.py --game $g --out runs/$out "$@" > runs/$out.log 2>&1
cd .. && /home/jovyan/pyenv/bin/python rl/pack.py rl/runs/$out/weights.json /tmp/n-$out.json
for s in 1 2 3 4 5 6 7 8; do node rl/bench_cards.mjs $g /tmp/n-$out.json strong 125 2>/dev/null | tail -1 & done > rl/runs/$out-bench.txt; wait
