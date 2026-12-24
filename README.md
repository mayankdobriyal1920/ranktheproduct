# RankTheProduct — all pages

Run `npm install` then `npm run dev`. Open http://localhost:3000.

Routes: `/`, `/login`, `/product/0`, `/vote/0`, `/me`, `/register`, `/brand`, `/add`, `/promo`, `/admin`, plus original dashboard subroutes and `/preview/[id]`. Use the demo navigation to switch roles; protected demo routes redirect according to the selected role.

This is a compatibility migration of the supplied interactive HTML prototype into Next.js App Router. The shared React layout mounts the original UI and classic JavaScript runtime, with clean path-based navigation instead of hash navigation. Individual screen rendering remains imperative, not native React components. Original CSS, artwork, fonts, localStorage data and simulated workflows are retained. No real authentication, payment, backend or security boundary is implemented. Do not deploy as a production application without replacing those simulations.

Validation: JavaScript syntax checked; Next.js build and browser flows not verified unless separately stated.
