---
"mobx-solid": patch
---

Reuse a single idle reaction across computations that read no MobX observables on their first run. Solid signal updates can still introduce MobX dependencies later.
