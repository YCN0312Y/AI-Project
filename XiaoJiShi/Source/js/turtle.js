// Pure simulation for the XiaoJiShi Turtle Racing betting stall ("乌龟赛跑").
(function (root) {
  'use strict';
  const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
  const mix = (a, b, t) => a + (b - a) * t;

  const BETS = Object.freeze([5, 10, 20, 50]);

  const LOOK = { shell: '#42b754', shellDark: '#228349', rim: '#ffe18b', skin: '#98db62' };
  const TURTLES = Object.freeze([
    { name: '小红', band: '#ef3028', ink: '#fff' },
    { name: '小黄', band: '#ffcb16', ink: '#62350e' },
    { name: '小白', band: '#ffffff', ink: '#483226' },
    { name: '小紫', band: '#8742df', ink: '#fff' }
  ].map((color, id) => Object.freeze({ ...LOOK, ...color, id, num: id + 1 })));

  const ODDS = Object.freeze([2, 3, 4, 5]);
  const WEIGHTS = { 2: 42, 3: 28, 4: 18, 5: 12 };
  const TOTAL_WEIGHT = ODDS.reduce((sum, odds) => sum + WEIGHTS[odds], 0);

  // 24 possible lineups, 9 of which move all four multipliers after any given round.
  function permutations(values) {
    if (!values.length) return [[]];
    return values.flatMap(first =>
      permutations(values.filter(v => v !== first)).map(rest => [first, ...rest]));
  }
  const LINEUPS = permutations(ODDS).map(Object.freeze);

  class TurtleRace {
    constructor(random = Math.random) {
      this.random = random;
      this.selectedId = 0;
      this.betAmount = 10;
      this.sessionWin = 0;
      this.reset();
    }

    payoutFor(turtleId, amount) {
      const t = this.racers[turtleId];
      if (!t || !BETS.includes(amount)) return 0;
      return amount * t.odds;
    }

    pickWinnerId() {
      let r = this.random() * TOTAL_WEIGHT;
      for (const t of this.racers) {
        r -= WEIGHTS[t.odds];
        if (r <= 0) return t.id;
      }
      return TURTLES[0].id;
    }

    reset() {
      const previous = this.oddsById;
      const choices = previous
        ? LINEUPS.filter(order => order.every((odds, i) => odds !== previous[i]))
        : LINEUPS;
      this.prepare(choices[Math.floor(this.random() * choices.length)]);
    }

    prepare(oddsById) {
      this.oddsById = oddsById;
      this.time = 0;
      this.phase = 'betting'; // 'betting' | 'racing' | 'finished'
      this.bet = null;
      this.winner = null;
      this.payout = 0;
      this.cheerPulse = 0;
      this.racers = TURTLES.map((spec, i) => ({
        ...spec,
        odds: oddsById[i],
        progress: 0,
        speed: 0,
        step: i * 1.9,
        state: 'idle',        // 'idle' | 'run' | 'sprint' | 'nap' | 'win'
        stateTimer: 0,
        basePace: 0.115 + (this.random() - 0.5) * 0.008,
        wobble: i * 1.5
      }));
    }

    selectTurtle(id) {
      if (this.phase !== 'betting') return false;
      if (!TURTLES[id]) return false;
      this.selectedId = id;
      return true;
    }

    selectBet(amount) {
      if (this.phase !== 'betting') return false;
      if (!BETS.includes(amount)) return false;
      this.betAmount = amount;
      return true;
    }

    createBet(turtleId = this.selectedId, amount = this.betAmount) {
      const t = this.racers[turtleId];
      if (!t || !BETS.includes(amount)) throw new RangeError('Invalid turtle bet');
      return {
        turtleId,
        amount,
        odds: t.odds,
        oddsById: this.oddsById,
        targetWinnerId: this.pickWinnerId(),
        settled: false
      };
    }

    startRace(betData) {
      // Restore all four posted prices. Older pending bets used fixed lane order.
      const order = LINEUPS.find(row => row.every((odds, i) => odds === betData.oddsById?.[i])) || ODDS;
      this.prepare(order);
      this.selectedId = betData.turtleId;
      this.betAmount = betData.amount;
      this.bet = { ...betData, oddsById: order, odds: order[this.selectedId] };
      this.phase = 'racing';

      // Assign distinct natural paces so the pre-selected fair winner takes the crown cleanly
      // after a tense, neck-and-neck race with dramatic sprints and cheeky naps!
      for (const r of this.racers) {
        const isTarget = r.id === betData.targetWinnerId;
        r.state = 'run';
        r.stateTimer = 0.7 + this.random() * 1.4;
        r.basePace = isTarget
          ? 0.126 + this.random() * 0.008
          : 0.106 + this.random() * 0.015;
      }
      return true;
    }

    snapshot() {
      return this.bet && !this.bet.settled ? { ...this.bet } : null;
    }

    cheer() {
      if (this.phase !== 'racing') return false;
      this.cheerPulse = 1;
      return true;
    }

    step(dt, onEvent = null) {
      const stepDt = clamp(dt, 0, 0.08);
      this.time += stepDt;
      this.cheerPulse = Math.max(0, this.cheerPulse - stepDt * 2.4);

      if (this.phase === 'betting') {
        // Gentle idle head bob & occasional stretch at the starting gate
        for (const r of this.racers) {
          r.step += stepDt * 1.4;
        }
        return;
      }

      if (this.phase === 'finished') {
        for (const r of this.racers) {
          if (r.id === this.winner?.id) r.step += stepDt * 8.0;
        }
        return;
      }

      // Active racing simulation!
      const targetId = this.bet.targetWinnerId;
      const leaderProgress = Math.max(...this.racers.map(r => r.progress));

      for (const r of this.racers) {
        r.stateTimer -= stepDt;
        const isTarget = r.id === targetId;

        if (r.stateTimer <= 0) {
          const roll = this.random();
          if (r.progress > 0.72) {
            // Final stretch: designated winner surges strongly; others stay close for drama!
            if (isTarget) {
              r.state = 'sprint';
              r.stateTimer = 1.6;
              onEvent?.('state', { racer: r, state: 'sprint' });
            } else if (roll < 0.25) {
              r.state = 'nap';
              r.stateTimer = 0.75;
              onEvent?.('state', { racer: r, state: 'nap' });
            } else {
              r.state = 'run';
              r.stateTimer = 1.0;
            }
          } else {
            // Mid-race drama: cheeky naps & turbo sprints!
            const napProb = r.odds >= 4 ? 0.26 : 0.14;
            const sprintProb = r.odds >= 3 ? 0.34 : 0.24;
            if (roll < napProb && !(isTarget && r.progress < leaderProgress - 0.14)) {
              r.state = 'nap';
              r.stateTimer = 0.55 + this.random() * 0.55;
              onEvent?.('state', { racer: r, state: 'nap' });
            } else if (roll < napProb + sprintProb) {
              r.state = 'sprint';
              r.stateTimer = 0.75 + this.random() * 0.7;
              onEvent?.('state', { racer: r, state: 'sprint' });
            } else {
              r.state = 'run';
              r.stateTimer = 0.8 + this.random() * 0.9;
            }
          }
        }

        let mult = r.state === 'sprint' ? 1.52 : r.state === 'nap' ? 0.08 : 1.0;
        // Subtle suspense rubber-banding in first 72%, then fair finish enforcement
        if (r.progress < 0.72) {
          const behind = leaderProgress - r.progress;
          if (behind > 0.12 && r.state !== 'nap') mult += 0.24;
          if (r.progress === leaderProgress && r.progress > 0.25 && !isTarget) mult *= 0.92;
        } else {
          if (isTarget) {
            const gap = leaderProgress - r.progress;
            mult = Math.max(mult, 1.48 + Math.max(0, gap * 3.8));
          } else if (r.progress > 0.92 && this.racers[targetId].progress < 0.97) {
            // Keep non-winners right at the winner's tail for an epic photo finish!
            mult *= 0.35;
          }
        }

        const desired = r.basePace * mult;
        r.speed = mix(r.speed, desired, Math.min(1, stepDt * 7));
        r.progress = Math.min(1.02, r.progress + r.speed * stepDt);
        r.step += stepDt * (r.state === 'nap' ? 0.5 : 4.5 + r.speed * 78);
      }

      // Check finish line crossing!
      const finishers = this.racers.filter(r => r.progress >= 1.0);
      if (finishers.length) {
        finishers.sort((a, b) => b.progress - a.progress);
        const champ = finishers.find(f => f.id === targetId) || finishers[0];
        this.winner = champ;
        champ.state = 'win';
        this.phase = 'finished';
        this.bet.settled = true;
        const won = champ.id === this.bet.turtleId;
        this.payout = won ? this.bet.amount * this.bet.odds : 0;
        this.sessionWin += this.payout;
        onEvent?.('finish', {
          winner: champ,
          won,
          payout: this.payout,
          spent: this.bet.amount,
          net: this.payout - this.bet.amount
        });
      }
    }
  }

  const api = { TurtleRace, TURTLES, BETS };
  if (typeof module !== 'undefined') module.exports = api;
  else root.TurtleGame = api;
})(globalThis);
