# SportsLive

**Live website:** https://sports-live-ten.vercel.app/

Solo class project · a responsive multi-sport scores, schedules, standings and news application.

## Features

- **Home:** A newspaper-style front page featuring upcoming soccer, NBA and NFL matchups, with team-related imagery when available.
- **Games:** Daily fixtures and available scores for the Premier League, Champions League, La Liga, Serie A, Bundesliga, Ligue 1, NBA, NFL, UFC and boxing. Browse dates, filter by league or team, and narrow results to live or televised events. The Year Schedule page displays published fixtures by month.
- **Leagues:** Soccer, NBA and NFL standings, with a league picker and a team-name/abbreviation search (for example, PSG).
- **News:** Sports headlines from ESPN and BBC Sport, grouped by sport.

The backend uses Express and public sports feeds. Scores, schedules, standings, headlines, team logos and photos depend on the availability and coverage of external providers. UFC and boxing listings may be incomplete; **live boxing scores are not provided**. Feed failures display an error rather than fabricated scores.

## Run locally

Install Node.js 22 or newer, then from the repository folder run:

```sh
npm install
npm start
```

Open http://localhost:3000. The application entry point is `server.js` and the frontend is in `public/`. `app.py` is an older Flask starter file and is not used by the deployed app.

## Deployment

The repository's `main` branch is connected to Vercel (Express project in the repository root). Public website: https://sports-live-ten.vercel.app/.
