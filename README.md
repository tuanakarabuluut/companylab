# CompanyLab

A small 3D company where you change the purchasing rules, start a crisis and measure what happens.

**[Open the live demo](https://tuanakarabuluut.github.io/companylab/)** or read the
[Türkçe README](README.tr.md).

![CompanyLab during a surge in demand](docs/companylab-en.png)

Four employees handle purchase requests from approval to payment. Every open purchase is a sheet of
paper, so a bottleneck is something you can see: a pile that grows on somebody's desk.

- **Rules:** approval limit, budget check, three-way match, backup supplier
- **Staff:** one to three people at each desk, with their pay in the process cost
- **Crises:** the main supplier fails, fake invoices arrive, demand triples, the manager goes on
  leave
- **Process map:** discovered from the event log, with waiting times per step
- **Decision log:** who decided what and why, with broken control rules marked
- **Experiment:** your rules against the standard rules, over 40 paired simulations
- **Rule search:** 48 sets of rules compared on time and total cost
- **Your own data:** the same analysis on a CSV event log, processed entirely in the browser

## Run it

```bash
npm install
npm run dev      # development server
npm run check    # types, lint, formatting and tests
npm run build    # production build in dist/
```

Node 22 or newer. Built with TypeScript, React and three.js.

## How it is organised

| Folder           | Responsibility                                       | May depend on            |
| ---------------- | ---------------------------------------------------- | ------------------------ |
| `src/simulation` | The company: desks, purchases, rules, crises         | nothing else             |
| `src/analysis`   | Process map, rule checks, metrics, policy experiment | `simulation`             |
| `src/scene`      | 3D view, reads the simulation and never changes it   | `simulation`             |
| `src/ui`         | React interface                                      | everything above, `i18n` |

`companyRunner.ts` connects simulated time to real time.

## Design decisions

**Discrete events instead of fixed time steps.** The clock jumps from one event to the next, so 60
working days take a few milliseconds and the result does not depend on the frame rate.

**Random values are addressed by key.** Purchase `SAT-0042` has the same amount, supplier and
delivery time under every policy. Two runs with one seed therefore differ only because of the
policy, which gives the experiment narrow confidence intervals with few runs.

**The simulation does not label its own mistakes.** `analysis/conformance.ts` finds broken rules from
the event log alone, as a process mining tool would on data exported from an ERP system.

**The search and the experiment use different futures.** The best of 48 options looks better than it
is on the futures it was chosen on. Applying it and running the experiment checks it on fresh ones.

**Judgement sits behind an interface.** Places where an employee decides are collected in
`simulation/judgement.ts`. Another implementation can replace the rule-based one without changes to
the engine.

## Limits

- The company and its figures are assumptions, listed in `simulation/config.ts`. They are not measured
  data, and results do not predict a real company.
- Up to three people per desk, equally skilled, first come first served. Only working time is simulated.
- The backup contract is charged for the days it was active, but suppliers do not differ in price.

## Next steps

- A language model behind the `Judgement` interface, with its decisions in the same log
